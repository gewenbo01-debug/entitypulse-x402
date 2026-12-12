import assert from "node:assert/strict";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { validateCnpj, validateLei, validatePublicDomain } from "../src/entityEngine.js";
import { screenSanctions, validateSanctionsInput } from "../src/sanctionsEngine.js";
import { buildX402Catalog } from "../src/discovery.js";
import { handleMcpRequest } from "../src/mcp.js";
import { routeRequest } from "../src/router.js";
import { buildZipBuffer, evaluateReceiptLogs, signKitToken, verifyKitToken } from "../src/txVerifier.js";
import { EVM_PAYMENT_CHAINS, PAY_TO_ADDRESS } from "../src/config.js";

// 1. Checksum & SSRF validation
assert.equal(validateCnpj("00.000.000/0001-91"), null);
assert.ok(validateCnpj("00.000.000/0001-92"));
assert.ok(validateCnpj("11111111111111"));
assert.equal(validateLei("HWUPKR0MPOU8FGXBT394"), null);
assert.ok(validateLei("HWUPKR0MPOU8FGXBT395"));
assert.equal(validatePublicDomain("psyverse.fun"), null);
assert.ok(validatePublicDomain("127.0.0.1"));
assert.ok(validatePublicDomain("localhost"));
assert.ok(validatePublicDomain("169.254.169.254"));
assert.ok(validatePublicDomain("metadata.google.internal"));
assert.equal(validateSanctionsInput({ query: "LAZARUS GROUP" }), null);
assert.ok(validateSanctionsInput({ query: "a" }));

const sHit = screenSanctions({ query: "LAZARUS GROUP" });
assert.equal(sHit.matched, true);
assert.equal(sHit.verdict, "BLOCK_SANCTIONED");
assert.equal(sHit.matches[0].id, "OFAC-27307");

const wHit = screenSanctions({ address: "0x098B716B8Aaf21512996dC57EB0615e2383E2f96" });
assert.equal(wHit.matched, true);
assert.equal(wHit.matches[0].matchType, "EXACT_WALLET");

const clearHit = screenSanctions({ query: "Psyverse Open Research Lab" });
assert.equal(clearHit.matched, false);
assert.equal(clearHit.verdict, "PASS_CLEAR");

// 2. ZIP & HMAC license token
const zip = buildZipBuffer();
assert.ok(zip.subarray(0, 2).equals(Buffer.from("PK")));
const token = signKitToken({ chain: "base", txHash: "0x" + "a".repeat(64), tokenSymbol: "USDC", amountUsd: 19 });
assert.equal(verifyKitToken(token).valid, true);
assert.equal(verifyKitToken(token + "tamper").valid, false);

// 3. On-chain USDC/USDT log matching (Base USDC & Arbitrum USDT)
const padAddr = "0x000000000000000000000000" + PAY_TO_ADDRESS.slice(2).toLowerCase();
const transferTopic = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const arbHit = evaluateReceiptLogs(
  [
    {
      address: EVM_PAYMENT_CHAINS.arbitrum.tokens.USDT.address,
      topics: [transferTopic, padAddr, padAddr],
      data: "0x" + (19_000_000).toString(16),
    },
  ],
  EVM_PAYMENT_CHAINS.arbitrum
);
assert.equal(arbHit.matched, true);
assert.equal(arbHit.tokenSymbol, "USDT");

// 4. HTTP server routes & 402-first + HEAD support
const server = http.createServer((req, res) => routeRequest(req, res));
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

try {
  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  const homeHtml = await home.text();
  assert.ok(homeHtml.includes("dashboard.psyverse.fun/tracker.js"));
  assert.ok(homeHtml.includes("glama.ai/mcp/connectors/io.github.gewenbo01-debug/entitypulse-x402"));

  const headRes = await fetch(`${base}/`, { method: "HEAD" });
  assert.equal(headRes.status, 200);

  const headSitemap = await fetch(`${base}/sitemap.xml`, { method: "HEAD" });
  assert.equal(headSitemap.status, 200);

  for (const ep of ["/api/entity/cnpj", "/api/entity/lei", "/api/entity/kyb", "/api/entity/sanctions"]) {
    const r402 = await fetch(`${base}${ep}`);
    assert.equal(r402.status, 402, `${ep} must return 402-first`);
    assert.ok(r402.headers.get("payment-required"));
  }

  const sampleKyb = await fetch(`${base}/api/sample/kyb`);
  assert.equal(sampleKyb.status, 200);
  const kybJson = await sampleKyb.json();
  assert.equal(kybJson.verdict, "PASS_LOW_RISK");

  const sampleSanctions = await fetch(`${base}/api/sample/sanctions`);
  assert.equal(sampleSanctions.status, 200);
  const sancJson = await sampleSanctions.json();
  assert.equal(sancJson.verdict, "BLOCK_SANCTIONED");

  const x402Catalog = buildX402Catalog(base);
  assert.equal(x402Catalog.resources.length, 4);
  assert.ok(Array.isArray(x402Catalog.accepts) && x402Catalog.accepts.length === 1);

  const mcpList = await handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
  assert.equal(mcpList.result.tools.length, 8);
  for (const t of mcpList.result.tools) {
    assert.equal(t.annotations.readOnlyHint, true);
    assert.equal(t.inputSchema.additionalProperties, false);
  }
} finally {
  server.close();
}

// 5. CLI --stdio & --sample round-trip
const cliSample = spawnSync("node", ["bin/cli.mjs", "--sample"], { encoding: "utf8" });
assert.equal(cliSample.status, 0);
assert.ok(JSON.parse(cliSample.stdout).cnpj.legalName.includes("BANCO DO BRASIL"));

const stdioRes = spawnSync(
  "node",
  ["bin/cli.mjs", "--stdio"],
  {
    input: JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "verify_brazil_cnpj", arguments: { sample: true } } }) + "\n",
    encoding: "utf8",
  }
);
assert.equal(stdioRes.status, 0);
const rpcOut = JSON.parse(stdioRes.stdout.trim());
assert.equal(rpcOut.id, 7);
assert.equal(rpcOut.result.structuredContent.isActive, true);

console.log("ALL EntityPulse x402 TESTS PASSED (5/5)");
