import { describe, expect, it } from "vitest";
import { checkNodeVersion, loadEnv } from "../src/config/env.js";

// Token fuerte de prueba (variado, 42 caracteres)
const STRONG = "token-de-prueba-0123456789abcdef0123456789";

describe("configuración", () => {
  it("no arranca sin MCP_AUTH_TOKEN y explica cómo crear el .env", () => {
    expect(() => loadEnv({ USE_MOCK: "true" })).toThrow(/copy \.env\.example \.env/);
  });

  it("no acepta el token de ejemplo de .env.example", () => {
    expect(() => loadEnv({ MCP_AUTH_TOKEN: "cambia-esto-por-un-token-largo", USE_MOCK: "true" })).toThrow(/Genera uno con/);
  });

  it("exige un token largo y que se pueda poner en una URL", () => {
    expect(() => loadEnv({ MCP_AUTH_TOKEN: "corto-1234567890", USE_MOCK: "true" })).toThrow(/32 caracteres/);
    expect(() => loadEnv({ MCP_AUTH_TOKEN: "a/b+c=".repeat(8), USE_MOCK: "true" })).toThrow(/letras, números/);
    expect(loadEnv({ MCP_AUTH_TOKEN: "Ab3_-Cd4_-Ef5_-Gh6_-Ij7_-Kl8_-Mn9_-Op0_-", USE_MOCK: "true" }).MCP_AUTH_TOKEN).toHaveLength(40);
  });

  it("avisa si Node es demasiado viejo", () => {
    expect(checkNodeVersion("18.19.0")).toMatch(/20\.12/);
    expect(checkNodeVersion("20.11.1")).toMatch(/20\.12/);
    expect(checkNodeVersion("20.12.0")).toBeNull();
    expect(checkNodeVersion("22.22.0")).toBeNull();
  });

  it("exige la clave de API-Football fuera del modo mock", () => {
    expect(() => loadEnv({ MCP_AUTH_TOKEN: STRONG })).toThrow(/API_FOOTBALL_KEY/);
    expect(loadEnv({ MCP_AUTH_TOKEN: STRONG, USE_MOCK: "true" }).USE_MOCK).toBe(true);
  });

  it("usa límites por defecto pensados para el plan gratis", () => {
    const env = loadEnv({ MCP_AUTH_TOKEN: STRONG, API_FOOTBALL_KEY: "k" });
    expect(env).toMatchObject({ API_FOOTBALL_PER_MINUTE: 8, API_FOOTBALL_DAILY_RESERVE: 5, PORT: 3000, ALLOWED_HOSTS: [] });
  });

  it("separa ALLOWED_HOSTS por comas", () => {
    const env = loadEnv({ MCP_AUTH_TOKEN: STRONG, USE_MOCK: "true", ALLOWED_HOSTS: "a.com, localhost" });
    expect(env.ALLOWED_HOSTS).toEqual(["a.com", "localhost"]);
  });

  it("ENABLE_DEMO sigue a USE_MOCK si no se indica y solo acepta true o false", () => {
    const base = { MCP_AUTH_TOKEN: STRONG, USE_MOCK: "true" };
    expect(loadEnv(base).ENABLE_DEMO).toBeUndefined();
    expect(loadEnv({ ...base, ENABLE_DEMO: "true" }).ENABLE_DEMO).toBe(true);
    expect(loadEnv({ ...base, ENABLE_DEMO: "false" }).ENABLE_DEMO).toBe(false);
    expect(() => loadEnv({ ...base, ENABLE_DEMO: "si" })).toThrow(/ENABLE_DEMO/);
  });
});
