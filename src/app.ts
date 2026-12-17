/**
 * Crea la aplicación HTTP sin abrir el puerto, para poder probarla en tests.
 *
 * POST /mcp         -> peticiones MCP con "Authorization: Bearer <token>" (Claude Code, Inspector, claude.ai)
 * POST /mcp/<token> -> lo mismo con el token en la URL, solo con ALLOW_TOKEN_IN_URL=true
 * GET  /health      -> comprobación de vida para Railway, sin token
 * GET  /demo        -> página para probar las herramientas en el navegador (solo si ENABLE_DEMO)
 *
 * Nunca se registra ni se devuelve la URL de las peticiones: en /mcp/<token> lleva el secreto.
 */
import { fileURLToPath } from "node:url";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { type ErrorRequestHandler, type RequestHandler } from "express";
import { LOCAL_HOSTS, type Env } from "./config/env.js";
import { tokenAuth } from "./middleware/auth.js";
import { batchLimit, rateLimit } from "./middleware/rateLimit.js";
import type { FootballService } from "./services/index.js";
import { createMcpServer } from "./tools/index.js";

const rpcError = (code: number, message: string) => ({ jsonrpc: "2.0", error: { code, message }, id: null });

/** public/demo/ desde src/ (tsx) o desde dist/ (compilado): en los dos casos está un nivel arriba. */
const DEMO_DIR = fileURLToPath(new URL("../public/demo/", import.meta.url));

/** Orígenes de navegador que siempre se aceptan: el propio claude.ai. */
const CLAUDE_ORIGINS = ["https://claude.ai", "https://claude.com"];

/**
 * Cabeceras de seguridad en TODAS las respuestas (auditoría 02-11-2026, B3). Las respuestas de
 * la API son JSON: no cargan nada ni se pueden enmarcar. /demo reemplaza la CSP por la suya.
 */
const securityHeaders: RequestHandler = (req, res, next) => {
  res.set({
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
  });
  // HSTS solo tiene sentido por HTTPS; con TRUST_PROXY, req.secure lee X-Forwarded-Proto del proxy.
  if (req.secure) res.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  next();
};

/** La demo no carga nada de fuera: solo sus propios archivos y llamadas a este servidor. */
const demoHeaders: RequestHandler = (_req, res, next) => {
  res.set({
    "Content-Security-Policy":
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "Cache-Control": "no-store",
  });
  next();
};

/** Hostname de un Host u Origin, o null si no se puede leer. */
function hostnameOf(value: string, withScheme: boolean): string | null {
  try {
    return new URL(withScheme ? value : `http://${value}`).hostname;
  } catch {
    return null;
  }
}

/**
 * Protección contra DNS rebinding (auditoría 02-11-2026, B2), encendida siempre:
 *  - Host debe ser uno de ALLOWED_HOSTS (o de LOCAL_HOSTS si está vacío).
 *  - Origin, si lo manda un navegador, debe ser de esos mismos dominios, de claude.ai o de ALLOWED_ORIGINS.
 */
function hostValidation(allowedHosts: string[]): RequestHandler {
  return (req, res, next) => {
    const hostname = hostnameOf(req.headers.host ?? "", false);
    if (hostname && allowedHosts.includes(hostname)) return next();
    res.status(403).json(rpcError(-32000, "Host no permitido. Agrega el dominio del servidor a ALLOWED_HOSTS."));
  };
}

function originValidation(allowedHosts: string[], allowedOrigins: string[]): RequestHandler {
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (origin === undefined) return next(); // Claude Code, claude.ai e Inspector no lo mandan
    const hostname = hostnameOf(origin, true);
    const ok = allowedOrigins.includes(origin) || (hostname !== null && allowedHosts.includes(hostname));
    if (ok) return next();
    res.status(403).json(rpcError(-32000, "Origen no permitido. Si es un cliente tuyo, agrégalo a ALLOWED_ORIGINS."));
  };
}

export function createApp(env: Env, service: FootballService) {
  const app = express();
  app.disable("x-powered-by");
  if (env.TRUST_PROXY) app.set("trust proxy", 1);
  app.use(securityHeaders);

  // Va antes de la validación de Host: el chequeo de Docker usa 127.0.0.1 y el de Railway
  // su propio dominio. Solo dice si responde y en qué modo, sin nombre ni versión.
  app.get("/health", (_req, res) => {
    res.json({ status: "ok", mock: env.USE_MOCK });
  });

  const allowedHosts = env.ALLOWED_HOSTS.length > 0 ? env.ALLOWED_HOSTS : LOCAL_HOSTS;
  app.use(hostValidation(allowedHosts));

  // La página pide el token y llama a /mcp como lo haría Claude: no se salta la autenticación.
  if (env.ENABLE_DEMO ?? env.USE_MOCK) {
    app.use("/demo", demoHeaders, express.static(DEMO_DIR, { index: "index.html", redirect: true }));
    app.get("/", (_req, res) => res.redirect("/demo/"));
  }

  // Sin sesión: cada petición crea su servidor y su transporte, así no hay estado
  // compartido y el servicio puede escalar a varias instancias.
  const handleMcp: RequestHandler = async (req, res) => {
    const server = createMcpServer(service);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error("[mcp] error atendiendo la petición", err instanceof Error ? `${err.name}: ${err.message}` : "desconocido");
      if (!res.headersSent) res.status(500).json(rpcError(-32603, "Error interno"));
    }
  };

  // Orden: origen -> token -> leer el cuerpo (solo de quien tiene token) -> tope del lote ->
  // cupo por mensaje -> MCP. Los intentos con token malo los frena tokenAuth, por IP.
  const limiter = rateLimit({ perMinute: env.MCP_RATE_LIMIT_PER_MINUTE });
  const mcpPaths = env.ALLOW_TOKEN_IN_URL ? ["/mcp", "/mcp/:token"] : ["/mcp"];
  app.post(
    mcpPaths,
    originValidation(allowedHosts, [...CLAUDE_ORIGINS, ...env.ALLOWED_ORIGINS]),
    tokenAuth(env.MCP_AUTH_TOKEN),
    express.json({ limit: "100kb" }),
    batchLimit,
    limiter,
    handleMcp,
  );

  // En modo sin sesión no hay flujo GET (SSE) ni cierre de sesión: todo lo que no sea POST es 405.
  const methodNotAllowed: RequestHandler = (_req, res) => {
    res.status(405).set("Allow", "POST").json(rpcError(-32000, "Método no permitido"));
  };
  app.all(mcpPaths, methodNotAllowed);

  if (!env.ALLOW_TOKEN_IN_URL) {
    // Mensaje claro para quien venía usando la URL con token, sin repetir la URL.
    app.all("/mcp/:token", (_req, res) => {
      res
        .status(404)
        .json(rpcError(-32000, "El token en la URL está desactivado. Usa el header Authorization: Bearer <token> o ALLOW_TOKEN_IN_URL=true."));
    });
  }

  // Ruta desconocida: JSON sin repetir la ruta. La página por defecto de Express la repetía,
  // y en /mcp/<token>/algo eso devolvía el token (auditoría 02-11-2026, M2).
  app.use((_req, res) => {
    res.status(404).json(rpcError(-32000, "Ruta no encontrada"));
  });

  // Errores de express o del lector de JSON: responder en JSON-RPC, sin detalles internos.
  // Los 4xx no se registran: el error de un parámetro mal codificado puede traer el token.
  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = typeof err?.status === "number" ? err.status : 500;
    if (err?.type === "entity.parse.failed") return void res.status(400).json(rpcError(-32700, "JSON inválido"));
    if (status === 413) return void res.status(413).json(rpcError(-32600, "Petición demasiado grande"));
    if (status >= 400 && status < 500) return void res.status(status).json(rpcError(-32600, "Petición no válida"));
    console.error("[http] error", err instanceof Error ? `${err.name}: ${err.message}` : "desconocido");
    res.status(500).json(rpcError(-32603, "Error interno"));
  };
  app.use(onError);

  return app;
}
