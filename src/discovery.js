/**
 * Discovery descriptors for EntityPulse x402: /.well-known/x402.json, /openapi.json, /llms.txt
 */

import {
  BASE_USDC_ADDRESS,
  CANONICAL_URL,
  DEFAULT_SAMPLE_CNPJ,
  DEFAULT_SAMPLE_DOMAIN,
  DEFAULT_SAMPLE_LEI,
  DEFAULT_SAMPLE_SANCTIONS_QUERY,
  DEFAULT_SAMPLE_SANCTIONS_WALLET,
  GITHUB_REPO_URL,
  HUB_URL,
  PAYMENT_PORTAL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import { getSampleCnpj, getSampleKyb, getSampleLei } from "./entityEngine.js";
import { getSampleSanctions } from "./sanctionsEngine.js";

function buildAccept(amountAtomic, description, resourceUrl) {
  return [
    {
      scheme: "exact",
      network: "eip155:8453",
      amount: String(amountAtomic),
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      maxTimeoutSeconds: 120,
      extra: {
        name: "USD Coin",
        version: "2",
        resource: resourceUrl,
        description,
      },
    },
  ];
}

export function buildX402Catalog(baseUrl = CANONICAL_URL) {
  const endpoints = [
    {
      method: "GET",
      url: `${baseUrl}/api/entity/cnpj`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Live Brazil CNPJ Receita Federal status, QSA shareholders, CNAE activity & capital audit with dual-provider failover",
      accepts: buildAccept(
        PRICING.cnpjAtomic,
        "Brazil CNPJ verification & QSA shareholder audit ($0.002 Base USDC)",
        `${baseUrl}/api/entity/cnpj`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/entity/lei`,
      pricing: "$0.003 USDC (Base)",
      description:
        "Live Global GLEIF ISO 17442 LEI lookup by 20-char LEI or legal name with renewal status & risk score",
      accepts: buildAccept(
        PRICING.leiAtomic,
        "Global GLEIF LEI corporate registration verification ($0.003 Base USDC)",
        `${baseUrl}/api/entity/lei`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/entity/kyb`,
      pricing: "$0.004 USDC (Base)",
      description:
        "Composite vendor KYB audit combining Brazil CNPJ or GLEIF LEI with SSRF-guarded MX/SPF/DMARC/TLS trust scoring",
      accepts: buildAccept(
        PRICING.kybAtomic,
        "Composite Vendor KYB + DNS/TLS trust dossier ($0.004 Base USDC)",
        `${baseUrl}/api/entity/kyb`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/entity/sanctions`,
      pricing: "$0.05 USDC (Base)",
      description:
        "Official US Treasury OFAC SDN (19,635+) & UN Security Council (1,008+) entity, alias & crypto wallet sanctions screening",
      accepts: buildAccept(
        PRICING.sanctionsAtomic,
        "Official OFAC SDN + UN Sanctions & Crypto Wallet Screening ($0.05 Base USDC)",
        `${baseUrl}/api/entity/sanctions`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/sample/cnpj`,
      pricing: "FREE",
      description: "Calibrated Brazil CNPJ verification & QSA shareholder sample",
    },
    {
      method: "GET",
      url: `${baseUrl}/api/sample/lei`,
      pricing: "FREE",
      description: "Calibrated GLEIF LEI corporate registration sample",
    },
    {
      method: "GET",
      url: `${baseUrl}/api/sample/kyb`,
      pricing: "FREE",
      description: "Calibrated composite vendor KYB + DNS/TLS trust sample",
    },
    {
      method: "GET",
      url: `${baseUrl}/api/sample/sanctions`,
      pricing: "FREE",
      description: "Calibrated OFAC SDN + UN sanctions & crypto wallet screening sample",
    },
  ];

  return {
    version: "x402/2",
    x402Version: 2,
    service: `${SERVICE_NAME} — Brazil CNPJ Verification, Global GLEIF LEI, OFAC/UN Sanctions & Vendor KYB Auditor`,
    payTo: PAY_TO_ADDRESS,
    network: "eip155:8453",
    sampleUrl: `${baseUrl}/api/sample/cnpj`,
    resources: [
      `${baseUrl}/api/entity/cnpj`,
      `${baseUrl}/api/entity/lei`,
      `${baseUrl}/api/entity/kyb`,
      `${baseUrl}/api/entity/sanctions`,
    ],
    accepts: endpoints[0].accepts,
    provider: {
      name: SERVICE_NAME,
      description:
        "Zero-API-key Receita Federal Brazil CNPJ verification, ISO 17442 GLEIF LEI corporate lookup, Official OFAC SDN + UN Sanctions & Crypto Wallet screening, and SSRF-safe domain KYB audit via Base USDC (x402) or MCP.",
      ens: "gewenbo.eth",
      wallet: PAY_TO_ADDRESS,
      url: baseUrl,
      github: GITHUB_REPO_URL,
      paymentPortal: PAYMENT_PORTAL,
      bundleHub: HUB_URL,
    },
    mcp: {
      transport: "streamable-http",
      url: `${baseUrl}/mcp`,
      tools: [
        "verify_brazil_cnpj",
        "verify_global_lei",
        "audit_vendor_kyb",
        "screen_global_sanctions",
        "verify_brazil_cnpj_paid",
        "verify_global_lei_paid",
        "audit_vendor_kyb_paid",
        "screen_global_sanctions_paid",
      ],
    },
    endpoints,
  };
}

export function buildOpenApiSpec(baseUrl = CANONICAL_URL) {
  return {
    openapi: "3.1.0",
    info: {
      title: SERVICE_NAME,
      version: SERVICE_VERSION,
      description:
        "Zero-API-key Brazil CNPJ verification, Global GLEIF LEI corporate lookup, OFAC/UN sanctions screening, and composite vendor KYB + domain trust auditing via Base USDC (x402) and Streamable HTTP MCP.",
      "x-guidance":
        "Use FREE GET /api/preview?mode=cnpj|lei|kyb|sanctions first. Use PAID GET /api/entity/cnpj ($0.002), /api/entity/lei ($0.003), /api/entity/kyb ($0.004), or /api/entity/sanctions ($0.05) via Base USDC x402 for full auditable dossiers.",
      contact: {
        name: "gewenbo.eth",
        url: PAYMENT_PORTAL,
      },
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: {
          summary: "Service health & payment portal metadata",
          security: [],
          responses: { "200": { description: "Healthy" } },
        },
      },
      "/api/preview": {
        get: {
          summary: "Free live preview for CNPJ, GLEIF LEI, Sanctions, or composite KYB verification",
          security: [],
          parameters: [
            { name: "mode", in: "query", schema: { type: "string", enum: ["cnpj", "lei", "kyb", "sanctions"], default: "cnpj" } },
            { name: "cnpj", in: "query", schema: { type: "string", example: DEFAULT_SAMPLE_CNPJ } },
            { name: "lei", in: "query", schema: { type: "string", example: DEFAULT_SAMPLE_LEI } },
            { name: "query", in: "query", schema: { type: "string", example: "Apple Inc." } },
            { name: "address", in: "query", schema: { type: "string", example: DEFAULT_SAMPLE_SANCTIONS_WALLET } },
            { name: "domain", in: "query", schema: { type: "string", example: DEFAULT_SAMPLE_DOMAIN } },
          ],
          responses: { "200": { description: "Verification JSON" } },
        },
      },
      "/api/entity/cnpj": {
        get: {
          summary: "Brazil CNPJ Receita Federal & QSA shareholder verification ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.002", currency: "USD" },
          },
          "x-payment": { scheme: "exact", network: "eip155:8453", amount: PRICING.cnpjAtomic, asset: BASE_USDC_ADDRESS, payTo: PAY_TO_ADDRESS },
          parameters: [
            { name: "cnpj", in: "query", required: false, schema: { type: "string", example: DEFAULT_SAMPLE_CNPJ } },
            { name: "sample", in: "query", required: false, schema: { type: "string", enum: ["1"] } },
          ],
          responses: {
            "200": {
              description: "CNPJ verification & auditReceipt",
              content: { "application/json": { example: getSampleCnpj() } },
            },
            "402": { description: "x402 Payment Required ($0.002 Base USDC)" },
          },
        },
      },
      "/api/entity/lei": {
        get: {
          summary: "Global GLEIF ISO 17442 LEI corporate lookup ($0.003 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.003", currency: "USD" },
          },
          "x-payment": { scheme: "exact", network: "eip155:8453", amount: PRICING.leiAtomic, asset: BASE_USDC_ADDRESS, payTo: PAY_TO_ADDRESS },
          parameters: [
            { name: "lei", in: "query", required: false, schema: { type: "string", example: DEFAULT_SAMPLE_LEI } },
            { name: "query", in: "query", required: false, schema: { type: "string", example: "Apple Inc." } },
            { name: "sample", in: "query", required: false, schema: { type: "string", enum: ["1"] } },
          ],
          responses: {
            "200": {
              description: "GLEIF LEI verification & auditReceipt",
              content: { "application/json": { example: getSampleLei() } },
            },
            "402": { description: "x402 Payment Required ($0.003 Base USDC)" },
          },
        },
      },
      "/api/entity/kyb": {
        get: {
          summary: "Composite Vendor KYB + DNS/SPF/DMARC/TLS trust dossier ($0.004 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.004", currency: "USD" },
          },
          "x-payment": { scheme: "exact", network: "eip155:8453", amount: PRICING.kybAtomic, asset: BASE_USDC_ADDRESS, payTo: PAY_TO_ADDRESS },
          parameters: [
            { name: "cnpj", in: "query", required: false, schema: { type: "string" } },
            { name: "lei", in: "query", required: false, schema: { type: "string", example: DEFAULT_SAMPLE_LEI } },
            { name: "query", in: "query", required: false, schema: { type: "string" } },
            { name: "domain", in: "query", required: false, schema: { type: "string", example: DEFAULT_SAMPLE_DOMAIN } },
            { name: "sample", in: "query", required: false, schema: { type: "string", enum: ["1"] } },
          ],
          responses: {
            "200": {
              description: "Composite KYB dossier & auditReceipt",
              content: { "application/json": { example: getSampleKyb() } },
            },
            "402": { description: "x402 Payment Required ($0.004 Base USDC)" },
          },
        },
      },
      "/api/entity/sanctions": {
        get: {
          summary: "Official US Treasury OFAC SDN + UN Sanctions & Crypto Wallet Screening ($0.05 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.05", currency: "USD" },
          },
          "x-payment": { scheme: "exact", network: "eip155:8453", amount: PRICING.sanctionsAtomic, asset: BASE_USDC_ADDRESS, payTo: PAY_TO_ADDRESS },
          parameters: [
            { name: "query", in: "query", required: false, schema: { type: "string", example: DEFAULT_SAMPLE_SANCTIONS_QUERY } },
            { name: "address", in: "query", required: false, schema: { type: "string", example: DEFAULT_SAMPLE_SANCTIONS_WALLET } },
            { name: "sample", in: "query", required: false, schema: { type: "string", enum: ["1"] } },
          ],
          responses: {
            "200": {
              description: "OFAC/UN sanctions screening dossier & auditReceipt",
              content: { "application/json": { example: getSampleSanctions() } },
            },
            "402": { description: "x402 Payment Required ($0.05 Base USDC)" },
          },
        },
      },
      "/mcp": {
        post: {
          summary: "Streamable HTTP MCP endpoint (8 read-only KYB & sanctions verification tools)",
          security: [],
          responses: { "200": { description: "JSON-RPC 2.0 MCP response" } },
        },
      },
    },
  };
}

export function buildLlmsTxt(baseUrl = CANONICAL_URL) {
  return `# ${SERVICE_NAME}
> Zero-API-key Brazil CNPJ Receita Federal verification, Global GLEIF LEI lookup & Vendor KYB domain trust auditor.

## Live Endpoints
- Web Sandbox & Docs: ${baseUrl}/
- Streamable HTTP MCP: ${baseUrl}/mcp
- x402 Discovery Catalog: ${baseUrl}/.well-known/x402.json
- OpenAPI 3.1 Spec: ${baseUrl}/openapi.json
- Free CNPJ Preview: ${baseUrl}/api/preview?mode=cnpj&cnpj=${DEFAULT_SAMPLE_CNPJ}
- Free LEI Preview: ${baseUrl}/api/preview?mode=lei&lei=${DEFAULT_SAMPLE_LEI}
- Free Sanctions Preview: ${baseUrl}/api/preview?mode=sanctions&query=${encodeURIComponent(DEFAULT_SAMPLE_SANCTIONS_QUERY)}
- Paid Brazil CNPJ ($0.002 Base USDC): ${baseUrl}/api/entity/cnpj?cnpj=${DEFAULT_SAMPLE_CNPJ}
- Paid Global GLEIF LEI ($0.003 Base USDC): ${baseUrl}/api/entity/lei?lei=${DEFAULT_SAMPLE_LEI}
- Paid Composite Vendor KYB ($0.004 Base USDC): ${baseUrl}/api/entity/kyb?lei=${DEFAULT_SAMPLE_LEI}&domain=${DEFAULT_SAMPLE_DOMAIN}
- Paid OFAC SDN + UN Sanctions Screening ($0.05 Base USDC): ${baseUrl}/api/entity/sanctions?query=${encodeURIComponent(DEFAULT_SAMPLE_SANCTIONS_QUERY)}
- $19 Self-Hosted KYB Guard Kit ZIP (5-chain USDC/USDT): ${baseUrl}/#pro-kit
- $59 Sovereign AI All-45-Kit Bundle: ${HUB_URL}
- CLI / stdio MCP: npx -y github:gewenbo01-debug/entitypulse-x402 --stdio
`;
}
