/**
 * Métodos de la versión 2 contra API-Football v3 real.
 * Implementa getMatchDetails, getHeadToHead, getRecentMatches y getInjuries
 * siguiendo docs/09-contrato-v2.md y usando solo el núcleo ApiFootballCore.
 */
import type { z } from "zod";
import { RawFixtureItem } from "../schemas/apiFootball.js";
import {
  RawFixtureDetailsItem,
  RawInjuryItem,
  type RawLineup,
  type RawLineupPlayerEntry,
  type RawTeamStatistics,
} from "../schemas/apiFootballExtras.js";
import {
  isFinished,
  isLive,
  type Absence,
  type Lineup,
  type LineupPlayer,
  type Match,
  type MatchDetails,
  type TeamMatchStats,
} from "../schemas/index.js";
import type { ApiFootballCore } from "./apiFootballService.js";
import { TTL } from "./cache.js";
import type { FootballService } from "./types.js";

export type ExtraMethods = Pick<
  FootballService,
  "getMatchDetails" | "getHeadToHead" | "getRecentMatches" | "getInjuries"
>;

const SUSPENSION_RE = /suspen|\bcards?\b/i;
const OTHER_ABSENCE_RE = /international|national team|inactive|personal|coach|\brest\b|fitness|loan|family|birth/i;

/**
 * Calcula el TTL de /fixtures?id=... según el estado del partido:
 * en vivo -> 60 s, terminado -> 24 h, resto -> 15 min.
 */
function ttlForMatchDetails(response: unknown): number {
  if (!Array.isArray(response) || response.length === 0) {
    return TTL.MATCH_UPCOMING;
  }
  const parsed = RawFixtureDetailsItem.safeParse(response[0]);
  if (!parsed.success) {
    return TTL.MATCH_UPCOMING;
  }
  const short = parsed.data.fixture.status.short;
  if (isLive(short)) return TTL.MATCH_LIVE;
  if (isFinished(short)) return TTL.MATCH_FINISHED;
  return TTL.MATCH_UPCOMING;
}

function toLineupPlayer(entry: z.infer<typeof RawLineupPlayerEntry>): LineupPlayer {
  const p = entry.player;
  return {
    id: p.id ?? null,
    name: p.name,
    number: p.number ?? null,
    position: p.pos ?? null,
    grid: p.grid ?? null,
  };
}

function toLineup(raw: z.infer<typeof RawLineup>): Lineup {
  return {
    team: { id: raw.team.id, name: raw.team.name },
    formation: raw.formation ?? null,
    coach: raw.coach?.name ?? null,
    startXI: (raw.startXI ?? []).map(toLineupPlayer),
    substitutes: (raw.substitutes ?? []).map(toLineupPlayer),
  };
}

/**
 * Convierte un valor estadístico crudo:
 * número -> tal cual; texto -> quita "%" y convierte a número; otro o null -> null.
 */
function parseStatNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const cleaned = value.trim().replace(/%$/, "").trim();
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function toTeamMatchStats(raw: z.infer<typeof RawTeamStatistics>): TeamMatchStats {
  const byType = new Map<string, number | string | null | undefined>();
  for (const item of raw.statistics ?? []) {
    byType.set(item.type.trim().toLowerCase(), item.value);
  }
  const getStat = (typeName: string): number | null =>
    parseStatNumber(byType.get(typeName.toLowerCase()));

  return {
    team: { id: raw.team.id, name: raw.team.name },
    shotsOnGoal: getStat("Shots on Goal"),
    shotsOffGoal: getStat("Shots off Goal"),
    totalShots: getStat("Total Shots"),
    blockedShots: getStat("Blocked Shots"),
    shotsInsideBox: getStat("Shots insidebox"),
    shotsOutsideBox: getStat("Shots outsidebox"),
    fouls: getStat("Fouls"),
    corners: getStat("Corner Kicks"),
    offsides: getStat("Offsides"),
    possession: getStat("Ball Possession"),
    yellowCards: getStat("Yellow Cards"),
    redCards: getStat("Red Cards"),
    saves: getStat("Goalkeeper Saves"),
    passes: getStat("Total passes"),
    passesAccurate: getStat("Passes accurate"),
    passAccuracy: getStat("Passes %"),
    expectedGoals: getStat("expected_goals"),
  };
}

/**
 * Filtra solo partidos terminados (FT, AET, PEN), ordena del más reciente al más antiguo
 * usando Date.parse y recorta a last.
 */
function filterSortAndSliceFinished(matches: Match[], last: number): Match[] {
  return matches
    .filter((m) => isFinished(m.status.short))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, last);
}

function classifyAbsenceKind(reason: string | null): Absence["kind"] {
  if (!reason || reason.trim() === "") return "other";
  if (SUSPENSION_RE.test(reason)) return "suspension";
  if (OTHER_ABSENCE_RE.test(reason)) return "other";
  return "injury";
}

export function createExtraMethods(core: ApiFootballCore): ExtraMethods {
  return {
    async getMatchDetails({ fixtureId, timezone }): Promise<MatchDetails | null> {
      const raw = await core.request(
        "/fixtures",
        { id: fixtureId, timezone },
        ttlForMatchDetails,
      );
      const items = core.parseItems(RawFixtureDetailsItem, raw, "/fixtures");
      const item = items[0];
      if (!item) return null;

      const match = core.toMatch(item);
      return {
        ...match,
        lineups: (item.lineups ?? []).map(toLineup),
        statistics: (item.statistics ?? []).map(toTeamMatchStats),
      };
    },

    async getHeadToHead({ teamA, teamB, last, timezone }): Promise<Match[]> {
      const minId = Math.min(teamA, teamB);
      const maxId = Math.max(teamA, teamB);
      const raw = await core.request(
        "/fixtures/headtohead",
        { h2h: `${minId}-${maxId}`, timezone },
        TTL.HEAD_TO_HEAD,
      );
      const matches = core
        .parseItems(RawFixtureItem, raw, "/fixtures/headtohead")
        .map((item) => core.toMatch(item));
      return filterSortAndSliceFinished(matches, last);
    },

    async getRecentMatches({ teamId, last, leagueId, season, timezone }): Promise<Match[]> {
      const params =
        season !== undefined
          ? { team: teamId, season, league: leagueId, timezone }
          : { team: teamId, last: 20, timezone };
      const raw = await core.request("/fixtures", params, TTL.RECENT_MATCHES);
      const matches = core
        .parseItems(RawFixtureItem, raw, "/fixtures")
        .map((item) => core.toMatch(item));
      return filterSortAndSliceFinished(matches, last);
    },

    async getInjuries({ fixtureId, teamId, leagueId, season, date }): Promise<Absence[]> {
      const params =
        fixtureId !== undefined
          ? { fixture: fixtureId }
          : teamId !== undefined
            ? { team: teamId, season, date }
            : { league: leagueId, season, date };
      const raw = await core.request("/injuries", params, TTL.INJURIES);
      const items = core.parseItems(RawInjuryItem, raw, "/injuries");

      return items.map((item) => {
        const reason = item.player.reason ?? null;
        return {
          player: { id: item.player.id, name: item.player.name },
          team: { id: item.team.id, name: item.team.name },
          status: item.player.type === "Missing Fixture" ? "out" : "doubtful",
          kind: classifyAbsenceKind(reason),
          reason,
          fixture: item.fixture
            ? { id: item.fixture.id, date: item.fixture.date }
            : null,
        };
      });
    },
  };
}
