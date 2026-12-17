/**
 * Cliente real de API-Football v3 que cumple la interfaz FootballService.
 *
 * Origen: el núcleo (request con caché, lectura de "errors" y de los headers de cuota,
 * gancho para Astra) y el mapeo de campos vienen de footballApiClient.ts de Gemini (Argon 4).
 * Claude lo corrigió y terminó: devuelve los tipos de schemas/index.ts, lanza ApiFootballError,
 * valida con schemas/apiFootball.ts, agrega timeout, cuota por minuto y respaldo con caché vencida.
 */
import type { z } from "zod";
import {
  EnvelopeSchema,
  RawFixtureItem,
  RawLeagueItem,
  RawPlayerItem,
  RawStandingsItem,
  RawTeamItem,
  RawTeamStats,
} from "../schemas/apiFootball.js";
import type { League, Match, PlayerStats, Standings, Team, TeamStats } from "../schemas/index.js";
import { createExtraMethods } from "./apiFootballExtras.js";
import { TtlCache, TTL } from "./cache.js";
import type { ApiFootballErrorCode, FootballService } from "./types.js";
import { ApiFootballError } from "./types.js";

/**
 * Gancho para ChatGPT Astra (middleware/rateLimit.ts): control de cuota y reintentos
 * hacia API-Football sin tocar este archivo. Idea de Gemini.
 */
export interface ExternalRequestInterceptor {
  onBeforeRequest?: (endpoint: string) => Promise<void> | void;
  executeWithRetry?: <T>(fn: () => Promise<T>, endpoint: string) => Promise<T>;
}

/**
 * Cuota leída de los headers de cada respuesta:
 *  x-ratelimit-requests-limit / -remaining -> por día (se reinicia a las 00:00 UTC)
 *  X-RateLimit-Limit / X-RateLimit-Remaining -> por minuto
 */
export interface QuotaStatus {
  requestsRemainingDay: number | null;
  requestsLimitDay: number | null;
  requestsRemainingMinute: number | null;
  requestsLimitMinute: number | null;
  lastUpdated: string | null;
}

export interface ApiFootballConfig {
  apiKey: string;
  baseUrl: string;
  timeoutMs?: number;
  interceptor?: ExternalRequestInterceptor;
  /** Para pruebas: permite inyectar un fetch falso */
  fetchImpl?: typeof fetch;
}

export type Params = Record<string, string | number | undefined>;

/** Tiempo de vida fijo, o calculado a partir de la respuesta (p. ej. según el estado del partido). */
export type TtlSpec = number | ((response: unknown) => number);

/** Si la función de TTL falla o da algo raro, la respuesta igual se entrega y se guarda 60 s. */
const FALLBACK_TTL = 60;
export function resolveTtl(ttl: TtlSpec, response: unknown): number {
  if (typeof ttl === "number") return ttl;
  try {
    const seconds = ttl(response);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds : FALLBACK_TTL;
  } catch {
    return FALLBACK_TTL;
  }
}

/**
 * Lo que services/apiFootballExtras.ts (Argon) recibe para implementar los métodos de la
 * versión 2 sin tocar este archivo: la petición con caché, cuota y reintentos, el validador
 * de listas y el mapeo de partidos.
 */
export interface ApiFootballCore {
  request(endpoint: string, params: Params, ttl: TtlSpec): Promise<unknown>;
  parseItems<S extends z.ZodType>(schema: S, response: unknown, endpoint: string): z.infer<S>[];
  toMatch(item: z.infer<typeof RawFixtureItem>): Match;
}

/**
 * Traduce el campo "errors" de la API a un código nuestro.
 * Las claves (token, requests, rateLimit, plan) NO están confirmadas con la documentación;
 * por eso también se mira el texto del mensaje. Confirmar con respuestas reales.
 */
function classifyApiErrors(errors: unknown): { code: ApiFootballErrorCode; message: string } {
  const entries: [string, string][] = Array.isArray(errors)
    ? errors.map((e, i) => [String(i), String(e)])
    : Object.entries(errors as Record<string, unknown>).map(([k, v]) => [k, String(v)]);
  const message = entries.map(([k, v]) => `${k}: ${v}`).join("; ");
  const keys = entries.map(([k]) => k.toLowerCase());
  const text = message.toLowerCase();
  // Primero las claves, que son más fiables; después el texto.
  if (keys.includes("token")) return { code: "AUTH", message };
  if (keys.includes("plan")) return { code: "PLAN_LIMIT", message };
  if (keys.includes("requests") || keys.includes("ratelimit")) return { code: "RATE_LIMIT", message };
  if (text.includes("api key") || text.includes("subscription")) return { code: "AUTH", message };
  if (text.includes("free plan")) return { code: "PLAN_LIMIT", message };
  if (text.includes("request limit") || text.includes("too many requests")) return { code: "RATE_LIMIT", message };
  return { code: "BAD_REQUEST", message };
}

function codeForHttpStatus(status: number): ApiFootballErrorCode {
  if (status === 401 || status === 403) return "AUTH";
  if (status === 429) return "RATE_LIMIT";
  if (status >= 400 && status < 500) return "BAD_REQUEST";
  return "UPSTREAM";
}

function parseItems<S extends z.ZodType>(schema: S, response: unknown, endpoint: string): z.infer<S>[] {
  const list = Array.isArray(response) ? response : [];
  return list.map((item) => {
    const parsed = schema.safeParse(item);
    if (!parsed.success) {
      // El detalle del validador queda en cause (para depurar), no en el mensaje que ve Claude.
      throw new ApiFootballError("UPSTREAM", `Respuesta inesperada de ${endpoint}`, parsed.error);
    }
    return parsed.data;
  });
}

const n = (v: number | null | undefined) => v ?? 0;

function toMatch(item: z.infer<typeof RawFixtureItem>): Match {
  return {
    id: item.fixture.id,
    date: item.fixture.date,
    status: { short: item.fixture.status.short, long: item.fixture.status.long, elapsed: item.fixture.status.elapsed ?? null },
    league: {
      id: item.league.id,
      name: item.league.name,
      country: item.league.country ?? null,
      season: item.league.season,
      round: item.league.round ?? null,
    },
    venue: item.fixture.venue?.name ?? null,
    home: { id: item.teams.home.id, name: item.teams.home.name },
    away: { id: item.teams.away.id, name: item.teams.away.name },
    goals: { home: item.goals.home ?? null, away: item.goals.away ?? null },
    halftime: { home: item.score?.halftime?.home ?? null, away: item.score?.halftime?.away ?? null },
    fulltime: { home: item.score?.fulltime?.home ?? null, away: item.score?.fulltime?.away ?? null },
    penalty: { home: item.score?.penalty?.home ?? null, away: item.score?.penalty?.away ?? null },
    events: (item.events ?? []).map((e) => ({
      minute: n(e.time.elapsed),
      extraMinute: e.time.extra ?? null,
      team: { id: e.team.id, name: e.team.name },
      player: e.player?.name ?? null,
      assist: e.assist?.name ?? null,
      type: e.type,
      detail: e.detail ?? "",
      comments: e.comments ?? null,
    })),
  };
}

export function createApiFootballService(config: ApiFootballConfig): FootballService & { getQuotaStatus(): QuotaStatus } {
  const cache = new TtlCache();
  // Si llegan dos consultas iguales a la vez, comparten una sola petición a la API.
  const inflight = new Map<string, Promise<unknown>>();
  const doFetch = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? 10_000;
  const quota: QuotaStatus = {
    requestsRemainingDay: null,
    requestsLimitDay: null,
    requestsRemainingMinute: null,
    requestsLimitMinute: null,
    lastUpdated: null,
  };
  const readHeader = (res: Response, name: string, target: keyof Omit<QuotaStatus, "lastUpdated">) => {
    const value = res.headers.get(name);
    if (value !== null && !Number.isNaN(Number(value))) quota[target] = Number(value);
  };

  async function request(endpoint: string, params: Params, ttl: TtlSpec): Promise<unknown> {
    const query = new URLSearchParams();
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== "")
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([k, v]) => query.append(k, String(v)));
    const qs = query.toString();
    const cacheKey = `${endpoint}?${qs}`;

    const cached = cache.get<unknown>(cacheKey);
    if (cached !== undefined) return cached;
    const pending = inflight.get(cacheKey);
    if (pending) return pending;

    const perform = async (): Promise<unknown> => {
      let res: Response;
      try {
        res = await doFetch(`${config.baseUrl}${endpoint}${qs ? `?${qs}` : ""}`, {
          headers: { "x-apisports-key": config.apiKey, Accept: "application/json" },
          // Una redirección llevaría la clave a otra dirección: mejor fallar.
          redirect: "error",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        throw new ApiFootballError("UPSTREAM", `Sin respuesta de ${endpoint} (red o timeout de ${timeoutMs} ms)`, err);
      }

      readHeader(res, "x-ratelimit-requests-remaining", "requestsRemainingDay");
      readHeader(res, "x-ratelimit-requests-limit", "requestsLimitDay");
      readHeader(res, "x-ratelimit-remaining", "requestsRemainingMinute");
      readHeader(res, "x-ratelimit-limit", "requestsLimitMinute");
      quota.lastUpdated = new Date().toISOString();

      if (!res.ok) throw new ApiFootballError(codeForHttpStatus(res.status), `HTTP ${res.status} en ${endpoint}`);

      let body: unknown;
      try {
        body = await res.json();
      } catch (err) {
        throw new ApiFootballError("UPSTREAM", `${endpoint} no devolvió JSON`, err);
      }
      const envelope = EnvelopeSchema.safeParse(body);
      if (!envelope.success) throw new ApiFootballError("UPSTREAM", `Respuesta sin el formato esperado en ${endpoint}`);

      // La API responde 200 aunque haya error: hay que mirar "errors".
      const errors = envelope.data.errors;
      const hasErrors = Array.isArray(errors) ? errors.length > 0 : errors !== undefined && Object.keys(errors).length > 0;
      if (hasErrors) {
        const { code, message } = classifyApiErrors(errors);
        throw new ApiFootballError(code, message);
      }
      return envelope.data.response;
    };

    const run = async (): Promise<unknown> => {
      let response: unknown;
      try {
        await config.interceptor?.onBeforeRequest?.(endpoint);
        response = config.interceptor?.executeWithRetry
          ? await config.interceptor.executeWithRetry(perform, endpoint)
          : await perform();
      } catch (err) {
        // Sin cuota o con la API caída, mejor un dato algo viejo que nada.
        const stale = cache.getStale<unknown>(cacheKey);
        if (stale && err instanceof ApiFootballError && (err.code === "RATE_LIMIT" || err.code === "UPSTREAM")) {
          console.warn(`[api-football] ${err.code} en ${endpoint}; se usa caché de hace ${stale.ageSeconds} s`);
          return stale.value;
        }
        throw err;
      }
      cache.set(cacheKey, response, resolveTtl(ttl, response));
      return response;
    };

    const promise = run().finally(() => inflight.delete(cacheKey));
    inflight.set(cacheKey, promise);
    return promise;
  }

  return {
    getQuotaStatus: () => ({ ...quota }),
    ...createExtraMethods({ request, parseItems, toMatch }),

    async searchTeams({ name, country }): Promise<Team[]> {
      const items = parseItems(RawTeamItem, await request("/teams", { search: name, country }, TTL.SEARCH), "/teams");
      return items.map((i) => ({
        id: i.team.id,
        name: i.team.name,
        country: i.team.country ?? null,
        founded: i.team.founded ?? null,
        logo: i.team.logo ?? null,
        venue: i.venue?.name ?? null,
      }));
    },

    async searchLeagues({ name, country }): Promise<League[]> {
      // /leagues usa "search" para texto libre y "country" para el país.
      const items = parseItems(RawLeagueItem, await request("/leagues", { search: name, country }, TTL.SEARCH), "/leagues");
      return items.map((i) => ({
        id: i.league.id,
        name: i.league.name,
        type: i.league.type,
        country: i.country?.name ?? null,
        logo: i.league.logo ?? null,
        currentSeason: i.seasons?.find((s) => s.current)?.year ?? null,
      }));
    },

    async getLiveMatches({ leagueId }): Promise<Match[]> {
      // Siempre live=all y se filtra aquí: todas las consultas en vivo comparten una sola
      // petición en caché, y se evita un reporte (sin confirmar) de que la API rechaza un id suelto.
      const raw = await request("/fixtures", { live: "all" }, TTL.LIVE);
      const matches = parseItems(RawFixtureItem, raw, "/fixtures").map(toMatch);
      return leagueId ? matches.filter((m) => m.league.id === leagueId) : matches;
    },

    async getFixtures({ date, from, to, leagueId, teamId, season, timezone }): Promise<Match[]> {
      const raw = await request(
        "/fixtures",
        { date, from, to, league: leagueId, team: teamId, season, timezone },
        TTL.FIXTURES,
      );
      return parseItems(RawFixtureItem, raw, "/fixtures").map(toMatch);
    },

    async getStandings({ leagueId, season }): Promise<Standings | null> {
      const items = parseItems(RawStandingsItem, await request("/standings", { league: leagueId, season }, TTL.STANDINGS), "/standings");
      const league = items[0]?.league;
      if (!league) return null;
      return {
        league: { id: league.id, name: league.name, season: league.season },
        tables: league.standings.map((group) =>
          group.map((r) => ({
            rank: r.rank,
            team: { id: r.team.id, name: r.team.name },
            points: r.points,
            played: r.all.played,
            win: r.all.win,
            draw: r.all.draw,
            lose: r.all.lose,
            goalsFor: r.all.goals.for,
            goalsAgainst: r.all.goals.against,
            goalsDiff: r.goalsDiff,
            form: r.form ?? null,
            group: r.group ?? null,
            description: r.description ?? null,
          })),
        ),
      };
    },

    async getTeamStats({ teamId, leagueId, season }): Promise<TeamStats | null> {
      // Este endpoint devuelve un objeto, no una lista.
      const raw = await request("/teams/statistics", { team: teamId, league: leagueId, season }, TTL.TEAM_STATS);
      if (!raw || Array.isArray(raw)) return null;
      const s = parseItems(RawTeamStats, [raw], "/teams/statistics")[0]!;
      return {
        team: { id: s.team.id, name: s.team.name },
        league: { id: s.league.id, name: s.league.name, season: s.league.season },
        form: s.form ?? null,
        played: n(s.fixtures.played.total),
        wins: n(s.fixtures.wins.total),
        draws: n(s.fixtures.draws.total),
        losses: n(s.fixtures.loses.total),
        goalsFor: n(s.goals.for.total.total),
        goalsAgainst: n(s.goals.against.total.total),
        cleanSheets: n(s.clean_sheet.total),
        failedToScore: n(s.failed_to_score.total),
      };
    },

    async getPlayerStats({ season, playerId, teamId, leagueId, search }): Promise<PlayerStats[]> {
      // Solo la primera página (la API pagina de a 20).
      const raw = await request("/players", { season, id: playerId, team: teamId, league: leagueId, search }, TTL.PLAYERS);
      return parseItems(RawPlayerItem, raw, "/players").flatMap((item) => {
        const stat = item.statistics.find((s) => !leagueId || s.league.id === leagueId) ?? item.statistics[0];
        if (!stat) return [];
        return [
          {
            player: {
              id: item.player.id,
              name: item.player.name,
              age: item.player.age ?? null,
              nationality: item.player.nationality ?? null,
              position: stat.games.position ?? null,
            },
            team: { id: stat.team.id, name: stat.team.name },
            league: { id: stat.league.id, name: stat.league.name, season: stat.league.season },
            appearances: n(stat.games.appearences),
            minutes: n(stat.games.minutes),
            goals: n(stat.goals.total),
            assists: n(stat.goals.assists),
            rating: stat.games.rating ?? null,
          },
        ];
      });
    },
  };
}
