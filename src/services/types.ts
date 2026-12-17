/**
 * Interfaz que tools/ espera de services/. Es la otra mitad del contrato.
 *
 * Implementación real: ./apiFootballService.ts (base de Gemini, terminada por Claude).
 * Reintentos y límite de peticiones van en middleware/ (ChatGPT Astra), vía ExternalRequestInterceptor.
 */
import type { Absence, League, Match, MatchDetails, PlayerStats, Standings, Team, TeamStats } from "../schemas/index.js";

export interface SearchTeamsParams {
  /** Mínimo 3 caracteres (exigencia de la API) */
  name: string;
  country?: string;
}

export interface SearchLeaguesParams {
  name?: string;
  country?: string;
}

export interface LiveMatchesParams {
  leagueId?: number;
}

export interface FixturesParams {
  /** YYYY-MM-DD. Usar date, o bien from + to */
  date?: string;
  from?: string;
  to?: string;
  leagueId?: number;
  teamId?: number;
  /** Obligatorio para la API cuando se filtra por liga o equipo con from/to */
  season?: number;
  /** IANA, p. ej. "America/Lima". Si no viene, no se envía y la API usa UTC */
  timezone?: string;
}

export interface StandingsParams {
  leagueId: number;
  season: number;
}

export interface TeamStatsParams {
  teamId: number;
  leagueId: number;
  season: number;
}

export interface PlayerStatsParams {
  season: number;
  playerId?: number;
  teamId?: number;
  leagueId?: number;
  /** Búsqueda por nombre (la API exige liga o equipo junto con search) */
  search?: string;
}

// --- Versión 2 (implementa Argon en services/apiFootballExtras.ts) ---

export interface MatchDetailsParams {
  fixtureId: number;
  /** IANA, p. ej. "America/Lima". Si no viene, no se envía y la API usa UTC */
  timezone?: string;
}

export interface HeadToHeadParams {
  teamA: number;
  teamB: number;
  /** Cuántos partidos terminados devolver, del más reciente al más antiguo. 1 a 20 */
  last: number;
  timezone?: string;
}

export interface RecentMatchesParams {
  teamId: number;
  /** Cuántos partidos terminados devolver, del más reciente al más antiguo. 1 a 20 */
  last: number;
  /** Si se indica, solo partidos de esa liga (con su season) */
  leagueId?: number;
  season?: number;
  timezone?: string;
}

/** Combinaciones válidas: fixtureId | teamId + season | leagueId + season (con date opcional) */
export interface InjuriesParams {
  fixtureId?: number;
  teamId?: number;
  leagueId?: number;
  season?: number;
  /** YYYY-MM-DD */
  date?: string;
}

export interface FootballService {
  searchTeams(params: SearchTeamsParams): Promise<Team[]>;
  searchLeagues(params: SearchLeaguesParams): Promise<League[]>;
  getLiveMatches(params: LiveMatchesParams): Promise<Match[]>;
  getFixtures(params: FixturesParams): Promise<Match[]>;
  /** null si la liga o la temporada no tienen tabla */
  getStandings(params: StandingsParams): Promise<Standings | null>;
  /** null si no hay estadísticas para esa combinación */
  getTeamStats(params: TeamStatsParams): Promise<TeamStats | null>;
  getPlayerStats(params: PlayerStatsParams): Promise<PlayerStats[]>;

  // --- Versión 2 ---
  /** Partido con eventos, alineaciones y estadísticas (incluye xG si existe). null si el id no existe */
  getMatchDetails(params: MatchDetailsParams): Promise<MatchDetails | null>;
  /** Enfrentamientos directos TERMINADOS entre dos equipos, del más reciente al más antiguo */
  getHeadToHead(params: HeadToHeadParams): Promise<Match[]>;
  /** Últimos partidos TERMINADOS de un equipo, del más reciente al más antiguo, con halftime */
  getRecentMatches(params: RecentMatchesParams): Promise<Match[]>;
  /** Lesionados, sancionados y dudas. Puede traer al mismo jugador en varios partidos */
  getInjuries(params: InjuriesParams): Promise<Absence[]>;
}

export type ApiFootballErrorCode =
  | "AUTH" // clave inválida o sin suscripción
  | "RATE_LIMIT" // límite diario o por minuto alcanzado
  | "BAD_REQUEST" // parámetros que la API rechaza
  | "PLAN_LIMIT" // el plan no cubre esa temporada o endpoint
  | "UPSTREAM" // caída, timeout o respuesta inesperada de la API
  | "NOT_IMPLEMENTED";

export class ApiFootballError extends Error {
  constructor(
    public readonly code: ApiFootballErrorCode,
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "ApiFootballError";
  }
}
