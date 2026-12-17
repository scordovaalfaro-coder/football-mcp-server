import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { loadEnv, type Env } from "../src/config/env.js";

export const TOKEN = "token-de-prueba-0123456789abcdef0123456789";

export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({ MCP_AUTH_TOKEN: TOKEN, USE_MOCK: "true", ...overrides });
}

export async function listen(app: { listen: (port: number) => Server }): Promise<{ url: string; close: () => Promise<void> }> {
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/** Respuesta HTTP falsa con el formato de API-Football. */
export function apiResponse(body: unknown, headers: Record<string, string> = {}, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}
