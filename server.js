import http from "node:http";
import { routeRequest } from "./src/router.js";

const PORT = Number(process.env.PORT || 3000);
const server = http.createServer((req, res) => {
  routeRequest(req, res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`EntityPulse x402 listening on http://127.0.0.1:${PORT}`);
});
