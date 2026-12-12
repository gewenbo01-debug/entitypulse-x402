/**
 * 5-Chain EVM USDC/USDT Transfer Verifier + HMAC-SHA256 Kit Token + Pure-Node ZIP Builder.
 */

import crypto from "node:crypto";
import { EVM_PAYMENT_CHAINS, LICENSE_SIGNING_SECRET, PAY_TO_ADDRESS, PRICING } from "./config.js";
import { buildEntityPulseKitFiles, buildSampleKitFiles } from "./kitFiles.js";

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipBuffer(files = buildEntityPulseKitFiles(), rootDir = "entitypulse-kyb-kit/") {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(`${rootDir}${file.name}`, "utf8");
    const dataBuf = Buffer.from(file.content, "utf8");
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x5421, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x5421, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, dataBuf);
    centralParts.push(central);
    offset += local.length + dataBuf.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

export function buildSampleZipBuffer() {
  return buildZipBuffer(buildSampleKitFiles(), "entitypulse-sample-kit/");
}

export function getKitManifest() {
  const files = buildEntityPulseKitFiles();
  return {
    kitName: "EntityPulse KYB Guard Kit v1.0",
    priceUsd: PRICING.kitUsd,
    totalFiles: files.length,
    files: files.map((f) => ({ name: f.name, bytes: Buffer.byteLength(f.content, "utf8") })),
  };
}

export function signKitToken({ chain, txHash, tokenSymbol, amountUsd }) {
  const payload = {
    v: 1,
    chain,
    txHash: String(txHash).toLowerCase(),
    token: tokenSymbol,
    amountUsd,
    exp: Date.now() + 30 * 24 * 3600 * 1000,
  };
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", LICENSE_SIGNING_SECRET).update(b64).digest("base64url");
  return `${b64}.${sig}`;
}

export function verifyKitToken(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) {
    return { valid: false, reason: "Missing or malformed license token." };
  }
  const [b64, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", LICENSE_SIGNING_SECRET).update(b64).digest("base64url");
  const sigBuf = Buffer.from(sig || "", "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: "Invalid license token signature." };
  }
  try {
    const payload = JSON.parse(Buffer.from(b64, "base64url").toString("utf8"));
    if (payload.exp && Date.now() > payload.exp) {
      return { valid: false, reason: "License token expired." };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: "Corrupted token payload." };
  }
}

export function evaluateReceiptLogs(logs, chainConfig, minAtomic = PRICING.kitAtomic) {
  const payToLower = PAY_TO_ADDRESS.toLowerCase();
  const tokenMap = new Map(
    Object.entries(chainConfig.tokens).map(([sym, meta]) => [meta.address.toLowerCase(), { sym, ...meta }])
  );

  for (const log of logs || []) {
    const addr = String(log.address || "").toLowerCase();
    const token = tokenMap.get(addr);
    if (!token) continue;
    const topics = log.topics || [];
    if (String(topics[0] || "").toLowerCase() !== TRANSFER_TOPIC) continue;
    if (topics.length < 3) continue;
    const toAddr = `0x${String(topics[2]).slice(-40).toLowerCase()}`;
    if (toAddr !== payToLower) continue;

    const rawAmount = BigInt(log.data || "0x0");
    if (rawAmount >= BigInt(minAtomic)) {
      const amountUsd = Number(rawAmount) / 10 ** token.decimals;
      return { matched: true, tokenSymbol: token.sym, amountUsd, rawAmount: rawAmount.toString() };
    }
  }
  return { matched: false };
}

async function fetchReceiptWithFailover(rpcUrls, txHash, fetchImpl = fetch) {
  for (const url of rpcUrls) {
    try {
      const resp = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "eth_getTransactionReceipt",
          params: [txHash],
        }),
      });
      const json = await resp.json().catch(() => null);
      if (json && "result" in json) return json.result;
    } catch {
      // try next RPC
    }
  }
  return null;
}

export async function verifyOnChainStablecoinOrder({ chain = "base", txHash = "", fetchImpl = fetch }) {
  const chainKey = String(chain || "").toLowerCase();
  const chainCfg = EVM_PAYMENT_CHAINS[chainKey];
  if (!chainCfg) {
    return {
      status: 400,
      verified: false,
      error: `Unsupported chain '${chain}'. Supported: ${Object.keys(EVM_PAYMENT_CHAINS).join(", ")}`,
    };
  }
  if (!/^0x[a-fA-F0-9]{64}$/.test(String(txHash || "").trim())) {
    return { status: 400, verified: false, error: "Invalid txHash (expected 0x + 64 hex chars)." };
  }

  const rpcUrls = chainCfg.rpcUrls || [chainCfg.rpcUrl];
  const receipt = await fetchReceiptWithFailover(rpcUrls, txHash.trim(), fetchImpl);
  if (!receipt) {
    return { status: 404, verified: false, error: `Transaction not found or pending on ${chainCfg.name}.` };
  }
  if (receipt.status !== "0x1") {
    return { status: 400, verified: false, error: "Transaction reverted on-chain." };
  }

  const hit = evaluateReceiptLogs(receipt.logs, chainCfg, PRICING.kitAtomic);
  if (!hit.matched) {
    return {
      status: 402,
      verified: false,
      error: `No >= $${PRICING.kitUsd} USDC/USDT transfer to ${PAY_TO_ADDRESS} found in tx logs.`,
    };
  }

  const token = signKitToken({
    chain: chainKey,
    txHash: txHash.trim(),
    tokenSymbol: hit.tokenSymbol,
    amountUsd: hit.amountUsd,
  });

  return {
    status: 200,
    verified: true,
    chain: chainCfg.name,
    tokenSymbol: hit.tokenSymbol,
    amountUsd: hit.amountUsd,
    downloadUrl: `/api/download-kit?token=${encodeURIComponent(token)}`,
  };
}
