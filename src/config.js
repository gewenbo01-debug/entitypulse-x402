/**
 * Core configuration for EntityPulse x402.
 */

export const SERVICE_ID = "entitypulse-x402";
export const SERVICE_NAME = "EntityPulse x402";
export const SERVICE_VERSION = "1.1.0";
export const CANONICAL_URL = "https://entity.psyverse.fun";
export const GITHUB_REPO_URL = "https://github.com/gewenbo01-debug/entitypulse-x402";
export const GLAMA_CONNECTOR_URL =
  "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/entitypulse-x402";
export const GLAMA_BADGE_URL =
  "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/entitypulse-x402/badges/score.svg";
export const HUB_URL = "https://sovereign-ai.psyverse.fun";

export const PAY_TO_ADDRESS = "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C";
export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const FACILITATOR_URL = process.env.X402_FACILITATOR_URL || "https://facilitator.payai.network";
export const PAYMENT_PORTAL = "https://psyverse.fun/payment";
export const PAYPAL_URL = "https://paypal.me/gewenbo888/19";

export const LICENSE_SIGNING_SECRET =
  process.env.ENTITYPULSE_LICENSE_SECRET || "entitypulse-x402-kyb-guard-kit-secret-2026";

export const PRICING = {
  cnpjAtomic: "2000", // $0.002 USDC on Base
  leiAtomic: "3000", // $0.003 USDC on Base
  kybAtomic: "4000", // $0.004 USDC on Base
  sanctionsAtomic: "50000", // $0.05 USDC on Base (75% cheaper than $0.20 OFAC competitors)
  kitUsd: 19,
  kitAtomic: 19_000_000,
};

export const BRASILAPI_CNPJ_URL = "https://brasilapi.com.br/api/cnpj/v1/";
export const CNPJWS_URL = "https://publica.cnpj.ws/cnpj/";
export const GLEIF_API_URL = "https://api.gleif.org/api/v1/lei-records";

export const DEFAULT_SAMPLE_CNPJ = "00000000000191"; // Banco do Brasil S.A.
export const DEFAULT_SAMPLE_LEI = "HWUPKR0MPOU8FGXBT394"; // Apple Inc.
export const DEFAULT_SAMPLE_DOMAIN = "psyverse.fun";
export const DEFAULT_SAMPLE_SANCTIONS_QUERY = "LAZARUS GROUP";
export const DEFAULT_SAMPLE_SANCTIONS_WALLET = "0x098B716B8Aaf21512996dC57EB0615e2383E2f96";

export const EVM_PAYMENT_CHAINS = {
  base: {
    name: "Base Mainnet",
    chainId: 8453,
    rpcUrl: "https://mainnet.base.org",
    rpcUrls: [
      "https://mainnet.base.org",
      "https://base-rpc.publicnode.com",
      "https://1rpc.io/base",
    ],
    tokens: {
      USDC: { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
    },
    explorer: "https://basescan.org/tx/",
  },
  arbitrum: {
    name: "Arbitrum One",
    chainId: 42161,
    rpcUrl: "https://arb1.arbitrum.io/rpc",
    rpcUrls: [
      "https://arb1.arbitrum.io/rpc",
      "https://arbitrum-one-rpc.publicnode.com",
      "https://1rpc.io/arb",
    ],
    tokens: {
      USDC: { address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      USDT: { address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
    },
    explorer: "https://arbiscan.io/tx/",
  },
  optimism: {
    name: "Optimism",
    chainId: 10,
    rpcUrl: "https://mainnet.optimism.io",
    rpcUrls: [
      "https://mainnet.optimism.io",
      "https://optimism-rpc.publicnode.com",
      "https://1rpc.io/op",
    ],
    tokens: {
      USDC: { address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      USDT: { address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
    },
    explorer: "https://optimistic.etherscan.io/tx/",
  },
  polygon: {
    name: "Polygon PoS",
    chainId: 137,
    rpcUrl: "https://polygon-bor-rpc.publicnode.com",
    rpcUrls: [
      "https://polygon-bor-rpc.publicnode.com",
      "https://1rpc.io/matic",
      "https://polygon-rpc.com",
    ],
    tokens: {
      USDC: { address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6 },
      USDT: { address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", decimals: 6 },
    },
    explorer: "https://polygonscan.com/tx/",
  },
  ethereum: {
    name: "Ethereum Mainnet",
    chainId: 1,
    rpcUrl: "https://ethereum-rpc.publicnode.com",
    rpcUrls: [
      "https://ethereum-rpc.publicnode.com",
      "https://1rpc.io/eth",
      "https://cloudflare-eth.com",
    ],
    tokens: {
      USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
      USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
    },
    explorer: "https://etherscan.io/tx/",
  },
};

export const ENTITY_GUIDES = [
  {
    slug: "brazil-cnpj-verification-api",
    title: "Brazil CNPJ Verification API Without $99/mo Subscriptions or Rate-Limit Outages",
    summary:
      "How AI agents and fintech onboarding flows verify Brazilian Receita Federal CNPJ status, QSA shareholders, and CNAE codes via dual-provider failover and $0.002 x402 calls.",
    faq: [
      {
        q: "How does EntityPulse avoid Receita Federal CNPJ API rate limits?",
        a: "EntityPulse caches immutable company lookups for 60s and automatically fails over from BrasilAPI to publica.cnpj.ws when upstream throttling occurs.",
      },
      {
        q: "Does EntityPulse validate the 14-digit CNPJ check digits before hitting upstream?",
        a: "Yes. Both mod-11 Receita Federal check digits are validated locally first so malformed CNPJs fail fast with HTTP 400 before settlement.",
      },
    ],
  },
  {
    slug: "gleif-lei-kyb-api",
    title: "GLEIF LEI Lookup API: Verify Global Legal Entities & Renewal Status in 1 Call",
    summary:
      "Automate ISO 17442 Legal Entity Identifier validation, ISO 7064 mod 97-10 checksum verification, and corporate status checks for global B2B counterparties.",
    faq: [
      {
        q: "Can I search GLEIF by company legal name instead of an exact 20-char LEI?",
        a: "Yes. Pass either lei=<20-char ISO 17442 code> or query=<legal name> to /api/entity/lei.",
      },
      {
        q: "What causes a lapsed LEI risk flag in KYB scoring?",
        a: "When GLEIF registration.status is LAPSED or RETIRED, EntityPulse deducts risk points and flags STALE_LEI_RENEWAL for compliance review.",
      },
    ],
  },
  {
    slug: "vendor-kyb-agent-onboarding",
    title: "Automated Vendor KYB Onboarding: Combining Registry Proofs with Domain Trust",
    summary:
      "Why registry status alone misses impersonation: verify CNPJ/LEI ownership alongside live MX, SPF, DMARC, and TLS certificate checks before paying invoices.",
    faq: [
      {
        q: "What does /api/entity/kyb check beyond registry records?",
        a: "It probes public DNS MX, SPF (v=spf1), DMARC (_dmarc TXT), and live TLS certificate validity with strict SSRF protection against private IP ranges.",
      },
      {
        q: "How much does a full KYB dossier cost via x402?",
        a: "A full composite KYB + domain trust dossier costs $0.004 USDC on Base mainnet with no monthly seat fees.",
      },
    ],
  },
  {
    slug: "cnpj-vs-lei-entity-checks",
    title: "Brazil CNPJ vs Global GLEIF LEI: Which Identifier Should Your AI Agent Verify?",
    summary:
      "Decision matrix for LATAM vendor payouts, cross-border SaaS invoicing, and regulated financial counterparties using deterministic checksum gates.",
    faq: [
      {
        q: "When is CNPJ required vs LEI?",
        a: "CNPJ is mandatory for all Brazilian legal entities and tax/PIX payouts; LEI (ISO 17442) covers regulated cross-border financial and enterprise counterparties worldwide.",
      },
      {
        q: "Are MCP tool schemas read-only and safe for autonomous agents?",
        a: "Yes. All 6 EntityPulse MCP tools carry readOnlyHint: true, destructiveHint: false, and additionalProperties: false.",
      },
    ],
  },
  {
    slug: "x402-zero-key-compliance-api",
    title: "Zero-API-Key KYB Compliance via x402 Base USDC & Streamable HTTP MCP",
    summary:
      "Replace brittle KYB vendor contracts and manual portal logins with pay-per-request HTTP 402 endpoints and SHA-256 audit receipts.",
    faq: [
      {
        q: "Can my team self-host the EntityPulse KYB validator and dual-provider failover logic?",
        a: "Yes. The $19 EntityPulse KYB Guard Kit ZIP includes production Node.js modules for CNPJ/LEI checksum validation, failover, domain trust probes, and MCP wiring.",
      },
      {
        q: "How do I unlock the $19 kit ZIP with crypto or PayPal?",
        a: "Send $19 USDC/USDT on Base, Arbitrum, Polygon, Optimism, or Ethereum to gewenbo.eth and verify the txHash in /api/verify-tx, or pay via PayPal.",
      },
    ],
  },
  {
    slug: "ofac-un-sanctions-screening-api",
    title: "Zero-Key OFAC SDN & UN Sanctions Screening API for AI Agents and Stablecoin Payouts",
    summary:
      "Screen counterparties, aliases, and EVM/BTC/TRX crypto wallet addresses against 20,643+ official US Treasury OFAC SDN and UN Security Council entries for $0.05/call.",
    faq: [
      {
        q: "Which official sanctions lists does /api/entity/sanctions screen?",
        a: "It screens the bundled official US Treasury OFAC SDN + ALT alias list (19,635 entries, 521 digital currency addresses) and UN Security Council Consolidated List (1,008 entries).",
      },
      {
        q: "Can AI payout agents screen 0x crypto wallets in O(1) time before sending USDC?",
        a: "Yes. Pass address=0x... or query=<wallet/entity> to /api/entity/sanctions or screen_global_sanctions MCP tool for instant wallet and fuzzy name screening with SHA-256 receipts.",
      },
    ],
  },
];
