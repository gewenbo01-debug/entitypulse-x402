/**
 * Zero-API-key Brazil CNPJ, Global GLEIF LEI & Vendor KYB Domain Trust Engine.
 * Features local mod-11/ISO-7064 validation, 60s TTL caching, BrasilAPI->CNPJ.ws failover,
 * SSRF-guarded DNS/TLS domain trust probing, and deterministic SHA-256 audit receipts.
 */

import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import tls from "node:tls";
import {
  BRASILAPI_CNPJ_URL,
  CNPJWS_URL,
  DEFAULT_SAMPLE_CNPJ,
  DEFAULT_SAMPLE_DOMAIN,
  DEFAULT_SAMPLE_LEI,
  GLEIF_API_URL,
} from "./config.js";

const CACHE = new Map();
const CACHE_TTL_MS = 60_000;

function sha256Hex(obj) {
  return crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex");
}

function getCached(key) {
  const hit = CACHE.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    CACHE.delete(key);
    return null;
  }
  return hit.value;
}

function setCached(key, value) {
  if (CACHE.size > 250) {
    const firstKey = CACHE.keys().next().value;
    if (firstKey) CACHE.delete(firstKey);
  }
  CACHE.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

export function normalizeCnpj(raw) {
  return String(raw || "").replace(/\D/g, "");
}

export function formatCnpj(digits) {
  const d = normalizeCnpj(digits);
  if (d.length !== 14) return d;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

export function validateCnpj(raw) {
  const d = normalizeCnpj(raw);
  if (!d) return "Missing required cnpj parameter (14-digit Brazilian CNPJ).";
  if (d.length !== 14) return `Invalid CNPJ length (${d.length}): must be 14 digits.`;
  if (/^(\d)\1{13}$/.test(d)) return "Invalid CNPJ: repeated identical digits.";

  const calcDigit = (slice, weights) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += Number(slice[i]) * weights[i];
    }
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const d1 = calcDigit(d.slice(0, 12), w1);
  const d2 = calcDigit(d.slice(0, 13), w2);
  if (Number(d[12]) !== d1 || Number(d[13]) !== d2) {
    return "Invalid CNPJ checksum (Receita Federal mod-11 verification failed).";
  }
  return null;
}

export function normalizeLei(raw) {
  return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function validateLei(raw) {
  const code = normalizeLei(raw);
  if (!code) return "Missing required lei parameter (20-character ISO 17442 LEI).";
  if (!/^[A-Z0-9]{18}[0-9]{2}$/.test(code)) {
    return "Invalid LEI format: must be 18 alphanumeric chars followed by 2 check digits.";
  }
  let expanded = "";
  for (const ch of code) {
    const cc = ch.charCodeAt(0);
    expanded += cc >= 65 && cc <= 90 ? String(cc - 55) : ch;
  }
  let rem = 0;
  for (let i = 0; i < expanded.length; i++) {
    rem = (rem * 10 + Number(expanded[i])) % 97;
  }
  if (rem !== 1) {
    return "Invalid LEI checksum (ISO 7064 mod 97-10 verification failed).";
  }
  return null;
}

export function normalizeDomain(raw) {
  let s = String(raw || "").trim().toLowerCase();
  if (!s) return "";
  s = s.replace(/^https?:\/\//, "").split("/")[0].split("?")[0].split("#")[0];
  if (s.includes("@")) s = s.split("@").pop() || "";
  s = s.split(":")[0].replace(/\.+$/, "");
  return s;
}

function isPrivateIp(ip) {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const low = ip.toLowerCase();
    if (low === "::1" || low === "::" || low.startsWith("fe80:") || low.startsWith("fc") || low.startsWith("fd")) {
      return true;
    }
    if (low.startsWith("::ffff:")) {
      return isPrivateIp(low.slice(7));
    }
    return false;
  }
  return true;
}

export function validatePublicDomain(raw) {
  const domain = normalizeDomain(raw);
  if (!domain) return "Missing domain parameter.";
  if (domain.length > 253) return "Domain exceeds maximum DNS length (253 chars).";
  if (net.isIP(domain)) return "IP literals are rejected for SSRF protection; provide a public hostname.";
  if (
    domain === "localhost" ||
    domain.endsWith(".local") ||
    domain.endsWith(".internal") ||
    domain.endsWith(".localhost") ||
    domain.endsWith(".arpa")
  ) {
    return "Reserved internal/local hostnames are blocked.";
  }
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain)) {
    return "Invalid public domain format (example: psyverse.fun).";
  }
  const tld = domain.split(".").pop() || "";
  if (tld.length < 2 || /^\d+$/.test(tld)) {
    return "Domain must end with a valid alphabetic TLD.";
  }
  return null;
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "EntityPulse-x402/1.0 (+https://entity.psyverse.fun)",
        Accept: "application/json",
      },
    });
    const text = await resp.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { ok: resp.ok, status: resp.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

function gradeFromScore(score) {
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 50) return "C";
  return "D";
}

function scoreCnpjEntity(rec) {
  let score = 100;
  const flags = [];
  if (!rec.isActive) {
    score -= 60;
    flags.push(`INACTIVE_REGISTRATION_${rec.registrationStatus || "UNKNOWN"}`);
  }
  if (!rec.legalName) {
    score -= 20;
    flags.push("MISSING_LEGAL_NAME");
  }
  if ((rec.shareCapitalBrl ?? 0) <= 0 && !String(rec.entityType || "").includes("EMPRESA")) {
    score -= 10;
    flags.push("ZERO_DECLARED_CAPITAL");
  }
  if (!Array.isArray(rec.shareholders) || rec.shareholders.length === 0) {
    score -= 5;
    flags.push("NO_QSA_PARTNERS_LISTED");
  }
  if (rec.foundedDate) {
    const ageDays = (Date.now() - Date.parse(rec.foundedDate)) / 86_400_000;
    if (Number.isFinite(ageDays) && ageDays < 180) {
      score -= 15;
      flags.push("RECENT_INCORPORATION_UNDER_180D");
    }
  }
  score = Math.max(0, Math.min(100, score));
  return { kybScore: score, riskGrade: gradeFromScore(score), riskFlags: flags };
}

function normalizeBrasilApiPayload(d, cleanCnpj) {
  const statusDesc = String(d.descricao_situacao_cadastral || "").toUpperCase();
  const isActive = Number(d.situacao_cadastral) === 2 || statusDesc === "ATIVA";
  const qsa = Array.isArray(d.qsa)
    ? d.qsa.slice(0, 15).map((q) => ({
        name: q.nome_socio || "",
        role: q.qualificacao_socio || "",
        entryDate: q.data_entrada_sociedade || null,
        ageBracket: q.faixa_etaria || null,
      }))
    : [];

  const rec = {
    cnpj: cleanCnpj,
    cnpjFormatted: formatCnpj(cleanCnpj),
    legalName: d.razao_social || "",
    tradeName: d.nome_fantasia || null,
    registrationStatus: statusDesc || "UNKNOWN",
    isActive,
    statusDate: d.data_situacao_cadastral || null,
    entityType: d.natureza_juridica || null,
    companySize: d.porte || null,
    shareCapitalBrl: typeof d.capital_social === "number" ? d.capital_social : Number(d.capital_social || 0),
    foundedDate: d.data_inicio_atividade || null,
    simplesNacional: Boolean(d.opcao_pelo_simples),
    meiStatus: Boolean(d.opcao_pelo_mei),
    primaryActivity: d.cnae_fiscal
      ? { code: String(d.cnae_fiscal), description: d.cnae_fiscal_descricao || "" }
      : null,
    secondaryActivitiesCount: Array.isArray(d.cnaes_secundarios) ? d.cnaes_secundarios.length : 0,
    address: {
      street: [d.descricao_tipo_de_logradouro, d.logradouro, d.numero].filter(Boolean).join(" "),
      district: d.bairro || null,
      city: d.municipio || null,
      state: d.uf || null,
      cep: d.cep || null,
    },
    shareholdersCount: qsa.length,
    shareholders: qsa,
    providerUsed: "brasilapi",
  };
  return { ...rec, ...scoreCnpjEntity(rec) };
}

function normalizeCnpjWsPayload(d, cleanCnpj) {
  const est = d.estabelecimento || {};
  const statusDesc = String(est.situacao_cadastral || "").toUpperCase();
  const isActive = statusDesc === "ATIVA";
  const qsa = Array.isArray(d.socios)
    ? d.socios.slice(0, 15).map((s) => ({
        name: s.nome || "",
        role: s.qualificacao_socio?.descricao || "",
        entryDate: s.data_entrada || null,
        ageBracket: s.faixa_etaria || null,
      }))
    : [];
  const rec = {
    cnpj: cleanCnpj,
    cnpjFormatted: formatCnpj(cleanCnpj),
    legalName: d.razao_social || "",
    tradeName: est.nome_fantasia || null,
    registrationStatus: statusDesc || "UNKNOWN",
    isActive,
    statusDate: est.data_situacao_cadastral || null,
    entityType: d.natureza_juridica?.descricao || null,
    companySize: d.porte?.descricao || null,
    shareCapitalBrl: Number(d.capital_social || 0),
    foundedDate: est.data_inicio_atividade || null,
    simplesNacional: Boolean(d.simples?.simples === "Sim"),
    meiStatus: Boolean(d.simples?.mei === "Sim"),
    primaryActivity: est.atividade_principal?.id
      ? { code: String(est.atividade_principal.id), description: est.atividade_principal.descricao || "" }
      : null,
    secondaryActivitiesCount: Array.isArray(est.atividades_secundarias) ? est.atividades_secundarias.length : 0,
    address: {
      street: [est.tipo_logradouro, est.logradouro, est.numero].filter(Boolean).join(" "),
      district: est.bairro || null,
      city: est.cidade?.nome || null,
      state: est.estado?.sigla || null,
      cep: est.cep || null,
    },
    shareholdersCount: qsa.length,
    shareholders: qsa,
    providerUsed: "cnpj.ws",
  };
  return { ...rec, ...scoreCnpjEntity(rec) };
}

export async function verifyBrazilCnpj({ cnpj = DEFAULT_SAMPLE_CNPJ, sample = false } = {}) {
  if (sample) return getSampleCnpj();
  const clean = normalizeCnpj(cnpj || DEFAULT_SAMPLE_CNPJ);
  const err = validateCnpj(clean);
  if (err) throw new Error(err);

  const cacheKey = `cnpj:${clean}`;
  const cached = getCached(cacheKey);
  if (cached) return { ...cached, cacheHit: true };

  let normalized = null;
  let lastError = null;

  try {
    const primary = await fetchJsonWithTimeout(`${BRASILAPI_CNPJ_URL}${clean}`, 7500);
    if (primary.ok && primary.json?.razao_social) {
      normalized = normalizeBrasilApiPayload(primary.json, clean);
    } else if (primary.status === 404) {
      lastError = `CNPJ ${formatCnpj(clean)} not found in Receita Federal registry.`;
    } else {
      lastError = `BrasilAPI returned HTTP ${primary.status}`;
    }
  } catch (e) {
    lastError = `BrasilAPI error: ${e.message}`;
  }

  if (!normalized) {
    try {
      const fb = await fetchJsonWithTimeout(`${CNPJWS_URL}${clean}`, 7500);
      if (fb.ok && fb.json?.razao_social) {
        normalized = normalizeCnpjWsPayload(fb.json, clean);
      } else if (fb.status === 404) {
        throw new Error(`CNPJ ${formatCnpj(clean)} not found in Receita Federal registry.`);
      } else {
        throw new Error(lastError || `CNPJ.ws returned HTTP ${fb.status}`);
      }
    } catch (e) {
      throw new Error(lastError || e.message);
    }
  }

  const output = {
    ...normalized,
    checkedAt: new Date().toISOString(),
    cacheHit: false,
  };
  output.auditReceipt = sha256Hex({
    cnpj: output.cnpj,
    registrationStatus: output.registrationStatus,
    kybScore: output.kybScore,
    checkedAt: output.checkedAt,
  });
  return setCached(cacheKey, output);
}

function normalizeLeiRecord(row) {
  const attr = row?.attributes || {};
  const ent = attr.entity || {};
  const reg = attr.registration || {};
  const entityStatus = String(ent.status || "UNKNOWN").toUpperCase();
  const regStatus = String(reg.status || "UNKNOWN").toUpperCase();

  let score = 100;
  const flags = [];
  if (entityStatus !== "ACTIVE") {
    score -= 55;
    flags.push(`ENTITY_STATUS_${entityStatus}`);
  }
  if (regStatus === "LAPSED") {
    score -= 20;
    flags.push("STALE_LEI_RENEWAL_LAPSED");
  } else if (regStatus !== "ISSUED") {
    score -= 35;
    flags.push(`REGISTRATION_STATUS_${regStatus}`);
  }
  score = Math.max(0, Math.min(100, score));

  return {
    lei: row.id || "",
    legalName: ent.legalName?.name || "",
    jurisdiction: ent.jurisdiction || null,
    legalFormCode: ent.legalForm?.id || null,
    entityCategory: ent.category || null,
    entityStatus,
    registrationStatus: regStatus,
    initialRegistrationDate: reg.initialRegistrationDate || null,
    lastUpdateDate: reg.lastUpdateDate || null,
    nextRenewalDate: reg.nextRenewalDate || null,
    managingLou: reg.managingLou || null,
    legalAddress: {
      city: ent.legalAddress?.city || null,
      region: ent.legalAddress?.region || null,
      country: ent.legalAddress?.country || null,
      postalCode: ent.legalAddress?.postalCode || null,
    },
    headquartersAddress: {
      city: ent.headquartersAddress?.city || null,
      region: ent.headquartersAddress?.region || null,
      country: ent.headquartersAddress?.country || null,
      postalCode: ent.headquartersAddress?.postalCode || null,
    },
    kybScore: score,
    riskGrade: gradeFromScore(score),
    riskFlags: flags,
  };
}

export async function verifyGlobalLei({ lei = "", query = "", sample = false } = {}) {
  if (sample) return getSampleLei();
  const cleanLei = normalizeLei(lei);
  const cleanQuery = String(query || "").trim();

  if (!cleanLei && !cleanQuery) {
    throw new Error("Provide either a 20-char lei or a company legal name query.");
  }
  if (cleanLei) {
    const err = validateLei(cleanLei);
    if (err) throw new Error(err);
  }
  if (!cleanLei && cleanQuery.length < 2) {
    throw new Error("Search query must be at least 2 characters.");
  }

  const cacheKey = cleanLei ? `lei:${cleanLei}` : `lei-q:${cleanQuery.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return { ...cached, cacheHit: true };

  const url = cleanLei
    ? `${GLEIF_API_URL}/${cleanLei}`
    : `${GLEIF_API_URL}?filter[entity.legalName]=${encodeURIComponent(cleanQuery)}&page[size]=5`;
  const resp = await fetchJsonWithTimeout(url, 8000);
  if (!resp.ok || !resp.json) {
    throw new Error(
      resp.status === 404
        ? `LEI ${cleanLei} not found in GLEIF registry.`
        : `GLEIF API returned HTTP ${resp.status}`
    );
  }

  const rows = Array.isArray(resp.json.data)
    ? resp.json.data
    : resp.json.data
      ? [resp.json.data]
      : [];
  if (rows.length === 0) {
    throw new Error(`No GLEIF LEI records matched "${cleanLei || cleanQuery}".`);
  }

  const normalized = rows.map(normalizeLeiRecord);
  const primary = normalized[0];
  const output = {
    ...primary,
    totalMatches: normalized.length,
    matches: normalized,
    providerUsed: "gleif-v1",
    checkedAt: new Date().toISOString(),
    cacheHit: false,
  };
  output.auditReceipt = sha256Hex({
    lei: output.lei,
    entityStatus: output.entityStatus,
    registrationStatus: output.registrationStatus,
    kybScore: output.kybScore,
    checkedAt: output.checkedAt,
  });
  return setCached(cacheKey, output);
}

async function probeTlsCert(domain, timeoutMs = 4500) {
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host: domain, port: 443, servername: domain, rejectUnauthorized: true },
      () => {
        const cert = socket.getPeerCertificate();
        const authorized = socket.authorized;
        socket.end();
        const validTo = cert?.valid_to ? new Date(cert.valid_to).toISOString() : null;
        const daysRemaining = cert?.valid_to
          ? Math.floor((Date.parse(cert.valid_to) - Date.now()) / 86_400_000)
          : null;
        resolve({
          tlsValid: Boolean(authorized),
          issuer: cert?.issuer?.O || cert?.issuer?.CN || null,
          validTo,
          daysRemaining,
        });
      }
    );
    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      resolve({ tlsValid: false, error: "TLS handshake timeout" });
    });
    socket.on("error", (err) => {
      resolve({ tlsValid: false, error: err.message });
    });
  });
}

export async function inspectDomainTrust(rawDomain) {
  const domain = normalizeDomain(rawDomain);
  const err = validatePublicDomain(domain);
  if (err) throw new Error(err);

  const cacheKey = `domain:${domain}`;
  const cached = getCached(cacheKey);
  if (cached) return { ...cached, cacheHit: true };

  const addrs = await dns.lookup(domain, { all: true }).catch(() => []);
  if (!addrs.length) {
    throw new Error(`Domain ${domain} failed public DNS resolution.`);
  }
  for (const a of addrs) {
    if (isPrivateIp(a.address)) {
      throw new Error(`SSRF Guard: ${domain} resolves to non-public IP ${a.address}.`);
    }
  }

  const [mxRes, txtRes, dmarcRes, tlsRes] = await Promise.all([
    dns.resolveMx(domain).catch(() => []),
    dns.resolveTxt(domain).catch(() => []),
    dns.resolveTxt(`_dmarc.${domain}`).catch(() => []),
    probeTlsCert(domain),
  ]);

  const flatTxt = txtRes.map((r) => r.join("")).filter(Boolean);
  const flatDmarc = dmarcRes.map((r) => r.join("")).filter(Boolean);
  const hasSpf = flatTxt.some((t) => t.toLowerCase().includes("v=spf1"));
  const hasDmarc = flatDmarc.some((t) => t.toLowerCase().includes("v=dmarc1"));
  const hasMx = mxRes.length > 0;

  let domainScore = 100;
  const flags = [];
  if (!tlsRes.tlsValid) {
    domainScore -= 40;
    flags.push("INVALID_OR_UNREACHABLE_TLS");
  } else if (typeof tlsRes.daysRemaining === "number" && tlsRes.daysRemaining < 14) {
    domainScore -= 15;
    flags.push("TLS_CERT_EXPIRING_SOON");
  }
  if (!hasMx) {
    domainScore -= 20;
    flags.push("NO_MX_MAIL_RECORDS");
  }
  if (!hasSpf) {
    domainScore -= 20;
    flags.push("MISSING_SPF_RECORD");
  }
  if (!hasDmarc) {
    domainScore -= 20;
    flags.push("MISSING_DMARC_RECORD");
  }
  domainScore = Math.max(0, Math.min(100, domainScore));

  const out = {
    domain,
    resolvedIps: addrs.slice(0, 4).map((a) => a.address),
    hasMx,
    mxHosts: mxRes.slice(0, 3).map((m) => m.exchange),
    hasSpf,
    hasDmarc,
    tlsValid: tlsRes.tlsValid,
    tlsIssuer: tlsRes.issuer || null,
    tlsValidTo: tlsRes.validTo || null,
    tlsDaysRemaining: tlsRes.daysRemaining ?? null,
    domainScore,
    domainFlags: flags,
  };
  return setCached(cacheKey, out);
}

export async function auditVendorKyb({
  cnpj = "",
  lei = "",
  query = "",
  domain = "",
  sample = false,
} = {}) {
  if (sample) return getSampleKyb();
  const hasEntity = Boolean(normalizeCnpj(cnpj) || normalizeLei(lei) || String(query || "").trim());
  const cleanDomain = normalizeDomain(domain);
  if (!hasEntity && !cleanDomain) {
    throw new Error("Provide cnpj, lei/query, and/or domain for KYB verification.");
  }

  let entityReport = null;
  let entityKind = "none";
  if (normalizeCnpj(cnpj)) {
    entityReport = await verifyBrazilCnpj({ cnpj });
    entityKind = "brazil_cnpj";
  } else if (normalizeLei(lei) || String(query || "").trim()) {
    entityReport = await verifyGlobalLei({ lei, query });
    entityKind = "gleif_lei";
  }

  const domainReport = cleanDomain ? await inspectDomainTrust(cleanDomain) : null;

  let compositeScore = 0;
  if (entityReport && domainReport) {
    compositeScore = Math.round(entityReport.kybScore * 0.65 + domainReport.domainScore * 0.35);
  } else if (entityReport) {
    compositeScore = entityReport.kybScore;
  } else if (domainReport) {
    compositeScore = domainReport.domainScore;
  }

  const riskFlags = [
    ...(entityReport?.riskFlags || []),
    ...(domainReport?.domainFlags || []),
  ];
  const verdict =
    compositeScore >= 80
      ? "PASS_LOW_RISK"
      : compositeScore >= 55
        ? "REVIEW_MEDIUM_RISK"
        : "BLOCK_HIGH_RISK";

  const out = {
    entityKind,
    legalName: entityReport?.legalName || null,
    identifier: entityReport?.cnpjFormatted || entityReport?.lei || null,
    kybScore: compositeScore,
    riskGrade: gradeFromScore(compositeScore),
    verdict,
    riskFlags,
    entity: entityReport,
    domainTrust: domainReport,
    checkedAt: new Date().toISOString(),
  };
  out.auditReceipt = sha256Hex({
    identifier: out.identifier,
    domain: domainReport?.domain || null,
    kybScore: out.kybScore,
    verdict: out.verdict,
    checkedAt: out.checkedAt,
  });
  return out;
}

export function getSampleCnpj() {
  return {
    cnpj: DEFAULT_SAMPLE_CNPJ,
    cnpjFormatted: formatCnpj(DEFAULT_SAMPLE_CNPJ),
    legalName: "BANCO DO BRASIL SA",
    tradeName: "DIRECAO GERAL",
    registrationStatus: "ATIVA",
    isActive: true,
    statusDate: "2005-11-03",
    entityType: "Sociedade de Economia Mista",
    companySize: "DEMAIS",
    shareCapitalBrl: 120000000000,
    foundedDate: "1966-08-01",
    simplesNacional: false,
    meiStatus: false,
    primaryActivity: { code: "6422100", description: "Bancos múltiplos, com carteira comercial" },
    secondaryActivitiesCount: 1,
    address: {
      street: "QUADRA SAUN QUADRA 5 LOTE B",
      district: "ASA NORTE",
      city: "BRASILIA",
      state: "DF",
      cep: "70040912",
    },
    shareholdersCount: 2,
    shareholders: [
      { name: "ALAN CARLOS GUEDES DE OLIVEIRA", role: "Diretor", entryDate: "2024-06-14" },
      { name: "UNIAO FEDERAL", role: "Acionista Controlador", entryDate: "1966-08-01" },
    ],
    providerUsed: "sample-calibrated",
    kybScore: 100,
    riskGrade: "A",
    riskFlags: [],
    checkedAt: "2026-12-12T11:30:00.000Z",
    cacheHit: true,
    auditReceipt: "3f8c2a1b44f7c9109c3a7d84e9a6a91d8e5f1e72c9f10b4d118a3f90b2e1d740",
  };
}

export function getSampleLei() {
  return {
    lei: DEFAULT_SAMPLE_LEI,
    legalName: "Apple Inc.",
    jurisdiction: "US-CA",
    legalFormCode: "XTIQ",
    entityCategory: "GENERAL",
    entityStatus: "ACTIVE",
    registrationStatus: "ISSUED",
    initialRegistrationDate: "2012-06-06T15:55:00Z",
    lastUpdateDate: "2026-09-12T00:00:00Z",
    nextRenewalDate: "2027-07-08T19:33:00Z",
    managingLou: "5493001KJTIIGC8Y1R12",
    legalAddress: { city: "Cupertino", region: "US-CA", country: "US", postalCode: "95014" },
    headquartersAddress: { city: "Cupertino", region: "US-CA", country: "US", postalCode: "95014" },
    kybScore: 100,
    riskGrade: "A",
    riskFlags: [],
    totalMatches: 1,
    providerUsed: "sample-calibrated",
    checkedAt: "2026-12-12T11:30:00.000Z",
    cacheHit: true,
    auditReceipt: "91d4c8e7a03f124455b6c8e9012f3456789abcdef0123456789abcdef0123456",
  };
}

export function getSampleKyb() {
  const entity = getSampleLei();
  return {
    entityKind: "gleif_lei",
    legalName: entity.legalName,
    identifier: entity.lei,
    kybScore: 95,
    riskGrade: "A",
    verdict: "PASS_LOW_RISK",
    riskFlags: [],
    entity,
    domainTrust: {
      domain: DEFAULT_SAMPLE_DOMAIN,
      resolvedIps: ["76.76.21.21"],
      hasMx: true,
      mxHosts: ["mx1.improvmx.com"],
      hasSpf: true,
      hasDmarc: true,
      tlsValid: true,
      tlsIssuer: "Let's Encrypt",
      tlsDaysRemaining: 62,
      domainScore: 100,
      domainFlags: [],
    },
    checkedAt: "2026-12-12T11:30:00.000Z",
    auditReceipt: "e28d1f77c504b12011a44ff62d887a3b149a90c17f55a2c0e3112a6c449a7f18",
  };
}
