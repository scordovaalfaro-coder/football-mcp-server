/**
 * Arranque del servidor MCP remoto (transporte Streamable HTTP, modo sin sesión).
 */
import { createApp } from "./app.js";
import { checkNodeVersion, configWarnings, loadDotEnvFile, loadEnv, type Env } from "./config/env.js";
import { createFootballService } from "./services/index.js";
import { SERVER_INFO } from "./tools/index.js";

/** Muestra un problema de arranque sin la traza completa, que asusta y no ayuda. */
function fail(message: string): never {
  console.error(`\n[mcp-api-football] No se pudo arrancar.\n${message}\n`);
  process.exit(1);
}

const nodeProblem = checkNodeVersion();
if (nodeProblem) fail(nodeProblem);

let env: Env;
try {
  loadDotEnvFile();
  env = loadEnv();
} catch (err) {
  fail((err as Error).message);
}

const app = createApp(env, createFootballService(env));

// Express 5 llama a este callback también cuando falla; el error se trata abajo.
const httpServer = app.listen(env.PORT, (err?: Error) => {
  if (err) return;
  // No se imprime el token: los logs del hosting no deben tenerlo.
  console.log(
    `${SERVER_INFO.name} escuchando en http://localhost:${env.PORT}/mcp (header Bearer)${env.ALLOW_TOKEN_IN_URL ? " y /mcp/<token>" : ""}${env.USE_MOCK ? " (datos de prueba)" : ""}`,
  );
  if (env.ENABLE_DEMO ?? env.USE_MOCK) console.log(`Demo en el navegador: http://localhost:${env.PORT}/demo`);
  for (const warning of configWarnings(env)) console.warn(`[aviso] ${warning}`);
});

httpServer.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    fail(`El puerto ${env.PORT} ya está en uso. Cierra el otro servidor o cambia PORT en .env.`);
  }
  fail(err.message);
});

// Railway y Docker envían SIGTERM al redesplegar: cerrar limpio y salir.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    console.log(`${signal} recibido, cerrando...`);
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
