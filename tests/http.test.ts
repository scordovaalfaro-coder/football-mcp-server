import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createMockFootballService } from "../src/services/mockService.js";
import { listen, testEnv, TOKEN } from "./helpers.js";

const rpc = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
const headers = (token?: string) => ({
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
  ...(token ? { authorization: `Bearer ${token}` } : {}),
});

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

async function start(overrides: Record<string, string> = {}) {
  const srv = await listen(createApp(testEnv(overrides), createMockFootballService()));
  close = srv.close;
  return srv.url;
}

describe("servidor HTTP", () => {
  it("GET /health responde sin token", async () => {
    const res = await fetch(`${await start()}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "ok", mock: true });
  });

  it("rechaza /mcp sin token o con token malo", async () => {
    const url = await start();
    const none = await fetch(`${url}/mcp`, { method: "POST", headers: headers(), body: JSON.stringify(rpc) });
    expect(none.status).toBe(401);
    // Sin WWW-Authenticate: si no, claude.ai busca un login OAuth que no existe
    expect(none.headers.get("www-authenticate")).toBeNull();
    const bad = await fetch(`${url}/mcp`, { method: "POST", headers: headers("otro-token-cualquiera-xx"), body: JSON.stringify(rpc) });
    expect(bad.status).toBe(401);
  });

  it("con token, un cliente MCP real lista las herramientas por Streamable HTTP", async () => {
    const url = await start();
    const client = new Client({ name: "test", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${url}/mcp`), { requestInit: { headers: { authorization: `Bearer ${TOKEN}` } } }));
    expect((await client.listTools()).tools).toHaveLength(13);
    await client.close();
  });

  it("con ALLOW_TOKEN_IN_URL=true acepta el token en la URL (/mcp/<token>), como lo usa el conector de claude.ai", async () => {
    const url = await start({ ALLOW_TOKEN_IN_URL: "true" });
    const client = new Client({ name: "test", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${url}/mcp/${TOKEN}`)));
    expect((await client.listTools()).tools).toHaveLength(13);
    await client.close();
    const bad = await fetch(`${url}/mcp/otro-token-cualquiera-0123456789abcdef`, { method: "POST", headers: headers(), body: JSON.stringify(rpc) });
    expect(bad.status).toBe(401);
  });

  it("quien prueba tokens distintos recibe 429 tras 10 fallos desde la misma IP", async () => {
    const url = await start();
    const guess = (i: number) =>
      fetch(`${url}/mcp`, { method: "POST", headers: headers(`token-inventado-${i}-0123456789abcdef0123`), body: JSON.stringify(rpc) });
    for (let i = 0; i < 10; i++) expect((await guess(i)).status).toBe(401);
    const blocked = await guess(10);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("el límite por cliente cuenta igual con el token en la URL", async () => {
    const url = await start({ MCP_RATE_LIMIT_PER_MINUTE: "1", ALLOW_TOKEN_IN_URL: "true" });
    const viaPath = () => fetch(`${url}/mcp/${TOKEN}`, { method: "POST", headers: headers(), body: JSON.stringify(rpc) });
    const viaHeader = () => fetch(`${url}/mcp`, { method: "POST", headers: headers(TOKEN), body: JSON.stringify(rpc) });
    expect((await viaPath()).status).toBe(200);
    expect((await viaHeader()).status).toBe(429); // mismo token, mismo cupo
  });

  it("GET y DELETE /mcp responden 405", async () => {
    const url = await start({ ALLOW_TOKEN_IN_URL: "true" });
    expect((await fetch(`${url}/mcp`)).status).toBe(405);
    expect((await fetch(`${url}/mcp`, { method: "DELETE" })).status).toBe(405);
    expect((await fetch(`${url}/mcp/${TOKEN}`)).status).toBe(405);
  });

  it("JSON inválido responde 400 en formato JSON-RPC", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const url = await start();
    const res = await fetch(`${url}/mcp`, { method: "POST", headers: headers(TOKEN), body: "{no es json" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: -32700 } });
  });

  it("otros errores 4xx conservan su código y no se registran (podrían traer el token)", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const url = await start();
    const badPath = await fetch(`${url}/mcp/%E0%A4%A`, { method: "POST", headers: headers(), body: JSON.stringify(rpc) });
    expect(badPath.status).toBe(400);
    expect(await badPath.json()).toMatchObject({ error: { code: -32600 } });
    const charset = await fetch(`${url}/mcp`, {
      method: "POST",
      headers: { ...headers(TOKEN), "content-type": "application/json; charset=latin9" },
      body: JSON.stringify(rpc),
    });
    expect(charset.status).toBe(415);
    expect(await charset.json()).toMatchObject({ error: { code: -32600 } });
    expect(log).not.toHaveBeenCalled();
  });

  it("aplica el límite por cliente y devuelve Retry-After", async () => {
    const url = await start({ MCP_RATE_LIMIT_PER_MINUTE: "2" });
    const call = () => fetch(`${url}/mcp`, { method: "POST", headers: headers(TOKEN), body: JSON.stringify(rpc) });
    expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(200);
    const third = await call();
    expect(third.status).toBe(429);
    expect(Number(third.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("con ALLOWED_HOSTS rechaza un Host desconocido en /mcp, pero /health sigue respondiendo", async () => {
    const url = await start({ ALLOWED_HOSTS: "mi-app.up.railway.app" });
    const res = await fetch(`${url}/mcp`, { method: "POST", headers: headers(TOKEN), body: JSON.stringify(rpc) });
    expect(res.status).toBe(403);
    expect((await fetch(`${url}/health`)).status).toBe(200);
  });

  it("con datos de prueba sirve /demo sin token, con CSP estricta y sin scripts en línea", async () => {
    const url = await start();
    const res = await fetch(`${url}/demo/`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/html/);
    expect(res.headers.get("content-security-policy")).toContain("script-src 'self'");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const html = await res.text();
    expect(html).toContain("MCP Football");
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)/);
    expect(html).not.toContain(TOKEN);
    expect((await fetch(`${url}/demo/app.js`)).status).toBe(200);
    const root = await fetch(`${url}/`, { redirect: "manual" });
    expect(root.status).toBe(302);
    expect(root.headers.get("location")).toBe("/demo/");
  });

  it("ENABLE_DEMO=false apaga la demo aunque haya datos de prueba", async () => {
    const url = await start({ ENABLE_DEMO: "false" });
    expect((await fetch(`${url}/demo/`)).status).toBe(404);
    expect((await fetch(`${url}/`, { redirect: "manual" })).status).toBe(404);
  });

  it("con la API real la demo está apagada salvo ENABLE_DEMO=true", async () => {
    const off = await start({ USE_MOCK: "false", API_FOOTBALL_KEY: "clave-de-prueba" });
    expect((await fetch(`${off}/demo/`)).status).toBe(404);
    await close?.();
    const on = await start({ USE_MOCK: "false", API_FOOTBALL_KEY: "clave-de-prueba", ENABLE_DEMO: "true" });
    expect((await fetch(`${on}/demo/`)).status).toBe(200);
    // La página no abre ninguna puerta: /mcp sigue pidiendo el token.
    const mcp = await fetch(`${on}/mcp`, { method: "POST", headers: headers(), body: JSON.stringify(rpc) });
    expect(mcp.status).toBe(401);
  });
});
