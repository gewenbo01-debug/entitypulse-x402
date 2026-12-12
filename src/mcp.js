/**
 * Streamable HTTP & stdio MCP Server for EntityPulse x402.
 */

import {
  DEFAULT_SAMPLE_CNPJ,
  DEFAULT_SAMPLE_DOMAIN,
  DEFAULT_SAMPLE_LEI,
  DEFAULT_SAMPLE_SANCTIONS_QUERY,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import {
  auditVendorKyb,
  getSampleCnpj,
  getSampleKyb,
  getSampleLei,
  normalizeCnpj,
  normalizeDomain,
  normalizeLei,
  validateCnpj,
  validateLei,
  validatePublicDomain,
  verifyBrazilCnpj,
  verifyGlobalLei,
} from "./entityEngine.js";
import { getSampleSanctions, screenSanctions, validateSanctionsInput } from "./sanctionsEngine.js";
import { buildPaymentRequiredBody, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

const TOOL_LIST = [
  {
    name: "verify_brazil_cnpj",
    description:
      "Verify a 14-digit Brazilian Receita Federal CNPJ for legal name, ATIVA/BAIXADA status, QSA shareholders, CNAE activity, and capital with BrasilAPI -> CNPJ.ws failover (or pass sample=true).",
    annotations: {
      title: "Brazil CNPJ & QSA Verification",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        cnpj: { type: "string", description: "14-digit Brazilian CNPJ (formatted or raw digits)" },
        sample: { type: "boolean", description: "Return calibrated offline sample without network calls" },
      },
    },
  },
  {
    name: "verify_global_lei",
    description:
      "Verify an ISO 17442 20-char Legal Entity Identifier (LEI) or search by legal name against the official GLEIF v1 registry (or pass sample=true).",
    annotations: {
      title: "Global GLEIF LEI Corporate Lookup",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        lei: { type: "string", minLength: 20, maxLength: 20, description: "20-char ISO 17442 LEI code" },
        query: { type: "string", minLength: 2, maxLength: 120, description: "Company legal name search query" },
        sample: { type: "boolean", description: "Return calibrated offline sample without network calls" },
      },
    },
  },
  {
    name: "audit_vendor_kyb",
    description:
      "Run a composite vendor KYB trust audit combining Brazil CNPJ or GLEIF LEI verification with SSRF-guarded public domain MX, SPF, DMARC, and TLS checks.",
    annotations: {
      title: "Composite Vendor KYB & Domain Trust Audit",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        cnpj: { type: "string", description: "Optional 14-digit Brazilian CNPJ" },
        lei: { type: "string", description: "Optional 20-char GLEIF LEI" },
        query: { type: "string", description: "Optional legal entity name for GLEIF lookup" },
        domain: { type: "string", description: "Optional public vendor domain (e.g. psyverse.fun)" },
        sample: { type: "boolean", description: "Return calibrated offline sample without network calls" },
      },
    },
  },
  {
    name: "verify_brazil_cnpj_paid",
    description:
      "Paid x402 endpoint ($0.002 Base USDC): live Brazil CNPJ Receita Federal status, QSA shareholders & SHA-256 auditReceipt.",
    annotations: {
      title: "Paid Brazil CNPJ Verification (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["cnpj"],
      properties: {
        cnpj: { type: "string", description: "14-digit Brazilian CNPJ" },
      },
    },
  },
  {
    name: "verify_global_lei_paid",
    description:
      "Paid x402 endpoint ($0.003 Base USDC): live GLEIF ISO 17442 LEI verification, renewal status & SHA-256 auditReceipt.",
    annotations: {
      title: "Paid Global GLEIF LEI Lookup (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        lei: { type: "string", minLength: 20, maxLength: 20 },
        query: { type: "string", minLength: 2, maxLength: 120 },
      },
    },
  },
  {
    name: "audit_vendor_kyb_paid",
    description:
      "Paid x402 endpoint ($0.004 Base USDC): full composite Vendor KYB + DNS/SPF/DMARC/TLS trust dossier & SHA-256 auditReceipt.",
    annotations: {
      title: "Paid Composite Vendor KYB Audit (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        cnpj: { type: "string" },
        lei: { type: "string" },
        query: { type: "string" },
        domain: { type: "string" },
      },
    },
  },
  {
    name: "screen_global_sanctions",
    description:
      "Screen an entity name, alias, or crypto wallet address (0x/BTC/TRX) against 20,643+ official US Treasury OFAC SDN & UN Consolidated Sanctions entries (or pass sample=true).",
    annotations: {
      title: "OFAC SDN & UN Sanctions Screening",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string", description: "Entity or individual name to screen" },
        address: { type: "string", description: "Optional EVM/BTC/TRX wallet address to screen" },
        sample: { type: "boolean", description: "Return calibrated sample without args" },
      },
    },
  },
  {
    name: "screen_global_sanctions_paid",
    description:
      "Paid x402 endpoint ($0.05 Base USDC): official US Treasury OFAC SDN & UN Consolidated Sanctions + Crypto Wallet screening with SHA-256 auditReceipt.",
    annotations: {
      title: "Paid OFAC & UN Sanctions Screening (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string", description: "Entity or individual name to screen" },
        address: { type: "string", description: "Optional EVM/BTC/TRX wallet address to screen" },
      },
    },
  },
];

export const MCP_TOOLS = TOOL_LIST;

function jsonRpcError(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function toolResult(data, isError = false) {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    structuredContent: data,
    isError,
  };
}

async function runPaidMcpTool({ headers, baseUrl, pathname, amountAtomic, description, runner }) {
  const resourceUrl = `${baseUrl}${pathname}`;
  const paymentPayload = extractPaymentHeader(headers);
  if (!paymentPayload) {
    return toolResult(buildPaymentRequiredBody({ amountAtomic, resourceUrl, description }), true);
  }
  const settled = await verifyAndSettleX402({
    paymentPayload,
    amountAtomic,
    resourceUrl,
    description,
  });
  if (!settled.ok) {
    return toolResult({ error: "Payment verification failed", reason: settled.reason }, true);
  }
  const res = await runner();
  return toolResult({ ...res, x402_settlement: settled.settlement });
}

export async function handleMcpRequest(rpc, { baseUrl = "https://entity.psyverse.fun", headers = {} } = {}) {
  if (!rpc || typeof rpc !== "object") {
    return jsonRpcError(null, -32600, "Invalid JSON-RPC request");
  }
  const { id, method, params } = rpc;
  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }
  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2025-03-26",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVICE_ID, title: SERVICE_NAME, version: SERVICE_VERSION },
      },
    };
  }
  if (method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: TOOL_LIST } };
  }
  if (method === "tools/call") {
    const name = params?.name;
    const args = params?.arguments || {};
    try {
      if (name === "verify_brazil_cnpj") {
        if (args.sample) return { jsonrpc: "2.0", id, result: toolResult(getSampleCnpj()) };
        const cnpj = args.cnpj || DEFAULT_SAMPLE_CNPJ;
        const err = validateCnpj(cnpj);
        if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        return { jsonrpc: "2.0", id, result: toolResult(await verifyBrazilCnpj({ cnpj })) };
      }
      if (name === "verify_global_lei") {
        if (args.sample) return { jsonrpc: "2.0", id, result: toolResult(getSampleLei()) };
        const lei = args.lei || (!args.query ? DEFAULT_SAMPLE_LEI : "");
        if (lei) {
          const err = validateLei(lei);
          if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        }
        return { jsonrpc: "2.0", id, result: toolResult(await verifyGlobalLei({ lei, query: args.query })) };
      }
      if (name === "audit_vendor_kyb") {
        if (args.sample) return { jsonrpc: "2.0", id, result: toolResult(getSampleKyb()) };
        if (args.cnpj) {
          const err = validateCnpj(args.cnpj);
          if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        }
        if (args.lei) {
          const err = validateLei(args.lei);
          if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        }
        if (args.domain) {
          const err = validatePublicDomain(args.domain);
          if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        }
        const out = await auditVendorKyb({
          cnpj: args.cnpj || (!args.lei && !args.query ? "" : ""),
          lei: args.lei || (!args.cnpj && !args.query ? DEFAULT_SAMPLE_LEI : ""),
          query: args.query || "",
          domain: args.domain || (!args.cnpj && !args.lei && !args.query ? DEFAULT_SAMPLE_DOMAIN : ""),
        });
        return { jsonrpc: "2.0", id, result: toolResult(out) };
      }
      if (name === "verify_brazil_cnpj_paid") {
        const err = validateCnpj(args.cnpj);
        if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        const out = await runPaidMcpTool({
          headers,
          baseUrl,
          pathname: "/api/entity/cnpj",
          amountAtomic: PRICING.cnpjAtomic,
          description: "Brazil CNPJ Receita Federal & QSA shareholder verification ($0.002 Base USDC)",
          runner: () => verifyBrazilCnpj({ cnpj: normalizeCnpj(args.cnpj) }),
        });
        return { jsonrpc: "2.0", id, result: out };
      }
      if (name === "verify_global_lei_paid") {
        if (args.lei) {
          const err = validateLei(args.lei);
          if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        } else if (!args.query || String(args.query).trim().length < 2) {
          return { jsonrpc: "2.0", id, result: toolResult({ error: "Provide lei or query (>=2 chars)." }, true) };
        }
        const out = await runPaidMcpTool({
          headers,
          baseUrl,
          pathname: "/api/entity/lei",
          amountAtomic: PRICING.leiAtomic,
          description: "Global GLEIF ISO 17442 LEI corporate lookup ($0.003 Base USDC)",
          runner: () => verifyGlobalLei({ lei: normalizeLei(args.lei), query: args.query }),
        });
        return { jsonrpc: "2.0", id, result: out };
      }
      if (name === "audit_vendor_kyb_paid") {
        if (args.cnpj) {
          const err = validateCnpj(args.cnpj);
          if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        }
        if (args.lei) {
          const err = validateLei(args.lei);
          if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        }
        if (args.domain) {
          const err = validatePublicDomain(args.domain);
          if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        }
        if (!args.cnpj && !args.lei && !args.query && !args.domain) {
          return { jsonrpc: "2.0", id, result: toolResult({ error: "Provide cnpj, lei/query, and/or domain." }, true) };
        }
        const out = await runPaidMcpTool({
          headers,
          baseUrl,
          pathname: "/api/entity/kyb",
          amountAtomic: PRICING.kybAtomic,
          description: "Composite Vendor KYB + DNS/SPF/DMARC/TLS trust dossier ($0.004 Base USDC)",
          runner: () =>
            auditVendorKyb({
              cnpj: args.cnpj,
              lei: args.lei,
              query: args.query,
              domain: normalizeDomain(args.domain),
            }),
        });
        return { jsonrpc: "2.0", id, result: out };
      }
      if (name === "screen_global_sanctions") {
        if (args.sample) return { jsonrpc: "2.0", id, result: toolResult(getSampleSanctions()) };
        const q = args.query || (!args.address ? DEFAULT_SAMPLE_SANCTIONS_QUERY : "");
        const err = validateSanctionsInput({ query: q, address: args.address });
        if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        return { jsonrpc: "2.0", id, result: toolResult(screenSanctions({ query: q, address: args.address })) };
      }
      if (name === "screen_global_sanctions_paid") {
        const err = validateSanctionsInput({ query: args.query, address: args.address });
        if (err) return { jsonrpc: "2.0", id, result: toolResult({ error: err }, true) };
        const out = await runPaidMcpTool({
          headers,
          baseUrl,
          pathname: "/api/entity/sanctions",
          amountAtomic: PRICING.sanctionsAtomic,
          description: "Official OFAC SDN + UN Sanctions & Crypto Wallet Screening ($0.05 Base USDC)",
          runner: () => screenSanctions({ query: args.query, address: args.address }),
        });
        return { jsonrpc: "2.0", id, result: out };
      }
      return jsonRpcError(id, -32601, `Unknown tool: ${name}`);
    } catch (err) {
      return { jsonrpc: "2.0", id, result: toolResult({ error: err?.message || "Tool execution error" }, true) };
    }
  }
  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}
