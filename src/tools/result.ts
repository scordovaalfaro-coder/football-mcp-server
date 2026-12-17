/**
 * Formato de respuesta de TODAS las herramientas (lo pide el aviso): JSON conciso.
 * - structuredContent: el objeto, para clientes que lo leen directo.
 * - content[0].text: el mismo objeto como JSON compacto, que es lo que lee Claude.
 * - Los campos null o vacíos se omiten: un campo ausente significa "la API no lo da".
 * - Errores: { "error": { "code", "message" } } con isError: true.
 */
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { ApiFootballError, type ApiFootballErrorCode } from "../services/index.js";

export type ToolErrorCode = ApiFootballErrorCode | "INVALID_INPUT" | "INTERNAL";

export const MAX_ITEMS = 20;

/** Largo máximo de un texto en la salida. Ningún nombre o comentario real se acerca. */
export const MAX_TEXT = 500;

// Caracteres de control, de dirección (bidi), de ancho cero y las "etiquetas" Unicode
// (U+E0000-E007F, que esconden texto que una IA sí lee): no aportan nada a un dato de fútbol.
const HIDDEN_CHARS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/gu;

/**
 * Limpia un texto antes de dárselo a Claude: quita caracteres ocultos, junta los saltos de
 * línea y recorta lo que pase de `max`. Los textos de API-Football son datos de un tercero
 * (auditoría 02-11-2026, M3): no deben poder esconder ni alargar instrucciones.
 */
export function cleanText(value: string, max = MAX_TEXT): string {
  const clean = value.replace(HIDDEN_CHARS, "").replace(/[\t\n\r]+/g, " ");
  const chars = Array.from(clean);
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : clean;
}

/**
 * Quita null, undefined y objetos que quedan vacíos, y limpia todos los textos con cleanText.
 * Las listas se conservan aunque estén vacías. Toda salida de herramienta pasa por aquí.
 */
export function prune(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(prune).filter((v) => v !== undefined);
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string") return cleanText(value);
  if (typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    const p = prune(v);
    if (p !== undefined) out[k] = p;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function json(data: Record<string, unknown>): CallToolResult {
  const body = (prune(data) ?? {}) as Record<string, unknown>;
  return { content: [{ type: "text", text: JSON.stringify(body) }], structuredContent: body };
}

export function fail(code: ToolErrorCode, message: string): CallToolResult {
  const body = { error: { code, message } };
  return { content: [{ type: "text", text: JSON.stringify(body) }], structuredContent: body, isError: true };
}

/** Recorta una lista larga y lo dice, para no llenar el contexto de Claude. */
export function limited<T>(items: T[], max = MAX_ITEMS): { count: number; truncated?: true; items: T[] } {
  return items.length > max ? { count: items.length, truncated: true, items: items.slice(0, max) } : { count: items.length, items };
}

const HINTS: Record<ApiFootballErrorCode, string> = {
  AUTH: "La clave de API-Football no es válida o no tiene suscripción.",
  RATE_LIMIT: "Se alcanzó el límite de peticiones de API-Football. Intenta más tarde.",
  BAD_REQUEST: "API-Football rechazó los parámetros.",
  PLAN_LIMIT: "El plan de API-Football no cubre esa temporada o consulta.",
  UPSTREAM: "API-Football no respondió bien.",
  NOT_IMPLEMENTED: "Esta función todavía no está implementada.",
};

/** Envuelve el handler de una herramienta para que los errores lleguen a Claude como JSON útil. */
export function safe<A>(handler: (args: A) => Promise<CallToolResult>) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      return await handler(args);
    } catch (err) {
      // El detalle puede traer texto de API-Football: se limpia y se recorta.
      if (err instanceof ApiFootballError) return fail(err.code, `${HINTS[err.code]} Detalle: ${cleanText(err.message, 200)}`);
      console.error("[tools] error inesperado", err instanceof Error ? `${err.name}: ${err.message}` : "desconocido");
      return fail("INTERNAL", "Error interno del servidor MCP.");
    }
  };
}
