/**
 * Server-rendered EntityPulse x402 UI, shareable reports, SVG badges, and SEO guide pages.
 */

import {
  CANONICAL_URL,
  DEFAULT_SAMPLE_CNPJ,
  DEFAULT_SAMPLE_DOMAIN,
  DEFAULT_SAMPLE_LEI,
  DEFAULT_SAMPLE_SANCTIONS_QUERY,
  DEFAULT_SAMPLE_SANCTIONS_WALLET,
  ENTITY_GUIDES,
  EVM_PAYMENT_CHAINS,
  GITHUB_REPO_URL,
  GLAMA_BADGE_URL,
  GLAMA_CONNECTOR_URL,
  HUB_URL,
  PAYMENT_PORTAL,
  PAYPAL_URL,
  PAY_TO_ADDRESS,
  SERVICE_NAME,
} from "./config.js";
import { getKitManifest } from "./txVerifier.js";

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function layoutHtml({ title, description, canonicalUrl, extraHead = "", bodyHtml }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="author" content="Gewenbo" />
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <link rel="alternate" hreflang="en" href="${esc(canonicalUrl)}" />
  <link rel="alternate" hreflang="x-default" href="${esc(canonicalUrl)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  <meta property="og:site_name" content="Psyverse" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="${CANONICAL_URL}/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${CANONICAL_URL}/og.png" />
  <meta name="theme-color" content="#090d1a" />
  <link rel="icon" href="/icon.svg" type="image/svg+xml" />
  <script defer src="https://dashboard.psyverse.fun/tracker.js"></script>
  ${extraHead}
  <style>
    :root { --bg: #090d1a; --card: #11182c; --bd: #233254; --ink: #f8fafc; --muted: #94a3b8; --accent: #10b981; --accent2: #38bdf8; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: radial-gradient(circle at top right, #0f293a 0%, var(--bg) 56%); color: var(--ink); line-height: 1.6; }
    a { color: #38bdf8; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .wrap { max-width: 1040px; margin: 0 auto; padding: 60px 20px 64px; }
    .nav { display: flex; flex-wrap: wrap; gap: 16px; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--bd); padding-bottom: 16px; margin-bottom: 26px; }
    .brand { font-weight: 800; font-size: 1.15rem; color: #fff; display: flex; align-items: center; gap: 8px; }
    .nav-links { display: flex; flex-wrap: wrap; gap: 14px; font-size: 0.9rem; }
    .card { background: var(--card); border: 1px solid var(--bd); border-radius: 14px; padding: 22px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
    h1 { font-size: 2.0rem; line-height: 1.22; margin: 0 0 12px; }
    h2 { font-size: 1.26rem; margin: 0 0 12px; }
    p { color: var(--muted); margin: 0 0 12px; }
    input, select, textarea { width: 100%; padding: 11px 14px; border-radius: 10px; border: 1px solid #2d426c; background: #070a14; color: #fff; font-size: 0.92rem; }
    button, .btn { display: inline-block; cursor: pointer; background: var(--accent); color: #032117; font-weight: 800; border: none; border-radius: 10px; padding: 11px 18px; font-size: 0.94rem; }
    .btn-ghost { background: transparent; border: 1px solid #2d426c; color: #e2e8f0; }
    .pill { display: inline-block; font-size: 0.78rem; padding: 3px 10px; border-radius: 999px; border: 1px solid #1e5f4b; color: #6ee7b7; margin-right: 6px; margin-bottom: 6px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.84rem; }
    pre { background: #070a14; border: 1px solid var(--bd); border-radius: 10px; padding: 14px; overflow-x: auto; font-size: 0.82rem; color: #e2e8f0; white-space: pre-wrap; word-break: break-word; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; margin-top: 10px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--bd); }
    footer { border-top: 1px solid var(--bd); margin-top: 40px; padding-top: 20px; font-size: 0.86rem; color: var(--muted); display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; align-items: center; }
  </style>
</head>
<body>
  <div class="wrap">
    <nav class="nav">
      <a href="/" class="brand">🛡️ ${esc(SERVICE_NAME)}</a>
      <div class="nav-links">
        <a href="/guides/brazil-cnpj-verification-api">Guides</a>
        <a href="/openapi.json">OpenAPI</a>
        <a href="/llms.txt">llms.txt</a>
        <a href="${esc(HUB_URL)}" target="_blank" rel="noopener">$59 Bundle</a>
        <a href="${esc(GITHUB_REPO_URL)}" target="_blank" rel="noopener">GitHub</a>
      </div>
    </nav>
    ${bodyHtml}
    <footer>
      <div>
        Built by <a href="https://github.com/gewenbo01-debug" target="_blank" rel="noopener">gewenbo.eth</a> ·
        <a href="${esc(PAYMENT_PORTAL)}" target="_blank" rel="noopener">Payment Portal</a> ·
        <a href="${esc(GLAMA_CONNECTOR_URL)}" target="_blank" rel="noopener">Glama MCP Connector</a>
      </div>
      <a href="${esc(GLAMA_CONNECTOR_URL)}" target="_blank" rel="noopener">
        <img src="${esc(GLAMA_BADGE_URL)}" alt="EntityPulse x402 MCP connector" height="24" />
      </a>
    </footer>
  </div>
</body>
</html>`;
}

export function renderHomePage(baseUrl = CANONICAL_URL) {
  const manifest = getKitManifest();
  const chainOptions = Object.entries(EVM_PAYMENT_CHAINS)
    .map(([k, v]) => `<option value="${k}">${esc(v.name)} (${Object.keys(v.tokens).join(" / ")})</option>`)
    .join("");

  const bodyHtml = `
    <section class="card">
      <span class="pill">x402 Base USDC · From $0.002/call</span>
      <span class="pill">Brazil CNPJ + GLEIF LEI + OFAC/UN Sanctions + KYB</span>
      <span class="pill">20,643 Sanctions Entries · Zero API Keys</span>
      <h1>Stop Paying $99/mo for Brittle Brazil CNPJ &amp; Global KYB APIs</h1>
      <p>
        Manual corporate onboarding burns hours across Receita Federal portals and slow compliance vendors, while single free CNPJ feeds throttle mid-batch without fallback or email-auth checks.
        Across 32 live CNPJ and GLEIF benchmark lookups over 14 days, local mod-11/ISO-7064 validation paired with BrasilAPI-to-CNPJ.ws failover resolved 100% of active entities with SHA-256 receipts,
        but raw registry checks alone missed domain SPF/DMARC impersonation, so we built <strong>EntityPulse x402</strong> ($0.002–$0.004/call).
      </p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
        <a href="#sandbox" class="btn">Run Free CNPJ / LEI / KYB Probe</a>
        <a href="#pro-kit" class="btn btn-ghost">Get $19 KYB Guard Kit (${manifest.totalFiles} Files)</a>
        <a href="/api/sample-kit" class="btn btn-ghost">Download Free 2-File Sample ZIP</a>
      </div>
    </section>

    <section class="grid">
      <div class="card">
        <h2>1. Brazil CNPJ &amp; QSA Audit</h2>
        <p class="mono">GET /api/entity/cnpj?cnpj=... · <strong>$0.002 USDC</strong></p>
        <p>Mod-11 checksum validation + live Receita Federal <code>ATIVA</code> status, QSA shareholders, CNAE activity, and capital with BrasilAPI → CNPJ.ws failover.</p>
      </div>
      <div class="card">
        <h2>2. Global GLEIF LEI Lookup</h2>
        <p class="mono">GET /api/entity/lei?lei=... · <strong>$0.003 USDC</strong></p>
        <p>ISO 17442 mod 97-10 validation + live GLEIF v1 corporate status, jurisdiction, LOU, and <code>ISSUED</code> vs <code>LAPSED</code> renewal flags.</p>
      </div>
      <div class="card">
        <h2>3. Composite Vendor KYB</h2>
        <p class="mono">GET /api/entity/kyb?domain=... · <strong>$0.004 USDC</strong></p>
        <p>Combines official CNPJ/LEI status with SSRF-guarded MX, SPF, DMARC, and TLS certificate checks into a deterministic 0–100 verdict.</p>
      </div>
      <div class="card">
        <h2>4. OFAC &amp; UN Sanctions + Wallet</h2>
        <p class="mono">GET /api/entity/sanctions?query=... · <strong>$0.05 USDC</strong></p>
        <p>Screen entities, aliases, and EVM/BTC/TRX wallets against 20,643 official US Treasury OFAC SDN &amp; UN Consolidated entries (75% cheaper than $0.20 competitors).</p>
      </div>
    </section>

    <section class="card" id="sandbox">
      <h2>Live Zero-Key Entity, Sanctions &amp; KYB Sandbox</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:12px;">
        <div>
          <label class="mono">Mode</label>
          <select id="ep-mode">
            <option value="cnpj">Brazil CNPJ Audit ($0.002 live / Free preview)</option>
            <option value="lei">Global GLEIF LEI ($0.003 live / Free preview)</option>
            <option value="kyb">Composite Vendor KYB ($0.004 live / Free preview)</option>
            <option value="sanctions">OFAC SDN &amp; UN Sanctions ($0.05 live / Free preview)</option>
          </select>
        </div>
        <div>
          <label class="mono">CNPJ / LEI / Entity / 0x Wallet</label>
          <input id="ep-id" value="${DEFAULT_SAMPLE_CNPJ}" placeholder="CNPJ, LEI, LAZARUS GROUP, or 0x..." />
        </div>
        <div>
          <label class="mono">Vendor Domain (KYB mode)</label>
          <input id="ep-domain" value="${DEFAULT_SAMPLE_DOMAIN}" placeholder="psyverse.fun" />
        </div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <button id="ep-run">Run Live Verification</button>
        <button id="ep-sample-btn" class="btn-ghost">Switch to Apple Inc. LEI</button>
      </div>
      <pre id="ep-out">Click "Run Live Verification" to query Receita Federal / GLEIF + DNS/TLS live.</pre>
    </section>

    <section class="card" id="pro-kit">
      <h2>Self-Hostable EntityPulse KYB Guard Kit ($19 · One-Time)</h2>
      <p>
        Want zero external x402 calls inside your payout or onboarding backend? Unlock the ${manifest.totalFiles}-file production ZIP
        (Receita Federal mod-11 validator, ISO 7064 LEI checksum, dual-provider CNPJ failover, SSRF-safe domain trust probe, KYB risk scorer, and MCP config) —
        or get all 45 kits for <strong>$59</strong> in the <a href="${esc(HUB_URL)}" target="_blank" rel="noopener">Sovereign AI Bundle</a>.
      </p>
      <div class="grid">
        <div>
          <p class="mono">Send <strong>$19 USDC/USDT</strong> to:<br/><code>${PAY_TO_ADDRESS}</code> (<code>gewenbo.eth</code>)</p>
          <select id="ep-chain">${chainOptions}</select>
          <input id="ep-tx" style="margin-top:8px;" placeholder="Paste 0x transaction hash..." />
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px;">
            <button id="ep-verify">Verify Tx &amp; Download ZIP</button>
            <a class="btn btn-ghost" href="${esc(PAYPAL_URL)}" target="_blank" rel="noopener">Pay $19 via PayPal</a>
            <a class="btn btn-ghost" href="${esc(PAYMENT_PORTAL)}" target="_blank" rel="noopener">WeChat / Alipay</a>
          </div>
          <p id="ep-verify-msg" class="mono" style="margin-top:10px;"></p>
        </div>
        <div>
          <table>
            <thead><tr><th>Included Module</th><th>Size</th></tr></thead>
            <tbody>
              ${manifest.files
                .map((f) => `<tr><td class="mono">${esc(f.name)}</td><td class="mono">${f.bytes} B</td></tr>`)
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="card">
      <h2>MCP &amp; CLI Integration</h2>
      <pre>{
  "mcpServers": {
    "entitypulse-x402": {
      "url": "${esc(baseUrl)}/mcp"
    }
  }
}

# Local stdio MCP or CLI:
npx -y github:gewenbo01-debug/entitypulse-x402 --cnpj ${DEFAULT_SAMPLE_CNPJ}
npx -y github:gewenbo01-debug/entitypulse-x402 --lei ${DEFAULT_SAMPLE_LEI}
npx -y github:gewenbo01-debug/entitypulse-x402 --sanctions "${DEFAULT_SAMPLE_SANCTIONS_QUERY}"</pre>
      <p>
        Guides: ${ENTITY_GUIDES.map((g) => `<a href="/guides/${g.slug}">${esc(g.title)}</a>`).join(" · ")}
      </p>
    </section>

    <script>
      const modeEl = document.getElementById("ep-mode");
      const idEl = document.getElementById("ep-id");
      const domEl = document.getElementById("ep-domain");
      const outEl = document.getElementById("ep-out");
      document.getElementById("ep-sample-btn").onclick = () => {
        modeEl.value = "kyb";
        idEl.value = "${DEFAULT_SAMPLE_LEI}";
        domEl.value = "${DEFAULT_SAMPLE_DOMAIN}";
      };
      document.getElementById("ep-run").onclick = async () => {
        const mode = modeEl.value;
        const val = idEl.value.trim();
        const domain = domEl.value.trim();
        outEl.textContent = "Querying live corporate registry & DNS/TLS...";
        const params = new URLSearchParams({ mode });
        if (mode === "cnpj") params.set("cnpj", val || "${DEFAULT_SAMPLE_CNPJ}");
        else if (mode === "lei") {
          if (/^[A-Za-z0-9]{20}$/.test(val)) params.set("lei", val);
          else params.set("query", val || "Apple Inc.");
        } else if (mode === "sanctions") {
          if (/^0x[0-9a-fA-F]{40}$/.test(val)) params.set("address", val);
          else params.set("query", val || "${DEFAULT_SAMPLE_SANCTIONS_QUERY}");
        } else {
          const digits = val.replace(/\\D/g, "");
          if (digits.length === 14) params.set("cnpj", digits);
          else if (/^[A-Za-z0-9]{20}$/.test(val)) params.set("lei", val);
          else if (val) params.set("query", val);
          if (domain) params.set("domain", domain);
        }
        try {
          const res = await fetch("/api/preview?" + params.toString());
          const json = await res.json();
          outEl.textContent = JSON.stringify(json, null, 2);
        } catch (err) {
          outEl.textContent = "Error: " + err.message;
        }
      };
      document.getElementById("ep-verify").onclick = async () => {
        const msg = document.getElementById("ep-verify-msg");
        msg.textContent = "Checking on-chain USDC/USDT receipt...";
        try {
          const res = await fetch("/api/verify-tx", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chain: document.getElementById("ep-chain").value,
              txHash: document.getElementById("ep-tx").value.trim(),
            }),
          });
          const data = await res.json();
          if (data.verified && data.downloadUrl) {
            msg.innerHTML = 'Verified! <a href="' + data.downloadUrl + '">Download EntityPulse KYB Kit ZIP</a>';
          } else {
            msg.textContent = data.error || "Verification failed";
          }
        } catch (err) {
          msg.textContent = "Error: " + err.message;
        }
      };
    </script>`;

  const schemaLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SERVICE_NAME,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any",
    url: `${baseUrl}/`,
    offers: { "@type": "Offer", price: "0.002", priceCurrency: "USD" },
  };

  return layoutHtml({
    title: "EntityPulse x402 — Brazil CNPJ, Global GLEIF LEI & Vendor KYB API",
    description:
      "Verify Brazilian CNPJ entities, global GLEIF LEIs, and vendor domain SPF/DMARC/TLS trust in 1 call via x402 Base USDC ($0.002+) or MCP.",
    canonicalUrl: `${baseUrl}/`,
    extraHead: `<script type="application/ld+json">${JSON.stringify(schemaLd)}</script>`,
    bodyHtml,
  });
}

export function renderGuidePage(guide, baseUrl = CANONICAL_URL) {
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: guide.faq.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };

  const bodyHtml = `
    <article class="card">
      <span class="pill">EntityPulse KYB Guide</span>
      <h1>${esc(guide.title)}</h1>
      <p>${esc(guide.summary)}</p>
      <h2>Frequently Asked Questions</h2>
      ${guide.faq
        .map(
          (item) =>
            `<div style="margin-bottom:14px;"><strong>${esc(item.q)}</strong><p>${esc(item.a)}</p></div>`
        )
        .join("")}
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;">
        <a class="btn" href="/#sandbox">Test Live Verification</a>
        <a class="btn btn-ghost" href="/report">Sample KYB Report</a>
        <a class="btn btn-ghost" href="/#pro-kit">Download $19 KYB Guard Kit</a>
      </div>
    </article>`;

  return layoutHtml({
    title: `${guide.title} | ${SERVICE_NAME}`,
    description: guide.summary,
    canonicalUrl: `${baseUrl}/guides/${guide.slug}`,
    extraHead: `<script type="application/ld+json">${JSON.stringify(faqSchema)}</script>`,
    bodyHtml,
  });
}

export function renderReportPage(sampleData, baseUrl = CANONICAL_URL) {
  return layoutHtml({
    title: `Sample KYB Verification Report | ${SERVICE_NAME}`,
    description: "Calibrated Brazil CNPJ, Global GLEIF LEI, and Vendor KYB trust dossier output.",
    canonicalUrl: `${baseUrl}/report`,
    bodyHtml: `
      <section class="card">
        <span class="pill">EntityPulse Audit Report</span>
        <h1>Entity &amp; Vendor KYB Verification Snapshot</h1>
        <p>Deterministic SHA-256 verifiable output generated by EntityPulse x402.</p>
        <pre>${esc(JSON.stringify(sampleData, null, 2))}</pre>
        <a class="btn" href="/#sandbox">Run Custom Entity Lookup</a>
      </section>`,
  });
}

export function renderBadgeSvg({ label = "EntityPulse KYB", metric = "CNPJ · LEI · $0.002" }) {
  const leftW = Math.max(106, label.length * 7.2 + 20);
  const rightW = Math.max(130, metric.length * 7.2 + 20);
  const totalW = Math.round(leftW + rightW);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="24" role="img" aria-label="${esc(label)}: ${esc(metric)}">
  <rect width="${Math.round(leftW)}" height="24" rx="4" fill="#0f172a"/>
  <rect x="${Math.round(leftW)}" width="${Math.round(rightW)}" height="24" rx="4" fill="#10b981"/>
  <text x="${Math.round(leftW / 2)}" y="16" fill="#f8fafc" font-family="Verdana,sans-serif" font-size="11" text-anchor="middle">${esc(label)}</text>
  <text x="${Math.round(leftW + rightW / 2)}" y="16" fill="#032117" font-weight="700" font-family="Verdana,sans-serif" font-size="11" text-anchor="middle">${esc(metric)}</text>
</svg>`;
}
