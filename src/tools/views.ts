/**
 * Cómo se ve cada dato del contrato en el JSON que recibe Claude.
 * Más corto que el contrato: sin logos ni campos internos. prune() quita luego los null.
 */
import type {
  Absence,
  League,
  Lineup,
  LineupPlayer,
  Match,
  MatchEvent,
  PlayerStats,
  Standings,
  Team,
  TeamMatchStats,
  TeamStats,
} from "../schemas/index.js";
import { isLive } from "../schemas/index.js";

const pair = (p: { home: number | null; away: number | null }) => (p.home === null && p.away === null ? null : p);

const beyond90 = (short: string) => short === "AET" || short === "PEN";

export const matchView = (m: Match) => ({
  id: m.id,
  date: m.date,
  status: m.status.short,
  minute: isLive(m.status.short) ? m.status.elapsed : null,
  league: { id: m.league.id, name: m.league.name, season: m.league.season, round: m.league.round },
  home: m.home,
  away: m.away,
  goals: pair(m.goals),
  halftime: pair(m.halftime),
  // Solo con prórroga: goals la incluye y fulltime es el marcador a los 90
  fulltime: beyond90(m.status.short) ? pair(m.fulltime) : null,
  penalty: pair(m.penalty),
  venue: m.venue,
});

const isSubst = (e: MatchEvent) => e.type.toLowerCase() === "subst";

export const eventView = (e: MatchEvent) => ({
  minute: e.minute,
  extra: e.extraMinute,
  team: e.team.name,
  type: e.type,
  detail: e.detail,
  // En los cambios la API pone en player al que sale y en assist al que entra
  ...(isSubst(e) ? { playerOut: e.player, playerIn: e.assist } : { player: e.player, assist: e.assist }),
  comments: e.comments,
});

/** Cada tiro de una tanda de penales llega como "Goal" con comments "Penalty Shootout" */
const isShootout = (e: MatchEvent) => /shootout/i.test(e.comments ?? "");

/**
 * Goles y expulsiones (roja directa o doble amarilla): lo mínimo para un listado en vivo.
 * Sin la tanda de penales ni los penales fallados (llegan como "Goal" / "Missed Penalty").
 */
export const isKeyEvent = (e: MatchEvent) => {
  if (isShootout(e)) return false;
  const type = e.type.toLowerCase();
  if (type === "goal") return !/missed/i.test(e.detail);
  return type === "card" && /red|second yellow/i.test(e.detail);
};

const playerView = (p: LineupPlayer) => ({ number: p.number, name: p.name, pos: p.position, grid: p.grid });

export const lineupView = (l: Lineup) => ({
  team: l.team,
  formation: l.formation,
  coach: l.coach,
  startXI: l.startXI.map(playerView),
  substitutes: l.substitutes.map(playerView),
});

export const matchStatsView = (s: TeamMatchStats) => ({
  team: s.team,
  possession: s.possession,
  shots: {
    total: s.totalShots,
    onGoal: s.shotsOnGoal,
    offGoal: s.shotsOffGoal,
    blocked: s.blockedShots,
    insideBox: s.shotsInsideBox,
    outsideBox: s.shotsOutsideBox,
  },
  xg: s.expectedGoals,
  corners: s.corners,
  fouls: s.fouls,
  offsides: s.offsides,
  yellowCards: s.yellowCards,
  redCards: s.redCards,
  saves: s.saves,
  passes: { total: s.passes, accurate: s.passesAccurate, accuracy: s.passAccuracy },
});

export const absenceView = (a: Absence) => ({
  player: a.player.name,
  playerId: a.player.id,
  team: a.team.name,
  status: a.status,
  kind: a.kind,
  reason: a.reason,
});

export const teamView = (t: Team) => ({ id: t.id, name: t.name, country: t.country, founded: t.founded, venue: t.venue });

export const leagueView = (l: League) => ({ id: l.id, name: l.name, type: l.type, country: l.country, currentSeason: l.currentSeason });

export const standingsView = (s: Standings) => ({
  league: s.league,
  tables: s.tables.map((rows) => ({
    group: rows[0]?.group ?? null,
    rows: rows.map((r) => ({
      rank: r.rank,
      team: r.team,
      points: r.points,
      played: r.played,
      win: r.win,
      draw: r.draw,
      lose: r.lose,
      goalsFor: r.goalsFor,
      goalsAgainst: r.goalsAgainst,
      goalsDiff: r.goalsDiff,
      form: r.form,
      description: r.description,
    })),
  })),
});

export const teamStatsView = (t: TeamStats) => t;

export const playerStatsView = (p: PlayerStats) => ({
  id: p.player.id,
  name: p.player.name,
  age: p.player.age,
  nationality: p.player.nationality,
  position: p.player.position,
  team: p.team,
  league: p.league,
  appearances: p.appearances,
  minutes: p.minutes,
  goals: p.goals,
  assists: p.assists,
  rating: p.rating,
});
