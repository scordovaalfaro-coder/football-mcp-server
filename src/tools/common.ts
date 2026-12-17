import { z } from "zod";
import { seasonFor } from "../config/leagues.js";

export const readOnly = { readOnlyHint: true, openWorldHint: true } as const;

export const id = (what: string) =>
  z
    .number()
    .int()
    .positive()
    .describe(`Id ${what.startsWith("el ") ? `del ${what.slice(3)}` : `de ${what}`} en API-Football`);
export const fixtureId = z.number().int().positive().describe("Id del partido (sale de get_fixtures o get_live_matches)");
export const season = z.number().int().min(2000).max(2100).describe("Año en que empieza la temporada, p. ej. 2026");
// Una fecha o zona horaria que la API rechaza igual gasta una petición: se validan aquí.
const isRealDate = (v: string) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const isTimeZone = (v: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: v });
    return true;
  } catch {
    return false;
  }
};

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato YYYY-MM-DD")
  .refine(isRealDate, "Esa fecha no existe");
export const timezone = z
  .string()
  .refine(isTimeZone, "Zona horaria IANA no válida, p. ej. America/Lima")
  .optional()
  .describe("Zona horaria IANA para las horas, p. ej. America/Lima. Por defecto UTC");
export const optionalSeason = season
  .optional()
  .describe("Año en que empieza la temporada. Si falta y la liga está en list_leagues, se calcula sola");

export interface ToolContext {
  /** Fecha actual; se puede fijar en tests */
  now: () => Date;
}

export const todayOf = (ctx: ToolContext) => ctx.now().toISOString().slice(0, 10);

/** La temporada indicada, o la que corresponde a la liga en esa fecha si es una liga conocida. */
export function resolveSeason(leagueId: number | undefined, given: number | undefined, date: string): number | undefined {
  if (given !== undefined) return given;
  if (leagueId === undefined) return undefined;
  return seasonFor(leagueId, date) ?? undefined;
}

export const NEED_SEASON = "Indica season: esa liga no está en list_leagues y no se puede calcular la temporada.";
