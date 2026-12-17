/**
 * Servicio de PRUEBA con datos inventados. Lo escribió Claude para poder probar las
 * herramientas en MCP Inspector antes de que exista el cliente real. No gasta peticiones.
 * Los datos son de ejemplo, no reales. Gemini puede conservarlo o reemplazarlo por
 * respuestas grabadas de la API.
 */
import type { Absence, League, Lineup, Match, MatchDetails, PlayerStats, Standings, Team, TeamMatchStats, TeamStats } from "../schemas/index.js";
import type { FootballService } from "./types.js";

const alianza = { id: 2539, name: "Alianza Lima" };
const universitario = { id: 2553, name: "Universitario" };
const cristal = { id: 2550, name: "Sporting Cristal" };

const teams: Team[] = [
  { ...alianza, country: "Peru", founded: 1901, logo: null, venue: "Estadio Alejandro Villanueva" },
  { ...universitario, country: "Peru", founded: 1924, logo: null, venue: "Estadio Monumental" },
  { ...cristal, country: "Peru", founded: 1955, logo: null, venue: "Estadio Alberto Gallardo" },
];

const liga1 = { id: 281, name: "Primera División", country: "Peru", season: 2026 };

const leagues: League[] = [
  { id: liga1.id, name: liga1.name, type: "League", country: "Peru", logo: null, currentSeason: 2026 },
  { id: 13, name: "CONMEBOL Libertadores", type: "Cup", country: "World", logo: null, currentSeason: 2026 },
];

const matches: Match[] = [
  {
    id: 900001,
    date: "2026-10-19T20:00:00+00:00",
    status: { short: "2H", long: "Second Half", elapsed: 67 },
    league: { ...liga1, round: "Clausura - 14" },
    venue: "Estadio Alejandro Villanueva",
    home: alianza,
    away: universitario,
    goals: { home: 1, away: 1 },
    halftime: { home: 1, away: 0 },
    fulltime: { home: null, away: null },
    penalty: { home: null, away: null },
    events: [
      { minute: 23, extraMinute: null, team: alianza, player: "Jugador A", assist: "Jugador D", type: "Goal", detail: "Normal Goal", comments: null },
      { minute: 41, extraMinute: null, team: universitario, player: "Jugador B", assist: null, type: "Card", detail: "Yellow Card", comments: "Foul" },
      { minute: 46, extraMinute: null, team: alianza, player: "Jugador E", assist: "Jugador F", type: "subst", detail: "Substitution 1", comments: null },
      { minute: 58, extraMinute: null, team: universitario, player: "Jugador C", assist: null, type: "Goal", detail: "Penalty", comments: null },
      { minute: 64, extraMinute: null, team: alianza, player: "Jugador G", assist: null, type: "Card", detail: "Red Card", comments: "Violent conduct" },
    ],
  },
  {
    id: 900002,
    date: "2026-10-22T01:30:00+00:00",
    status: { short: "NS", long: "Not Started", elapsed: null },
    league: { ...liga1, round: "Clausura - 15" },
    venue: "Estadio Alberto Gallardo",
    home: cristal,
    away: alianza,
    goals: { home: null, away: null },
    halftime: { home: null, away: null },
    fulltime: { home: null, away: null },
    penalty: { home: null, away: null },
    events: [],
  },
];

/** Partidos ya jugados, del más reciente al más antiguo, para H2H y forma reciente */
const finished = (id: number, date: string, home: typeof alianza, away: typeof alianza, gh: number, ga: number, hh: number, ha: number): Match => ({
  id,
  date,
  status: { short: "FT", long: "Match Finished", elapsed: 90 },
  league: { ...liga1, round: null },
  venue: null,
  home,
  away,
  goals: { home: gh, away: ga },
  halftime: { home: hh, away: ha },
  fulltime: { home: gh, away: ga },
  penalty: { home: null, away: null },
  events: [],
});

const history: Match[] = [
  finished(800005, "2026-10-12T20:00:00+00:00", cristal, alianza, 0, 2, 0, 1),
  finished(800004, "2026-10-05T20:00:00+00:00", alianza, universitario, 2, 2, 1, 1),
  finished(800003, "2026-09-28T20:00:00+00:00", alianza, cristal, 3, 1, 2, 0),
  finished(800002, "2026-09-21T20:00:00+00:00", universitario, alianza, 1, 0, 0, 0),
  finished(800001, "2026-09-14T20:00:00+00:00", alianza, universitario, 1, 0, 0, 0),
];

const player = (id: number, name: string, number: number, position: string, grid: string | null) => ({ id, name, number, position, grid });

const lineups: Lineup[] = [
  {
    team: alianza,
    formation: "4-3-3",
    coach: "DT de ejemplo A",
    startXI: [player(70010, "Portero A", 1, "G", "1:1"), player(70001, "Jugador A", 9, "F", "4:2")],
    substitutes: [player(70011, "Jugador F", 18, "M", null)],
  },
  {
    team: universitario,
    formation: "4-2-3-1",
    coach: "DT de ejemplo B",
    startXI: [player(70020, "Portero B", 1, "G", "1:1"), player(70021, "Jugador C", 10, "M", "4:2")],
    substitutes: [],
  },
];

// Cada equipo tiene sus propios números y las tarjetas cuadran con los eventos del partido.
const teamStats = (
  team: typeof alianza,
  possession: number,
  shots: number,
  onGoal: number,
  xg: number | null,
  extra: Pick<TeamMatchStats, "fouls" | "corners" | "offsides" | "yellowCards" | "redCards" | "saves" | "passes" | "passesAccurate" | "passAccuracy">,
): TeamMatchStats => ({
  team,
  shotsOnGoal: onGoal,
  shotsOffGoal: shots - onGoal - 1,
  totalShots: shots,
  blockedShots: 1,
  shotsInsideBox: shots - 2,
  shotsOutsideBox: 2,
  possession,
  ...extra,
  expectedGoals: xg,
});

const details: Record<number, MatchDetails> = {
  900001: { ...matches[0]!, lineups, statistics: [
      teamStats(alianza, 55, 9, 4, 1.21, { fouls: 12, corners: 5, offsides: 2, yellowCards: 0, redCards: 1, saves: 1, passes: 342, passesAccurate: 287, passAccuracy: 84 }),
      teamStats(universitario, 45, 6, 2, 0.87, { fouls: 10, corners: 3, offsides: 1, yellowCards: 1, redCards: 0, saves: 3, passes: 268, passesAccurate: 206, passAccuracy: 77 }),
    ],
  },
  900002: { ...matches[1]!, lineups: [], statistics: [] },
};

const absences: Absence[] = [
  { player: { id: 70030, name: "Jugador H" }, team: alianza, status: "out", kind: "injury", reason: "Knee Injury", fixture: { id: 900002, date: matches[1]!.date } },
  { player: { id: 70031, name: "Jugador G" }, team: alianza, status: "out", kind: "suspension", reason: "Red Card", fixture: { id: 900002, date: matches[1]!.date } },
  { player: { id: 70032, name: "Jugador I" }, team: cristal, status: "doubtful", kind: "injury", reason: "Muscle Injury", fixture: { id: 900002, date: matches[1]!.date } },
  // Reporte viejo: con teamId la herramienta solo debe mostrar el partido más reciente
  { player: { id: 70033, name: "Jugador J" }, team: alianza, status: "out", kind: "injury", reason: "Ankle Injury", fixture: { id: 800005, date: "2026-10-12T20:00:00+00:00" } },
];

const row = (rank: number, team: Team, w: number, d: number, l: number, gf: number, ga: number, form: string) => ({
  rank,
  team: { id: team.id, name: team.name },
  points: w * 3 + d,
  played: w + d + l,
  win: w,
  draw: d,
  lose: l,
  goalsFor: gf,
  goalsAgainst: ga,
  goalsDiff: gf - ga,
  form,
  group: "Clausura",
  description: null,
});

const standings: Standings = {
  league: liga1,
  tables: [[row(1, teams[1]!, 9, 3, 1, 25, 9, "WWDWW"), row(2, teams[0]!, 8, 3, 2, 22, 11, "WDWLW"), row(3, teams[2]!, 7, 4, 2, 24, 13, "DWWDL")]],
};

const players: PlayerStats[] = [
  {
    player: { id: 70001, name: "Jugador A", age: 27, nationality: "Peru", position: "Attacker" },
    team: alianza,
    league: liga1,
    appearances: 13,
    minutes: 1080,
    goals: 9,
    assists: 3,
    rating: "7.31",
  },
];

const matchesText = (s: string) => s.toLowerCase();

export function createMockFootballService(): FootballService {
  return {
    async searchTeams({ name, country }) {
      return teams.filter(
        (t) => matchesText(t.name).includes(matchesText(name)) && (!country || matchesText(t.country ?? "") === matchesText(country)),
      );
    },
    async searchLeagues({ name, country }) {
      return leagues.filter(
        (l) =>
          (!name || matchesText(l.name).includes(matchesText(name))) &&
          (!country || matchesText(l.country ?? "") === matchesText(country)),
      );
    },
    async getLiveMatches({ leagueId }) {
      return matches.filter((m) => ["1H", "HT", "2H", "ET", "P"].includes(m.status.short) && (!leagueId || m.league.id === leagueId));
    },
    async getFixtures({ date, from, to, leagueId, teamId }) {
      return matches.filter((m) => {
        const day = m.date.slice(0, 10);
        if (date && day !== date) return false;
        if (from && day < from) return false;
        if (to && day > to) return false;
        if (leagueId && m.league.id !== leagueId) return false;
        if (teamId && m.home.id !== teamId && m.away.id !== teamId) return false;
        return true;
      });
    },
    async getStandings({ leagueId, season }) {
      return leagueId === liga1.id && season === liga1.season ? standings : null;
    },
    async getTeamStats({ teamId, leagueId, season }): Promise<TeamStats | null> {
      const r = standings.tables[0]!.find((x) => x.team.id === teamId);
      if (!r || leagueId !== liga1.id || season !== liga1.season) return null;
      return {
        team: r.team,
        league: liga1,
        form: r.form,
        played: r.played,
        wins: r.win,
        draws: r.draw,
        losses: r.lose,
        goalsFor: r.goalsFor,
        goalsAgainst: r.goalsAgainst,
        cleanSheets: 5,
        failedToScore: 1,
      };
    },
    async getPlayerStats({ playerId, teamId, search }) {
      return players.filter(
        (p) =>
          (!playerId || p.player.id === playerId) &&
          (!teamId || p.team.id === teamId) &&
          (!search || matchesText(p.player.name).includes(matchesText(search))),
      );
    },
    async getMatchDetails({ fixtureId }) {
      return details[fixtureId] ?? null;
    },
    async getHeadToHead({ teamA, teamB, last }) {
      const ids = [teamA, teamB];
      return history.filter((m) => ids.includes(m.home.id) && ids.includes(m.away.id)).slice(0, last);
    },
    async getRecentMatches({ teamId, last, leagueId }) {
      return history.filter((m) => (m.home.id === teamId || m.away.id === teamId) && (!leagueId || m.league.id === leagueId)).slice(0, last);
    },
    async getInjuries({ fixtureId, teamId, leagueId }) {
      return absences.filter(
        (a) => (!fixtureId || a.fixture?.id === fixtureId) && (!teamId || a.team.id === teamId) && (!leagueId || leagueId === liga1.id),
      );
    },
  };
}
