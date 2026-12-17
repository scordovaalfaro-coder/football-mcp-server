/**
 * Límites de peticiones ENTRANTES a /mcp, en ventanas deslizantes de 60 s. En memoria:
 * suficiente para una instancia; con varias haría falta Redis.
 *
 * - rateLimit: cupo por cliente YA autenticado (va después de tokenAuth), por hash del token.
 *   Cuenta cada mensaje JSON-RPC, no cada petición HTTP: un lote de 5 llamadas gasta 5
 *   (auditoría 02-11-2026, M1). Por eso va después de express.json.
 * - batchLimit: rechaza lotes grandes antes de ejecutar nada.
 * - tokenAuth usa la misma ventana (slidingWindow.ts) para contar intentos fallidos por IP.
 *
 * Apartado de ChatGPT Astra; lo escribió Claude a pedido de Bryan.
 */
import { createHash } from "node:crypto";
import type { RequestHandler } from "express";
import { readCredential } from "./auth.js";
import { SlidingWindow, tooManyRequests } from "./slidingWindow.js";

/** Mensajes por lote. La especificación MCP actual ya no usa lotes; 10 basta para clientes viejos. */
export const MAX_BATCH = 10;

/** Cuántos mensajes JSON-RPC trae el cuerpo ya leído. */
export const messageCount = (body: unknown) => (Array.isArray(body) ? Math.max(1, body.length) : 1);

export const batchLimit: RequestHandler = (req, res, next) => {
  if (Array.isArray(req.body) && req.body.length > MAX_BATCH) {
    res.status(400).json({
      jsonrpc: "2.0",
      error: { code: -32600, message: `Lote demasiado grande: máximo ${MAX_BATCH} mensajes por petición` },
      id: null,
    });
    return;
  }
  next();
};

export interface RateLimitOptions {
  perMinute: number;
  windowMs?: number;
  now?: () => number;
}

export function rateLimit({ perMinute, windowMs = 60_000, now = Date.now }: RateLimitOptions): RequestHandler {
  const window = new SlidingWindow(perMinute, windowMs, now);

  return (req, res, next) => {
    const credential = readCredential(req);
    const key = credential ? `t:${createHash("sha256").update(credential).digest("hex").slice(0, 16)}` : `ip:${req.ip}`;
    const cost = messageCount(req.body);
    const wait = window.retryAfter(key, cost);
    if (wait > 0) {
      res.status(429).set("Retry-After", String(wait)).json(tooManyRequests(wait));
      return;
    }
    const remaining = window.hit(key, cost);
    res.set("RateLimit-Limit", String(perMinute));
    res.set("RateLimit-Remaining", String(remaining));
    next();
  };
}
