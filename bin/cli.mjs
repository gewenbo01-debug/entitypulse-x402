#!/usr/bin/env node
import readline from "node:readline";
import {
  DEFAULT_SAMPLE_CNPJ,
  DEFAULT_SAMPLE_DOMAIN,
  DEFAULT_SAMPLE_LEI,
  DEFAULT_SAMPLE_SANCTIONS_QUERY,
} from "../src/config.js";
import {
  auditVendorKyb,
  getSampleCnpj,
  getSampleKyb,
  getSampleLei,
  verifyBrazilCnpj,
  verifyGlobalLei,
} from "../src/entityEngine.js";
import { getSampleSanctions, screenSanctions } from "../src/sanctionsEngine.js";
import { handleMcpRequest } from "../src/mcp.js";

const args = process.argv.slice(2);

if (args.includes("--stdio")) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const rpc = JSON.parse(trimmed);
      const out = await handleMcpRequest(rpc);
      if (out !== null) process.stdout.write(JSON.stringify(out) + "\n");
    } catch (err) {
      process.stdout.write(
        JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } }) + "\n"
      );
    }
  });
} else if (args.includes("--sample")) {
  console.log(
    JSON.stringify(
      { cnpj: getSampleCnpj(), lei: getSampleLei(), kyb: getSampleKyb(), sanctions: getSampleSanctions() },
      null,
      2
    )
  );
} else if (args.includes("--sanctions")) {
  const idx = args.indexOf("--sanctions");
  const val = args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : DEFAULT_SAMPLE_SANCTIONS_QUERY;
  const isWallet = /^0x[0-9a-fA-F]{40}$/.test(val.trim());
  console.log(JSON.stringify(screenSanctions(isWallet ? { address: val } : { query: val }), null, 2));
} else if (args.includes("--cnpj")) {
  const idx = args.indexOf("--cnpj");
  const cnpj = args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : DEFAULT_SAMPLE_CNPJ;
  console.log(JSON.stringify(await verifyBrazilCnpj({ cnpj }), null, 2));
} else if (args.includes("--lei")) {
  const idx = args.indexOf("--lei");
  const val = args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : DEFAULT_SAMPLE_LEI;
  const isLei = /^[A-Za-z0-9]{20}$/.test(val.trim());
  console.log(JSON.stringify(await verifyGlobalLei(isLei ? { lei: val } : { query: val }), null, 2));
} else if (args.includes("--kyb")) {
  const idx = args.indexOf("--kyb");
  const dom = args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : DEFAULT_SAMPLE_DOMAIN;
  console.log(JSON.stringify(await auditVendorKyb({ lei: DEFAULT_SAMPLE_LEI, domain: dom }), null, 2));
} else {
  console.log(`EntityPulse x402 CLI
Usage:
  entitypulse-x402 --sample
  entitypulse-x402 --cnpj [14-digit-CNPJ]
  entitypulse-x402 --lei [20-char-LEI or Company Name]
  entitypulse-x402 --kyb [domain]
  entitypulse-x402 --sanctions [name or 0x wallet]
  entitypulse-x402 --stdio`);
}
