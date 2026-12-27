# EntityPulse x402 · Brazil CNPJ, Global GLEIF LEI, OFAC/UN Sanctions & Vendor KYB API

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-gewenbo01-debug-entitypulse-x402-7b4fb0e3/badge.svg)](https://www.tensorblock.co/mcp/servers/github-gewenbo01-debug-entitypulse-x402-7b4fb0e3)

Zero-API-key corporate entity verification, official US Treasury OFAC SDN + UN Sanctions & Crypto Wallet screening (20,643 entries / 521 wallets), dual-provider Brazil Receita Federal failover (`BrasilAPI` + `CNPJ.ws`), official `GLEIF v1` ISO 17442 LEI lookup, and SSRF-guarded domain MX/SPF/DMARC/TLS probing.

## Links

- **Live:** [entity.psyverse.fun](https://entity.psyverse.fun)
- **GitHub:** [github.com/gewenbo01-debug/entitypulse-x402](https://github.com/gewenbo01-debug/entitypulse-x402)
- **MCP Endpoint:** `https://entity.psyverse.fun/mcp`
- **Glama Connector:** [glama.ai/mcp/connectors/io.github.gewenbo01-debug/entitypulse-x402](https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/entitypulse-x402)
- **Bundle Hub:** [sovereign-ai.psyverse.fun](https://sovereign-ai.psyverse.fun)
- **Payment Portal:** [psyverse.fun/payment](https://psyverse.fun/payment)

## Paid x402 Endpoints (Base USDC · `eip155:8453`)

- `GET /api/entity/cnpj?cnpj=00000000000191` — `$0.002` USDC (Brazil CNPJ status, QSA shareholders & CNAE)
- `GET /api/entity/lei?lei=HWUPKR0MPOU8FGXBT394` — `$0.003` USDC (Global GLEIF LEI status & renewal audit)
- `GET /api/entity/kyb?lei=HWUPKR0MPOU8FGXBT394&domain=psyverse.fun` — `$0.004` USDC (Composite entity + DNS/TLS KYB verdict)
- `GET /api/entity/sanctions?query=LAZARUS%20GROUP` — `$0.05` USDC (Official OFAC SDN + UN Sanctions & 0x/BTC/TRX wallet screening)

## Local CLI / stdio MCP

```bash
npx -y github:gewenbo01-debug/entitypulse-x402 --sample
npx -y github:gewenbo01-debug/entitypulse-x402 --cnpj 00000000000191
npx -y github:gewenbo01-debug/entitypulse-x402 --sanctions "LAZARUS GROUP"
npx -y github:gewenbo01-debug/entitypulse-x402 --stdio
```
