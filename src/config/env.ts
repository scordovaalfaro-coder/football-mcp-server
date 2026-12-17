import { z } from "zod";

/**
 * Variables de entorno, validadas al arrancar.
 * Si falta algo obligatorio, el servidor no arranca y dice qué falta.
 */
const PLACEHOLDER_TOKEN = "cambia-esto-por-un-token-largo";
const TOKEN_COMMAND = `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`;

const bool = (fallback: "true" | "false") =>
  z
    .enum(["true", "false"])
    .default(fallback)
    .transform((v) => v === "true");

const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);

const commaList = z
  .string()
  .default("")
  .transform((v) =>
    v
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean),
  );

/** Hosts aceptados cuando ALLOWED_HOSTS está vacío. */
export const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Estimación de fuerza: largo × log2(caracteres distintos) ≥ 128 bits y al menos 10 distintos.
 * Un token de randomBytes(32) en hex da 256; 32 letras "a" dan 0.
 */
export function isStrongToken(token: string): boolean {
  const distinct = new Set(token).size;
  return distinct >= 10 && token.length * Math.log2(distinct) >= 128;
}

export function isSafeBaseUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const local = LOCAL_HOSTS.includes(url.hostname);
  const schemeOk = url.protocol === "https:" || (url.protocol === "http:" && local);
  return schemeOk && !url.username && !url.password && !url.search && !url.hash && ["", "/"].includes(url.pathname);
}

const EnvSchema = z
  .object({
    PORT: positiveInt(3000),
    MCP_AUTH_TOKEN: z
      .string({ error: "falta MCP_AUTH_TOKEN. ¿Creaste el archivo .env? (copy .env.example .env)" })
      .refine((v) => v !== PLACEHOLDER_TOKEN, {
        message: `cambia MCP_AUTH_TOKEN en .env por un token tuyo. Genera uno con: ${TOKEN_COMMAND}`,
      })
      .refine((v) => v.length >= 32, { message: `MCP_AUTH_TOKEN debe tener al menos 32 caracteres. Genera uno con: ${TOKEN_COMMAND}` })
      // Va dentro de la URL del conector de claude.ai: solo caracteres que no haya que escapar.
      .refine((v) => /^[A-Za-z0-9_-]+$/.test(v), {
        message: `MCP_AUTH_TOKEN solo puede tener letras, números, guion y guion bajo. Genera uno con: ${TOKEN_COMMAND}`,
      })
      // La fuerza del token es lo que impide adivinarlo (auth.ts ya no bloquea al token válido).
      .refine(isStrongToken, {
        message: `MCP_AUTH_TOKEN es demasiado débil (se repiten pocos caracteres). Genera uno con: ${TOKEN_COMMAND}`,
      }),
    API_FOOTBALL_KEY: z.string().default(""),
    // La clave viaja a esta dirección: solo HTTPS (HTTP solo en tu equipo, para pruebas), sin
    // usuario, ruta, query ni fragmento. Misma regla que scripts/grabar-respuestas.mts.
    API_FOOTBALL_BASE_URL: z
      .url()
      .default("https://v3.football.api-sports.io")
      .refine(isSafeBaseUrl, {
        message: "API_FOOTBALL_BASE_URL debe ser un origen https:// sin usuario, ruta, query ni fragmento (http:// solo para localhost)",
      })
      .transform((v) => v.replace(/\/+$/, "")),
    USE_MOCK: bool("false"),
    // Página /demo para probar las herramientas en el navegador. Si no se indica, sigue a USE_MOCK:
    // encendida con datos de ejemplo y apagada con la API real (lo normal en producción).
    ENABLE_DEMO: z
      .enum(["true", "false"])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === "true")),

    // Límite de peticiones ENTRANTES a /mcp por cliente
    MCP_RATE_LIMIT_PER_MINUTE: positiveInt(60),

    // Peticiones SALIENTES a API-Football. Plan gratis: 10 por minuto y 100 al día.
    API_FOOTBALL_PER_MINUTE: positiveInt(8),
    API_FOOTBALL_DAILY_RESERVE: z.coerce.number().int().min(0).default(5),
    API_FOOTBALL_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
    API_FOOTBALL_TIMEOUT_MS: positiveInt(10_000),

    // Detrás de un proxy (Railway, Render) para leer bien la IP del cliente
    TRUST_PROXY: bool("false"),
    // Dominios aceptados en el header Host, p. ej. "mi-app.up.railway.app". Vacío = solo tu
    // equipo (localhost, 127.0.0.1, [::1]): así un despliegue sin configurar no queda abierto.
    ALLOWED_HOSTS: commaList,
    // Orígenes de navegador extra aceptados en /mcp, además de los dominios de ALLOWED_HOSTS
    // y de claude.ai. Formato https://dominio
    ALLOWED_ORIGINS: commaList,
    // POST /mcp/<token>: solo para el conector de claude.ai sin "Request headers".
    // Apagado por defecto porque el token queda en la URL (logs del hosting).
    ALLOW_TOKEN_IN_URL: bool("false"),
  })
  .refine((env) => env.USE_MOCK || env.API_FOOTBALL_KEY.length > 0, {
    message: "API_FOOTBALL_KEY es obligatoria cuando USE_MOCK=false",
    path: ["API_FOOTBALL_KEY"],
  });

export type Env = z.infer<typeof EnvSchema>;

/**
 * Avisos de arranque para configuraciones que funcionan pero son inseguras en producción.
 * Solo con la API real: en modo de prueba local son normales.
 */
export function configWarnings(env: Env): string[] {
  if (env.USE_MOCK) return [];
  const warnings: string[] = [];
  if (!env.TRUST_PROXY) {
    warnings.push("TRUST_PROXY=false: detrás del proxy de Railway o Render todos los clientes parecen la misma IP. Ponlo en true al desplegar.");
  }
  if (env.ALLOWED_HOSTS.length === 0) {
    warnings.push(`ALLOWED_HOSTS está vacío: solo se aceptan ${LOCAL_HOSTS.join(", ")}. En Railway pon tu dominio, p. ej. mi-app.up.railway.app.`);
  }
  if (env.ALLOW_TOKEN_IN_URL) {
    warnings.push("ALLOW_TOKEN_IN_URL=true: el token viaja en la URL y puede quedar en los logs del hosting. Úsalo solo si el conector no permite headers.");
  }
  return warnings;
}

/**
 * Lee el archivo .env de la carpeta actual, si existe. En Railway no hay .env:
 * las variables llegan del panel y esto no hace nada.
 */
export function loadDotEnvFile(path = ".env"): void {
  try {
    process.loadEnvFile(path);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}

/** process.loadEnvFile existe desde Node 20.12. */
export function checkNodeVersion(version = process.versions.node): string | null {
  const [major = 0, minor = 0] = version.split(".").map(Number);
  if (major > 20 || (major === 20 && minor >= 12)) return null;
  return `Este proyecto necesita Node.js 20.12 o más nuevo y tienes ${version}. Instala la versión LTS desde https://nodejs.org y vuelve a abrir la terminal.`;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Configuración inválida:\n${detail}`);
  }
  return parsed.data;
}
