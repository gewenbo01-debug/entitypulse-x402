import { routeRequest } from "../src/router.js";

export default async function handler(req, res) {
  await routeRequest(req, res);
}
