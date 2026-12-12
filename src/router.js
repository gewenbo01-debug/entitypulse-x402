/**
 * Shared HTTP router for Vercel Serverless (api/index.js) and local Node server (server.js).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CANONICAL_URL,
  DEFAULT_SAMPLE_CNPJ,
  DEFAULT_SAMPLE_DOMAIN,
  DEFAULT_SAMPLE_LEI,
  DEFAULT_SAMPLE_SANCTIONS_QUERY,
  DEFAULT_SAMPLE_SANCTIONS_WALLET,
  ENTITY_GUIDES,
  PAY_TO_ADDRESS,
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
import { buildLlmsTxt, buildOpenApiSpec, buildX402Catalog } from "./discovery.js";
import { MCP_TOOLS, handleMcpRequest } from "./mcp.js";
import { renderBadgeSvg, renderGuidePage, renderHomePage, renderReportPage } from "./pages.js";
import {
  buildSampleZipBuffer,
  buildZipBuffer,
  getKitManifest,
  verifyKitToken,
  verifyOnChainStablecoinOrder,
} from "./txVerifier.js";
import {
  buildCompactPaymentHeader,
  buildPaymentRequiredBody,
  encodeBase64Json,
  extractPaymentHeader,
  verifyAndSettleX402,
} from "./x402.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, PAYMENT-SIGNATURE, X-PAYMENT, Authorization",
    "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    ...extra,
  };
}

function sendRaw(req, res, statusCode, body, headers = {}) {
  res.writeHead(statusCode, corsHeaders(headers));
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(body);
}

function sendJson(req, res, statusCode, data, extraHeaders = {}) {
  sendRaw(req, res, statusCode, JSON.stringify(data, null, 2), {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
}

function sendHtml(req, res, statusCode, html) {
  sendRaw(req, res, statusCode, html, {
    "Content-Type": "text/html; charset=utf-8",
  });
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function getBaseUrl(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  if (host.includes("entity.psyverse.fun")) return CANONICAL_URL;
  if (!host) return CANONICAL_URL;
  const proto =
    req.headers["x-forwarded-proto"] ||
    (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function handlePaidX402Route({
  req,
  res,
  baseUrl,
  amountAtomic,
  description,
  bazaarMeta,
  validateInput,
  runner,
}) {
  const resourceUrl = `${baseUrl}${new URL(req.url, baseUrl).pathname}`;
  const paymentPayload = extractPaymentHeader(req.headers);

  if (!paymentPayload) {
    const body = buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta });
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED":
        encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const inputError = validateInput ? validateInput() : null;
  if (inputError) {
    return sendJson(req, res, 400, { error: inputError });
  }

  let settled;
  try {
    settled = await verifyAndSettleX402({
      paymentPayload,
      amountAtomic,
      resourceUrl,
      description,
    });
  } catch (err) {
    return sendJson(req, res, 400, { error: err?.message || "Invalid request parameters" });
  }

  if (!settled.ok) {
    const body = {
      ...buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta }),
      verificationFailedReason: settled.reason,
    };
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED":
        encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const result = await runner();
  const receiptHeader = encodeBase64Json({
    success: true,
    payer: settled.payer,
    settlement: settled.settlement,
  });
  return sendJson(
    req,
    res,
    200,
    { ...result, x402_settlement: settled.settlement },
    { "PAYMENT-RESPONSE": receiptHeader, "X-PAYMENT-RESPONSE": receiptHeader }
  );
}

export async function routeRequest(req, res) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }

  const baseUrl = getBaseUrl(req);
  const parsedUrl = new URL(req.url, baseUrl);
  const pathname = parsedUrl.pathname;

  try {
    if (pathname === "/" && (req.method === "GET" || req.method === "HEAD")) {
      return sendHtml(req, res, 200, renderHomePage(baseUrl));
    }

    if (pathname.startsWith("/guides/") && (req.method === "GET" || req.method === "HEAD")) {
      const slug = pathname.replace("/guides/", "").replace(/\/$/, "");
      const guide = ENTITY_GUIDES.find((g) => g.slug === slug);
      if (!guide) return sendJson(req, res, 404, { error: "Guide not found" });
      return sendHtml(req, res, 200, renderGuidePage(guide, baseUrl));
    }

    if (pathname === "/report" && (req.method === "GET" || req.method === "HEAD")) {
      const mode = parsedUrl.searchParams.get("mode") || "cnpj";
      const sample =
        mode === "lei"
          ? getSampleLei()
          : mode === "kyb"
            ? getSampleKyb()
            : mode === "sanctions"
              ? getSampleSanctions()
              : getSampleCnpj();
      return sendHtml(req, res, 200, renderReportPage(sample, baseUrl));
    }

    if (pathname === "/badge.svg" && (req.method === "GET" || req.method === "HEAD")) {
      const sample = getSampleCnpj();
      const metric = `${sample.registrationStatus} · KYB ${sample.kybScore}/100`;
      return sendRaw(req, res, 200, renderBadgeSvg({ label: "EntityPulse KYB", metric }), {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      });
    }

    if (pathname === "/icon.svg" && (req.method === "GET" || req.method === "HEAD")) {
      const buf = fs.readFileSync(path.join(PUBLIC_DIR, "icon.svg"));
      return sendRaw(req, res, 200, buf, { "Content-Type": "image/svg+xml; charset=utf-8" });
    }

    if (pathname === "/og.png" && (req.method === "GET" || req.method === "HEAD")) {
      const ogPath = path.join(PUBLIC_DIR, "og.png");
      if (fs.existsSync(ogPath)) {
        return sendRaw(req, res, 200, fs.readFileSync(ogPath), { "Content-Type": "image/png" });
      }
      return sendJson(req, res, 404, { error: "og.png not generated yet" });
    }

    if (pathname === "/robots.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(req, res, 200, `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`, {
        "Content-Type": "text/plain; charset=utf-8",
      });
    }

    if (pathname === "/sitemap.xml" && (req.method === "GET" || req.method === "HEAD")) {
      const urls = [
        `${baseUrl}/`,
        `${baseUrl}/report`,
        ...ENTITY_GUIDES.map((g) => `${baseUrl}/guides/${g.slug}`),
      ];
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map((u) => `  <url><loc>${u}</loc></url>`)
        .join("\n")}\n</urlset>\n`;
      return sendRaw(req, res, 200, xml, { "Content-Type": "application/xml; charset=utf-8" });
    }

    if (pathname === "/llms.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(req, res, 200, buildLlmsTxt(baseUrl), { "Content-Type": "text/plain; charset=utf-8" });
    }

    if (pathname === "/openapi.json" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, buildOpenApiSpec(baseUrl));
    }

    if (
      (pathname === "/.well-known/x402" ||
        pathname === "/.well-known/x402.json" ||
        pathname === "/api/x402/catalog") &&
      (req.method === "GET" || req.method === "HEAD")
    ) {
      return sendJson(req, res, 200, buildX402Catalog(baseUrl));
    }

    if (pathname === "/.well-known/mcp.json" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, {
        $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
        name: "io.github.gewenbo01-debug/entitypulse-x402",
        title: SERVICE_NAME,
        version: SERVICE_VERSION,
        description: "Zero-key Brazil CNPJ, Global GLEIF LEI & Vendor KYB domain trust auditor.",
        url: baseUrl,
        remotes: [{ type: "streamable-http", url: `${baseUrl}/mcp` }],
      });
    }

    if (pathname === "/api/health" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, {
        status: "ok",
        service: SERVICE_ID,
        version: SERVICE_VERSION,
        payTo: PAY_TO_ADDRESS,
        ens: "gewenbo.eth",
        network: "eip155:8453",
        timestamp: new Date().toISOString(),
      });
    }

    if (pathname === "/api/sample/cnpj" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleCnpj());
    }

    if (pathname === "/api/sample/lei" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleLei());
    }

    if (pathname === "/api/sample/kyb" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleKyb());
    }

    if (pathname === "/api/sample/sanctions" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleSanctions());
    }

    if (pathname === "/api/kit-manifest" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getKitManifest());
    }

    if (pathname === "/api/sample-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const zip = buildSampleZipBuffer();
      return sendRaw(req, res, 200, zip, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="entitypulse-sample-kit.zip"',
        "Content-Length": String(zip.length),
      });
    }

    if (pathname === "/api/preview" && (req.method === "GET" || req.method === "POST")) {
      const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
      const mode = parsedUrl.searchParams.get("mode") || body.mode || "cnpj";
      if (mode === "lei") {
        const lei = parsedUrl.searchParams.get("lei") || body.lei || "";
        const query = parsedUrl.searchParams.get("query") || body.query || (!lei ? "Apple Inc." : "");
        if (lei) {
          const err = validateLei(lei);
          if (err) return sendJson(req, res, 400, { error: err });
        }
        return sendJson(req, res, 200, await verifyGlobalLei({ lei, query }));
      }
      if (mode === "kyb") {
        const cnpj = parsedUrl.searchParams.get("cnpj") || body.cnpj || "";
        const lei = parsedUrl.searchParams.get("lei") || body.lei || "";
        const query = parsedUrl.searchParams.get("query") || body.query || "";
        const domain = parsedUrl.searchParams.get("domain") || body.domain || "";
        if (cnpj) {
          const err = validateCnpj(cnpj);
          if (err) return sendJson(req, res, 400, { error: err });
        }
        if (lei) {
          const err = validateLei(lei);
          if (err) return sendJson(req, res, 400, { error: err });
        }
        if (domain) {
          const err = validatePublicDomain(domain);
          if (err) return sendJson(req, res, 400, { error: err });
        }
        const useCnpj = cnpj || (!lei && !query && !domain ? DEFAULT_SAMPLE_CNPJ : "");
        const useDom = domain || (!cnpj && !lei && !query ? DEFAULT_SAMPLE_DOMAIN : "");
        return sendJson(req, res, 200, await auditVendorKyb({ cnpj: useCnpj, lei, query, domain: useDom }));
      }
      if (mode === "sanctions") {
        const q = parsedUrl.searchParams.get("query") || body.query || "";
        const address = parsedUrl.searchParams.get("address") || body.address || "";
        const useQ = q || (!address ? DEFAULT_SAMPLE_SANCTIONS_QUERY : "");
        const err = validateSanctionsInput({ query: useQ, address });
        if (err) return sendJson(req, res, 400, { error: err });
        return sendJson(req, res, 200, screenSanctions({ query: useQ, address }));
      }
      const cnpj = parsedUrl.searchParams.get("cnpj") || body.cnpj || DEFAULT_SAMPLE_CNPJ;
      const err = validateCnpj(cnpj);
      if (err) return sendJson(req, res, 400, { error: err });
      return sendJson(req, res, 200, await verifyBrazilCnpj({ cnpj }));
    }

    if (pathname === "/api/verify-tx" && req.method === "POST") {
      const body = await readJsonBody(req);
      const result = await verifyOnChainStablecoinOrder({
        chain: body.chain || "base",
        txHash: body.txHash || "",
      });
      return sendJson(req, res, result.status, result);
    }

    if (pathname === "/api/download-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const token = parsedUrl.searchParams.get("token") || "";
      const check = verifyKitToken(token);
      if (!check.valid) return sendJson(req, res, 401, { error: check.reason });
      const zip = buildZipBuffer();
      return sendRaw(req, res, 200, zip, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="entitypulse-kyb-kit-v1.0.zip"',
        "Content-Length": String(zip.length),
      });
    }

    if (pathname === "/api/entity/cnpj" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
      const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
      const cnpj = parsedUrl.searchParams.get("cnpj") || body.cnpj || "";
      const sample = parsedUrl.searchParams.get("sample") === "1" || body.sample === true;
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.cnpjAtomic,
        description: "Brazil CNPJ Receita Federal status, QSA shareholders & CNAE audit ($0.002 Base USDC)",
        bazaarMeta: {
          method: "GET",
          queryParams: { cnpj: DEFAULT_SAMPLE_CNPJ },
          outputExample: getSampleCnpj(),
        },
        validateInput: () => (sample ? null : validateCnpj(cnpj)),
        runner: () => (sample ? getSampleCnpj() : verifyBrazilCnpj({ cnpj: normalizeCnpj(cnpj) })),
      });
    }

    if (pathname === "/api/entity/lei" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
      const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
      const lei = parsedUrl.searchParams.get("lei") || body.lei || "";
      const query = parsedUrl.searchParams.get("query") || body.query || "";
      const sample = parsedUrl.searchParams.get("sample") === "1" || body.sample === true;
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.leiAtomic,
        description: "Global GLEIF ISO 17442 LEI verification & corporate registration status ($0.003 Base USDC)",
        bazaarMeta: {
          method: "GET",
          queryParams: { lei: DEFAULT_SAMPLE_LEI },
          outputExample: getSampleLei(),
        },
        validateInput: () => {
          if (sample) return null;
          if (lei) return validateLei(lei);
          if (String(query || "").trim().length >= 2) return null;
          return "Provide a 20-char lei or a company legal name query (>=2 chars).";
        },
        runner: () => (sample ? getSampleLei() : verifyGlobalLei({ lei: normalizeLei(lei), query })),
      });
    }

    if (pathname === "/api/entity/kyb" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
      const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
      const cnpj = parsedUrl.searchParams.get("cnpj") || body.cnpj || "";
      const lei = parsedUrl.searchParams.get("lei") || body.lei || "";
      const query = parsedUrl.searchParams.get("query") || body.query || "";
      const domain = parsedUrl.searchParams.get("domain") || body.domain || "";
      const sample = parsedUrl.searchParams.get("sample") === "1" || body.sample === true;
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.kybAtomic,
        description: "Composite Vendor KYB (CNPJ/LEI + SSRF-safe DNS/SPF/DMARC/TLS trust dossier) ($0.004 Base USDC)",
        bazaarMeta: {
          method: "GET",
          queryParams: { lei: DEFAULT_SAMPLE_LEI, domain: DEFAULT_SAMPLE_DOMAIN },
          outputExample: getSampleKyb(),
        },
        validateInput: () => {
          if (sample) return null;
          if (cnpj) {
            const e = validateCnpj(cnpj);
            if (e) return e;
          }
          if (lei) {
            const e = validateLei(lei);
            if (e) return e;
          }
          if (domain) {
            const e = validatePublicDomain(domain);
            if (e) return e;
          }
          if (!cnpj && !lei && !query && !domain) {
            return "Provide cnpj, lei/query, and/or domain for composite KYB audit.";
          }
          return null;
        },
        runner: () =>
          sample
            ? getSampleKyb()
            : auditVendorKyb({
                cnpj: normalizeCnpj(cnpj),
                lei: normalizeLei(lei),
                query,
                domain: normalizeDomain(domain),
              }),
      });
    }

    if (pathname === "/api/entity/sanctions" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
      const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
      const queryVal = parsedUrl.searchParams.get("query") || body.query || "";
      const addressVal = parsedUrl.searchParams.get("address") || body.address || "";
      const sample = parsedUrl.searchParams.get("sample") === "1" || body.sample === true;
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.sanctionsAtomic,
        description: "Official OFAC SDN + UN Sanctions & Crypto Wallet Screening ($0.05 Base USDC)",
        bazaarMeta: {
          method: "GET",
          queryParams: { query: DEFAULT_SAMPLE_SANCTIONS_QUERY, address: DEFAULT_SAMPLE_SANCTIONS_WALLET },
          outputExample: getSampleSanctions(),
        },
        validateInput: () => (sample ? null : validateSanctionsInput({ query: queryVal, address: addressVal })),
        runner: () => (sample ? getSampleSanctions() : screenSanctions({ query: queryVal, address: addressVal })),
      });
    }

    if (pathname === "/mcp") {
      if (req.method === "GET" || req.method === "HEAD") {
        return sendJson(req, res, 200, {
          name: SERVICE_ID,
          version: SERVICE_VERSION,
          transport: "streamable-http",
          tools: MCP_TOOLS.map((t) => ({ name: t.name, title: t.annotations?.title, annotations: t.annotations })),
        });
      }
      if (req.method === "POST") {
        const rpc = await readJsonBody(req).catch(() => null);
        const out = await handleMcpRequest(rpc, { baseUrl, headers: req.headers });
        if (out === null) {
          res.writeHead(204, corsHeaders());
          res.end();
          return;
        }
        return sendJson(req, res, 200, out);
      }
    }

    return sendJson(req, res, 404, { error: "Not found", path: pathname });
  } catch (err) {
    return sendJson(req, res, 500, { error: err?.message || "Internal Server Error" });
  }
}
