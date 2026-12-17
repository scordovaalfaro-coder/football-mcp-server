/**
 * CONTRATO entre services/ y tools/.
 *
 * Estos son los datos YA NORMALIZADOS que services/ devuelve a las herramientas,
 * no el JSON crudo de API-Football. Las herramientas solo dependen de estos tipos.
 *
 * Regla: nadie cambia un nombre o un campo de este archivo sin avisar a Bryan,
 * porque rompe tools/. Agregar campos opcionales nuevos sí es seguro.
 *
 * Los schemas de las respuestas crudas están en ./apiFootball.ts.
 */
import { z } from "zod";

/** Códigos de estado de API-Football (fixture.status.short) */
export const LIVE_STATUSES = ["1H", "HT", "2H", "ET", "BT", "P", "SUSP", "INT", "LIVE"] as const;
export const FINISHED_STATUSES = ["FT", "AET", "PEN"] as const;
export const isLive = (short: string) => (LIVE_STATUSES as readonly string[]).includes(short);
export const isFinished = (short: string) => (FINISHED_STATUSES as readonly string[]).includes(short);

export const TeamRefSchema = z.object({
  id: z.number().int(),
  name: z.string(),
});
export type TeamRef = z.infer<typeof TeamRefSchema>;

export const TeamSchema = TeamRefSchema.extend({
  country: z.string().nullable(),
  founded: z.number().int().nullable(),
  logo: z.string().nullable(),
  venue: z.string().nullable(),
});
export type Team = z.infer<typeof TeamSchema>;

export const LeagueSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  /** "League" o "Cup" */
  type: z.string(),
  country: z.string().nullable(),
  logo: z.string().nullable(),
  /** Año de la temporada marcada como actual por la API, si existe */
  currentSeason: z.number().int().nullable(),
});
export type League = z.infer<typeof LeagueSchema>;

export const MatchEventSchema = z.object({
  minute: z.number().int(),
  extraMinute: z.number().int().nullable(),
  team: TeamRefSchema,
  player: z.string().nullable(),
  /** En goles, quien asistió. En cambios ("subst"): player es el que SALE y assist el que ENTRA */
  assist: z.string().nullable(),
  /** Tal como lo da la API: "Goal", "Card", "subst" (en minúscula) o "Var" */
  type: z.string(),
  /** p. ej. "Normal Goal", "Own Goal", "Penalty", "Missed Penalty", "Yellow Card", "Red Card", "Substitution 1" */
  detail: z.string(),
  /** Texto extra de la API, p. ej. "Foul" o "Penalty confirmed". null si no hay */
  comments: z.string().nullable(),
});
export type MatchEvent = z.infer<typeof MatchEventSchema>;

export const MatchSchema = z.object({
  id: z.number().int(),
  /** ISO 8601 con zona horaria, tal como lo da la API */
  date: z.string(),
  status: z.object({
    /** Código corto: NS, 1H, HT, 2H, FT, PST... */
    short: z.string(),
    long: z.string(),
    elapsed: z.number().int().nullable(),
  }),
  league: z.object({
    id: z.number().int(),
    name: z.string(),
    country: z.string().nullable(),
    season: z.number().int(),
    round: z.string().nullable(),
  }),
  venue: z.string().nullable(),
  home: TeamRefSchema,
  away: TeamRefSchema,
  goals: z.object({
    home: z.number().int().nullable(),
    away: z.number().int().nullable(),
  }),
  /** Goles al descanso (score.halftime de la API). null mientras no termine el primer tiempo */
  halftime: z.object({
    home: z.number().int().nullable(),
    away: z.number().int().nullable(),
  }),
  /**
   * Marcador a los 90 minutos (score.fulltime). Igual a goals salvo con prórroga o penales
   * (AET, PEN), donde goals suma la prórroga. null mientras no termine.
   */
  fulltime: z.object({
    home: z.number().int().nullable(),
    away: z.number().int().nullable(),
  }),
  /** Tanda de penales (score.penalty). null si no hubo */
  penalty: z.object({
    home: z.number().int().nullable(),
    away: z.number().int().nullable(),
  }),
  /** Solo se llena cuando la API los incluye (p. ej. partidos en vivo). Si no, [] */
  events: z.array(MatchEventSchema),
});
export type Match = z.infer<typeof MatchSchema>;

export const StandingRowSchema = z.object({
  rank: z.number().int(),
  team: TeamRefSchema,
  points: z.number().int(),
  played: z.number().int(),
  win: z.number().int(),
  draw: z.number().int(),
  lose: z.number().int(),
  goalsFor: z.number().int(),
  goalsAgainst: z.number().int(),
  goalsDiff: z.number().int(),
  /** Últimos resultados, p. ej. "WWDLW" */
  form: z.string().nullable(),
  /** Nombre del grupo en copas o "Regular Season" en ligas */
  group: z.string().nullable(),
  description: z.string().nullable(),
});
export type StandingRow = z.infer<typeof StandingRowSchema>;

export const StandingsSchema = z.object({
  league: z.object({ id: z.number().int(), name: z.string(), season: z.number().int() }),
  /** Una tabla por grupo. Las ligas normales tienen una sola. */
  tables: z.array(z.array(StandingRowSchema)),
});
export type Standings = z.infer<typeof StandingsSchema>;

export const TeamStatsSchema = z.object({
  team: TeamRefSchema,
  league: z.object({ id: z.number().int(), name: z.string(), season: z.number().int() }),
  form: z.string().nullable(),
  played: z.number().int(),
  wins: z.number().int(),
  draws: z.number().int(),
  losses: z.number().int(),
  goalsFor: z.number().int(),
  goalsAgainst: z.number().int(),
  cleanSheets: z.number().int(),
  failedToScore: z.number().int(),
});
export type TeamStats = z.infer<typeof TeamStatsSchema>;

export const PlayerStatsSchema = z.object({
  player: z.object({
    id: z.number().int(),
    name: z.string(),
    age: z.number().int().nullable(),
    nationality: z.string().nullable(),
    position: z.string().nullable(),
  }),
  team: TeamRefSchema,
  league: z.object({ id: z.number().int(), name: z.string(), season: z.number().int() }),
  appearances: z.number().int(),
  minutes: z.number().int(),
  goals: z.number().int(),
  assists: z.number().int(),
  /** Nota media como texto, p. ej. "7.12" (la API la da así) */
  rating: z.string().nullable(),
});
export type PlayerStats = z.infer<typeof PlayerStatsSchema>;

// ---------------------------------------------------------------------------
// Versión 2: lo que pide el aviso de Workana (alineaciones, estadísticas en vivo,
// eventos, H2H, forma reciente, lesionados y sancionados).
// Implementación real: services/apiFootballExtras.ts (Argon). Ver docs/09-contrato-v2.md.
// ---------------------------------------------------------------------------

export const LineupPlayerSchema = z.object({
  id: z.number().int().nullable(),
  name: z.string(),
  number: z.number().int().nullable(),
  /** "G", "D", "M" o "F", tal como lo da la API */
  position: z.string().nullable(),
  /** Posición en el dibujo, "fila:columna", p. ej. "2:3". null en suplentes */
  grid: z.string().nullable(),
});
export type LineupPlayer = z.infer<typeof LineupPlayerSchema>;

export const LineupSchema = z.object({
  team: TeamRefSchema,
  /** p. ej. "4-3-3". null si la API todavía no lo publica */
  formation: z.string().nullable(),
  coach: z.string().nullable(),
  startXI: z.array(LineupPlayerSchema),
  substitutes: z.array(LineupPlayerSchema),
});
export type Lineup = z.infer<typeof LineupSchema>;

/** Estadísticas de UN equipo en UN partido. null = la API no da ese dato. */
export const TeamMatchStatsSchema = z.object({
  team: TeamRefSchema,
  shotsOnGoal: z.number().nullable(),
  shotsOffGoal: z.number().nullable(),
  totalShots: z.number().nullable(),
  blockedShots: z.number().nullable(),
  shotsInsideBox: z.number().nullable(),
  shotsOutsideBox: z.number().nullable(),
  fouls: z.number().nullable(),
  corners: z.number().nullable(),
  offsides: z.number().nullable(),
  /** Porcentaje como número: "55%" -> 55 */
  possession: z.number().nullable(),
  yellowCards: z.number().nullable(),
  redCards: z.number().nullable(),
  saves: z.number().nullable(),
  passes: z.number().nullable(),
  passesAccurate: z.number().nullable(),
  /** Porcentaje como número: "81%" -> 81 */
  passAccuracy: z.number().nullable(),
  /** Goles esperados (xG): "1.37" -> 1.37. null si la API no lo da para ese partido */
  expectedGoals: z.number().nullable(),
});
export type TeamMatchStats = z.infer<typeof TeamMatchStatsSchema>;

/**
 * Centro del partido: datos del partido + alineaciones + estadísticas.
 * Los eventos van en match.events (lista completa).
 * lineups y statistics quedan en [] si la API todavía no los tiene.
 */
export const MatchDetailsSchema = MatchSchema.extend({
  lineups: z.array(LineupSchema),
  statistics: z.array(TeamMatchStatsSchema),
});
export type MatchDetails = z.infer<typeof MatchDetailsSchema>;

export const AbsenceSchema = z.object({
  player: z.object({ id: z.number().int(), name: z.string() }),
  team: TeamRefSchema,
  /** "out": no juega ("Missing Fixture"). "doubtful": en duda ("Questionable") */
  status: z.enum(["out", "doubtful"]),
  /** "suspension": sanción o acumulación de tarjetas. "injury": lesión o enfermedad. "other": el resto */
  kind: z.enum(["injury", "suspension", "other"]),
  /** Texto original de la API, p. ej. "Knee Injury", "Red Card", "Yellow Cards" */
  reason: z.string().nullable(),
  /** Partido al que se refiere la baja */
  fixture: z.object({ id: z.number().int(), date: z.string() }).nullable(),
});
export type Absence = z.infer<typeof AbsenceSchema>;
