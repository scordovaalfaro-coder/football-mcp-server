/**
 * Acceso al servidor MCP con un token secreto (MCP_AUTH_TOKEN), por una de dos vías:
 *
 *  1. En un header:  Authorization: Bearer <token>   (la vía recomendada)
 *     Claude Code (claude mcp add --header), MCP Inspector, y el conector de claude.ai
 *     cuando la cuenta tiene la sección "Request headers" (beta en 2026).
 *  2. En la URL:  POST /mcp/<token>   (solo con ALLOW_TOKEN_IN_URL=true)
 *     Respaldo para el conector de claude.ai sin "Request headers", que solo pide una URL.
 *     Riesgo: la URL puede quedar en logs del hosting; si se filtra, cambiar el token.
 *     Si llegan las dos, manda el header.
 *
 * El 401 va SIN header WWW-Authenticate a propósito: claude.ai lo interpreta como
 * "este servidor usa OAuth" y busca un servidor de login que no existe, y el error
 * que ve el usuario confunde. Sin ese header, el fallo es directo.
 *
 * Mejora futura: OAuth 2.1, que es lo que pide la especificación MCP para conectores públicos.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { SlidingWindow, tooManyRequests } from "./slidingWindow.js";

// Se comparan hashes para que ambos buffers tengan el mismo largo y la comparación
// tarde lo mismo aunque el token enviado tenga otra longitud.
const digest = (value: string) => createHash("sha256").update(value).digest();

/** El token que mandó el cliente: el del header si viene, si no el de la URL. */
export function readCredential(req: Request): string | null {
  const match = /^Bearer\s+(.+)$/i.exec(req.get("authorization") ?? "");
  const fromHeader = match ? match[1]!.trim() : "";
  if (fromHeader.length > 0) return fromHeader;
  const fromPath = req.params?.token;
  return typeof fromPath === "string" && fromPath.length > 0 ? fromPath : null;
}

export interface TokenAuthOptions {
  /** Intentos fallidos por IP y por minuto antes de responder 429 a los tokens malos */
  maxFailuresPerMinute?: number;
  now?: () => number;
}

/**
 * Quien manda el token correcto entra SIEMPRE, aunque su IP tenga fallos: detrás de un proxy
 * o de una red compartida muchos clientes tienen la misma IP, y bloquear por IP a todos
 * dejaba a cualquiera tumbar el servicio con 10 tokens falsos por minuto (auditoría
 * 02-11-2026, A1; es la regla W4 y el mismo error que M1 de FlujoListo).
 *
 * El freno por IP solo afecta a los tokens malos. Lo que hace imposible adivinar el token
 * no es el freno sino su fuerza: env.ts exige al menos 32 caracteres variados.
 */
export function tokenAuth(expectedToken: string, { maxFailuresPerMinute = 10, now }: TokenAuthOptions = {}): RequestHandler {
  const expected = digest(expectedToken);
  const failures = new SlidingWindow(maxFailuresPerMinute, 60_000, now);

  return (req, res, next) => {
    const credential = readCredential(req);
    if (credential !== null && timingSafeEqual(digest(credential), expected)) {
      next();
      return;
    }
    const ipKey = `ip:${req.ip}`;
    const wait = failures.retryAfter(ipKey);
    if (wait > 0) {
      res.status(429).set("Retry-After", String(wait)).json(tooManyRequests(wait));
      return;
    }
    failures.hit(ipKey);
    res.status(401).json({
      jsonrpc: "2.0",
      error: { code: -32001, message: "No autorizado: falta el token o no es válido" },
      id: null,
    });
  };
}
