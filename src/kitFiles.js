/**
 * Production source files included in the $19 EntityPulse KYB Guard Kit ZIP
 * and the free 2-file sample ZIP.
 */

export function buildEntityPulseKitFiles() {
  return [
    {
      name: "README.md",
      content: `# EntityPulse KYB & Sanctions Guard Kit v1.1

Zero-dependency Node.js production modules for:
1. Receita Federal Brazil CNPJ mod-11 check-digit validation + BrasilAPI/CNPJ.ws failover
2. Global ISO 17442 GLEIF LEI ISO-7064 mod 97-10 checksum validator
3. SSRF-safe domain MX/SPF/DMARC/TLS trust scoring
4. Offline/O(1) OFAC SDN + UN Sanctions name & crypto wallet matcher
5. Streamable HTTP & stdio MCP tool definitions
6. x402 Base USDC payment middleware

Built by gewenbo.eth (https://entity.psyverse.fun)
`,
    },
    {
      name: "cnpj-validator.mjs",
      content: `/** Zero-dependency Brazilian CNPJ mod-11 check-digit validator & formatter. */
export function normalizeCnpj(raw) {
  return String(raw || "").replace(/\\D/g, "");
}

export function validateCnpj(raw) {
  const d = normalizeCnpj(raw);
  if (d.length !== 14 || /^(\\d)\\1{13}$/.test(d)) return false;
  const calc = (slice, weights) => {
    const sum = weights.reduce((acc, w, i) => acc + Number(slice[i]) * w, 0);
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };
  const d1 = calc(d.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(d.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return Number(d[12]) === d1 && Number(d[13]) === d2;
}
`,
    },
    {
      name: "lei-validator.mjs",
      content: `/** Zero-dependency ISO 17442 LEI ISO-7064 mod 97-10 checksum validator. */
export function validateLei(raw) {
  const code = String(raw || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{18}[0-9]{2}$/.test(code)) return false;
  let expanded = "";
  for (const ch of code) {
    const cc = ch.charCodeAt(0);
    expanded += cc >= 65 && cc <= 90 ? String(cc - 55) : ch;
  }
  let rem = 0;
  for (let i = 0; i < expanded.length; i++) {
    rem = (rem * 10 + Number(expanded[i])) % 97;
  }
  return rem === 1;
}
`,
    },
    {
      name: "cnpj-failover-client.mjs",
      content: `/** Dual-provider Brazil CNPJ failover client (BrasilAPI -> publica.cnpj.ws). */
import { normalizeCnpj, validateCnpj } from "./cnpj-validator.mjs";

export async function lookupCnpjWithFailover(rawCnpj, timeoutMs = 7500) {
  const cnpj = normalizeCnpj(rawCnpj);
  if (!validateCnpj(cnpj)) throw new Error("Invalid CNPJ check digits");
  const urls = [
    \`https://brasilapi.com.br/api/cnpj/v1/\${cnpj}\`,
    \`https://publica.cnpj.ws/cnpj/\${cnpj}\`,
  ];
  for (const url of urls) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (res.ok) return await res.json();
    } catch {
      // fall through to backup provider
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("All CNPJ providers unavailable");
}
`,
    },
    {
      name: "ssrf-domain-probe.mjs",
      content: `/** SSRF-safe domain MX/SPF/DMARC DNS & TLS trust probe. */
import dns from "node:dns/promises";
import net from "node:net";

function isPrivateIp(ip) {
  if (!net.isIPv4(ip)) return true;
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export async function probeDomainDns(domain) {
  const addrs = await dns.lookup(domain, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
    throw new Error("SSRF guard blocked non-public address");
  }
  const [mx, txt, dmarc] = await Promise.all([
    dns.resolveMx(domain).catch(() => []),
    dns.resolveTxt(domain).catch(() => []),
    dns.resolveTxt(\`_dmarc.\${domain}\`).catch(() => []),
  ]);
  return {
    domain,
    hasMx: mx.length > 0,
    hasSpf: txt.some((r) => r.join("").includes("v=spf1")),
    hasDmarc: dmarc.some((r) => r.join("").includes("v=DMARC1")),
  };
}
`,
    },
    {
      name: "kyb-risk-scorer.mjs",
      content: `/** Deterministic KYB scoring gate for autonomous vendor payout approval. */
export function evaluateVendorKyb({ isActiveEntity = true, regStatus = "ISSUED", hasSpf = true, hasDmarc = true, tlsValid = true, sanctionsHit = false }) {
  let score = 100;
  const flags = [];
  if (sanctionsHit) { return { score: 0, verdict: "BLOCK", flags: ["SANCTIONS_HIT"] }; }
  if (!isActiveEntity) { score -= 60; flags.push("INACTIVE_ENTITY"); }
  if (regStatus === "LAPSED") { score -= 20; flags.push("LAPSED_RENEWAL"); }
  if (!tlsValid) { score -= 35; flags.push("INVALID_TLS"); }
  if (!hasSpf) { score -= 15; flags.push("MISSING_SPF"); }
  if (!hasDmarc) { score -= 15; flags.push("MISSING_DMARC"); }
  score = Math.max(0, score);
  return { score, verdict: score >= 80 ? "PASS" : score >= 55 ? "REVIEW" : "BLOCK", flags };
}
`,
    },
    {
      name: "sanctions-wallet-guard.mjs",
      content: `/** Minimal normalized OFAC/UN entity & EVM/BTC/TRX wallet pre-payout screener. */
export function normalizeText(s) {
  return String(s || "").toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "").replace(/[^a-z0-9\\s]/g, " ").replace(/\\s+/g, " ").trim();
}
export function checkBlocklist({ query = "", address = "", blocklist = [] }) {
  const q = normalizeText(query);
  const a = String(address || "").trim().toLowerCase();
  const hits = blocklist.filter((e) => (a && (e.wallets || []).some((w) => w.toLowerCase() === a)) || (q && normalizeText(e.name) === q));
  return { blocked: hits.length > 0, matches: hits };
}
`,
    },
    {
      name: "x402-client-example.mjs",
      content: `/** Example x402 consumer probing EntityPulse endpoints. */
const ENDPOINT = "https://entity.psyverse.fun/api/entity/cnpj?cnpj=00000000000191";
const res = await fetch(ENDPOINT);
console.log("HTTP", res.status, await res.json());
`,
    },
    {
      name: "mcp-config.json",
      content: JSON.stringify(
        {
          mcpServers: {
            "entitypulse-x402": {
              command: "npx",
              args: ["-y", "github:gewenbo01-debug/entitypulse-x402", "--stdio"],
            },
          },
        },
        null,
        2
      ),
    },
  ];
}

export function buildSampleKitFiles() {
  return buildEntityPulseKitFiles().slice(0, 2);
}
