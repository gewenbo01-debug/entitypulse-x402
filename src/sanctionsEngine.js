/**
 * Zero-API-key Official US Treasury OFAC SDN + UN Consolidated Sanctions Screener.
 * Loads bundled gzipped government index (20,643 entries + 521 crypto addresses) in ~15ms
 * for deterministic O(1) wallet screening and fuzzy/exact entity & alias matching.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INDEX_PATH = path.resolve(__dirname, "..", "data", "sanctions-index.json.gz");

let cachedIndex = null;

function sha256Hex(obj) {
  return crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex");
}

export function normalizeEntityText(raw) {
  return String(raw || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeWalletAddress(raw) {
  return String(raw || "").trim().toLowerCase();
}

function isLikelyCryptoAddress(val) {
  const s = String(val || "").trim();
  return (
    /^0x[0-9a-fA-F]{40}$/.test(s) ||
    /^bc1[a-z0-9]{25,62}$/i.test(s) ||
    /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(s) ||
    /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(s)
  );
}

function bigrams(str) {
  const s = ` ${str} `;
  const out = new Set();
  for (let i = 0; i < s.length - 1; i++) {
    out.add(s.slice(i, i + 2));
  }
  return out;
}

function diceSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ba = bigrams(a);
  const bb = bigrams(b);
  let overlap = 0;
  for (const g of ba) {
    if (bb.has(g)) overlap++;
  }
  return (2 * overlap) / (ba.size + bb.size);
}

function scoreNameMatch(queryNorm, queryTokens, candidateNorm) {
  if (!queryNorm || !candidateNorm) return 0;
  if (queryNorm === candidateNorm) return 1.0;

  // Guard short queries (<5 chars) against noisy substring matches
  if (queryNorm.length >= 5 && (candidateNorm.includes(queryNorm) || queryNorm.includes(candidateNorm))) {
    const lenRatio = Math.min(queryNorm.length, candidateNorm.length) / Math.max(queryNorm.length, candidateNorm.length);
    return Number((0.82 + 0.16 * lenRatio).toFixed(4));
  }

  const candTokens = candidateNorm.split(" ").filter((t) => t.length >= 2);
  if (queryTokens.length && candTokens.length) {
    const candSet = new Set(candTokens);
    const shared = queryTokens.filter((t) => candSet.has(t)).length;
    if (shared > 0) {
      const tokenOverlap = shared / Math.max(queryTokens.length, candTokens.length);
      const dice = diceSimilarity(queryNorm, candidateNorm);
      return Number((0.65 * tokenOverlap + 0.35 * dice).toFixed(4));
    }
  }

  return Number(diceSimilarity(queryNorm, candidateNorm).toFixed(4));
}

export function loadSanctionsIndex() {
  if (cachedIndex) return cachedIndex;
  const gz = fs.readFileSync(INDEX_PATH);
  const raw = zlib.gunzipSync(gz).toString("utf8");
  const parsed = JSON.parse(raw);

  const walletMap = new Map();
  const entries = (parsed.entries || []).map((e) => {
    const normName = normalizeEntityText(e.name);
    const normAliases = (e.aliases || []).map((a) => ({ raw: a, norm: normalizeEntityText(a) })).filter((a) => a.norm);
    for (const w of e.wallets || []) {
      const key = normalizeWalletAddress(w.address);
      if (!key) continue;
      if (!walletMap.has(key)) walletMap.set(key, []);
      walletMap.get(key).push({ entry: e, asset: w.asset, address: w.address });
    }
    return {
      ...e,
      normName,
      normAliases,
    };
  });

  cachedIndex = {
    generatedAtUtc: parsed.generatedAtUtc,
    sources: parsed.sources,
    counts: parsed.counts,
    entries,
    walletMap,
  };
  return cachedIndex;
}

export function validateSanctionsInput({ query, address }) {
  const q = String(query || "").trim();
  const a = String(address || "").trim();
  if (!q && !a) {
    return "Provide query (entity/individual name) and/or address (crypto wallet) to screen.";
  }
  if (q && q.length < 2) {
    return "Query must be at least 2 characters.";
  }
  if (q.length > 160 || a.length > 120) {
    return "Input exceeds maximum length.";
  }
  return null;
}

export function screenSanctions({ query = "", address = "", minScore = 0.78, limit = 10 } = {}) {
  const index = loadSanctionsIndex();
  const cleanQuery = String(query || "").trim();
  let cleanAddr = String(address || "").trim();
  if (!cleanAddr && isLikelyCryptoAddress(cleanQuery)) {
    cleanAddr = cleanQuery;
  }

  const threshold = Math.max(0.5, Math.min(1.0, Number(minScore) || 0.78));
  const maxResults = Math.max(1, Math.min(25, Number(limit) || 10));

  const matches = [];
  const seenIds = new Set();

  if (cleanAddr) {
    const addrHits = index.walletMap.get(normalizeWalletAddress(cleanAddr)) || [];
    for (const hit of addrHits) {
      if (seenIds.has(hit.entry.id)) continue;
      seenIds.add(hit.entry.id);
      matches.push({
        id: hit.entry.id,
        source: hit.entry.src,
        name: hit.entry.name,
        entityType: hit.entry.type,
        program: hit.entry.prog || hit.entry.src,
        matchType: "EXACT_WALLET",
        matchedValue: `${hit.asset}:${hit.address}`,
        score: 1.0,
        walletsCount: (hit.entry.wallets || []).length,
        sampleWallets: (hit.entry.wallets || []).slice(0, 5),
      });
    }
  }

  const queryNorm = normalizeEntityText(cleanQuery);
  if (queryNorm && !isLikelyCryptoAddress(cleanQuery)) {
    const queryTokens = queryNorm.split(" ").filter((t) => t.length >= 2);
    const scored = [];
    for (const entry of index.entries) {
      if (seenIds.has(entry.id)) continue;
      let bestScore = scoreNameMatch(queryNorm, queryTokens, entry.normName);
      let matchType = bestScore === 1 ? "EXACT_NAME" : "FUZZY_NAME";
      let matchedValue = entry.name;

      for (const al of entry.normAliases) {
        const s = scoreNameMatch(queryNorm, queryTokens, al.norm);
        if (s > bestScore) {
          bestScore = s;
          matchType = s === 1 ? "EXACT_ALIAS" : "FUZZY_ALIAS";
          matchedValue = al.raw;
        }
      }

      if (bestScore >= threshold) {
        scored.push({
          id: entry.id,
          source: entry.src,
          name: entry.name,
          entityType: entry.type,
          program: entry.prog || entry.src,
          matchType,
          matchedValue,
          score: bestScore,
          walletsCount: (entry.wallets || []).length,
          sampleWallets: (entry.wallets || []).slice(0, 5),
        });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    for (const item of scored) {
      if (matches.length >= maxResults) break;
      seenIds.add(item.id);
      matches.push(item);
    }
  }

  const topScore = matches.length ? Math.max(...matches.map((m) => m.score)) : 0;
  const riskLevel =
    topScore >= 0.92
      ? "CRITICAL_SANCTIONED"
      : matches.length > 0
        ? "REVIEW_POTENTIAL_MATCH"
        : "CLEAR";
  const verdict =
    topScore >= 0.92
      ? "BLOCK_SANCTIONED"
      : matches.length > 0
        ? "REVIEW_POTENTIAL_MATCH"
        : "PASS_CLEAR";
  const kybScore = topScore >= 0.92 ? 0 : matches.length > 0 ? 45 : 100;
  const riskFlags = matches.length
    ? Array.from(new Set(matches.map((m) => `SANCTIONS_${m.source}`)))
    : [];

  const checkedAt = new Date().toISOString();
  const out = {
    query: cleanQuery || null,
    address: cleanAddr || null,
    matched: matches.length > 0,
    matchCount: matches.length,
    topScore,
    riskLevel,
    verdict,
    kybScore,
    riskFlags,
    matches: matches.slice(0, maxResults),
    dataset: {
      ofacEntries: index.counts?.ofac || 0,
      unEntries: index.counts?.un || 0,
      totalEntries: index.counts?.total || 0,
      sanctionedWallets: index.counts?.wallets || 0,
      generatedAtUtc: index.generatedAtUtc,
    },
    checkedAt,
  };
  out.auditReceipt = sha256Hex({
    query: out.query,
    address: out.address,
    verdict: out.verdict,
    topMatchId: out.matches[0]?.id || null,
    checkedAt: out.checkedAt,
  });
  return out;
}

export function getSampleSanctions() {
  return screenSanctions({ query: "LAZARUS GROUP" });
}
