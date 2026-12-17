/**
 * Schemas Zod de las respuestas CRUDAS de API-Football v3, solo con los campos que usamos.
 * Son "loose": si la API agrega campos, no rompen la validación.
 * Los nombres de campo salen del cliente de Gemini (Argon 4). Falta confirmarlos con
 * respuestas reales grabadas (tarea de tests/).
 */
import { z } from "zod";

const num = z.number().nullable().optional();
const str = z.string().nullable().optional();

export const EnvelopeSchema = z.looseObject({
  get: z.string().optional(),
  errors: z.union([z.array(z.unknown()), z.record(z.string(), z.unknown())]).optional(),
  results: z.number().optional(),
  response: z.unknown(),
});

const RawTeamRef = z.looseObject({ id: z.number(), name: z.string() });

export const RawTeamItem = z.looseObject({
  team: z.looseObject({ id: z.number(), name: z.string(), country: str, founded: num, logo: str }),
  venue: z.looseObject({ name: str }).nullable().optional(),
});

export const RawLeagueItem = z.looseObject({
  league: z.looseObject({ id: z.number(), name: z.string(), type: z.string(), logo: str }),
  country: z.looseObject({ name: str }).nullable().optional(),
  seasons: z.array(z.looseObject({ year: z.number(), current: z.boolean().optional() })).optional(),
});

const RawEvent = z.looseObject({
  time: z.looseObject({ elapsed: num, extra: num }),
  team: RawTeamRef,
  player: z.looseObject({ name: str }).nullable().optional(),
  assist: z.looseObject({ name: str }).nullable().optional(),
  type: z.string(),
  detail: str,
  comments: str,
});

const RawScorePair = z.looseObject({ home: num, away: num }).nullable().optional();

export const RawFixtureItem = z.looseObject({
  fixture: z.looseObject({
    id: z.number(),
    date: z.string(),
    venue: z.looseObject({ name: str }).nullable().optional(),
    status: z.looseObject({ short: z.string(), long: z.string(), elapsed: num }),
  }),
  league: z.looseObject({ id: z.number(), name: z.string(), country: str, season: z.number(), round: str }),
  teams: z.looseObject({ home: RawTeamRef, away: RawTeamRef }),
  goals: z.looseObject({ home: num, away: num }),
  score: z.looseObject({ halftime: RawScorePair, fulltime: RawScorePair, penalty: RawScorePair }).nullable().optional(),
  events: z.array(RawEvent).optional(),
});

const RawStandingRow = z.looseObject({
  rank: z.number(),
  team: RawTeamRef,
  points: z.number(),
  goalsDiff: z.number(),
  group: str,
  form: str,
  description: str,
  all: z.looseObject({
    played: z.number(),
    win: z.number(),
    draw: z.number(),
    lose: z.number(),
    goals: z.looseObject({ for: z.number(), against: z.number() }),
  }),
});

export const RawStandingsItem = z.looseObject({
  league: z.looseObject({
    id: z.number(),
    name: z.string(),
    season: z.number(),
    standings: z.array(z.array(RawStandingRow)),
  }),
});

/** En /teams/statistics varios contadores vienen como { home, away, total }. */
const Split = z.looseObject({ total: num });

export const RawTeamStats = z.looseObject({
  team: RawTeamRef,
  league: z.looseObject({ id: z.number(), name: z.string(), season: z.number() }),
  form: str,
  fixtures: z.looseObject({ played: Split, wins: Split, draws: Split, loses: Split }),
  goals: z.looseObject({
    for: z.looseObject({ total: Split }),
    against: z.looseObject({ total: Split }),
  }),
  clean_sheet: Split,
  failed_to_score: Split,
});

export const RawPlayerItem = z.looseObject({
  player: z.looseObject({ id: z.number(), name: z.string(), age: num, nationality: str }),
  statistics: z.array(
    z.looseObject({
      team: RawTeamRef,
      league: z.looseObject({ id: z.number(), name: z.string(), season: z.number() }),
      // "appearences" está mal escrito en la propia API
      games: z.looseObject({ appearences: num, minutes: num, position: str, rating: str }),
      goals: z.looseObject({ total: num, assists: num }),
    }),
  ),
});
