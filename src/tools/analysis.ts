/**
 * Resúmenes calculados aquí (no en la API): forma reciente y H2H.
 * Funciones puras sobre el contrato, fáciles de probar.
 * Solo cuentan partidos terminados (FT, AET, PEN), con el marcador a los 90 minutos:
 * con prórroga, goals la incluye y desvirtúa "más de 2.5" o el resultado.
 */
import type { Match } from "../schemas/index.js";
import { isFinished } from "../schemas/index.js";

const round1 = (x: number) => Math.round(x * 10) / 10;
const pct = (part: number, total: number) => (total === 0 ? null : Math.round((part / total) * 100));

/** Partido terminado con su marcador a los 90 minutos */
interface Played {
  match: Match;
  home: number;
  away: number;
}
const played = (matches: Match[]): Played[] =>
  matches.flatMap((m) => {
    if (!isFinished(m.status.short)) return [];
    const score = m.status.short === "FT" ? m.goals : m.fulltime;
    return score.home !== null && score.away !== null ? [{ match: m, home: score.home, away: score.away }] : [];
  });

/** Un partido visto desde un equipo */
function fromTeam(teamId: number, p: Played) {
  const m = p.match;
  const home = m.home.id === teamId;
  const gf = home ? p.home : p.away;
  const ga = home ? p.away : p.home;
  const htHome = m.halftime.home;
  const htAway = m.halftime.away;
  const hasHt = htHome !== null && htAway !== null;
  return {
    id: m.id,
    date: m.date,
    /** FT, o AET / PEN si hubo prórroga (los goles son igual los de los 90) */
    status: m.status.short,
    league: m.league.name,
    venue: home ? ("home" as const) : ("away" as const),
    opponent: home ? m.away : m.home,
    goalsFor: gf,
    goalsAgainst: ga,
    halftimeFor: hasHt ? (home ? htHome : htAway) : null,
    halftimeAgainst: hasHt ? (home ? htAway : htHome) : null,
    result: gf > ga ? ("W" as const) : gf < ga ? ("L" as const) : ("D" as const),
  };
}

function firstHalf(rows: { for: number | null; against: number | null }[]) {
  const withData = rows.filter((r): r is { for: number; against: number } => r.for !== null && r.against !== null);
  const anyGoal = withData.filter((r) => r.for + r.against > 0).length;
  return {
    matchesWithData: withData.length,
    goalsFor: withData.reduce((s, r) => s + r.for, 0),
    goalsAgainst: withData.reduce((s, r) => s + r.against, 0),
    scoredIn: withData.filter((r) => r.for > 0).length,
    concededIn: withData.filter((r) => r.against > 0).length,
    matchesWithGoal: anyGoal,
    matchesWithGoalPct: pct(anyGoal, withData.length),
  };
}

/** Forma reciente de un equipo: resultados, goles y goles en el primer tiempo. */
export function teamForm(teamId: number, matches: Match[]) {
  const rows = played(matches).map((m) => fromTeam(teamId, m));
  const n = rows.length;
  const gf = rows.reduce((s, r) => s + r.goalsFor, 0);
  const ga = rows.reduce((s, r) => s + r.goalsAgainst, 0);
  return {
    summary: {
      played: n,
      /** Del más reciente al más antiguo */
      form: rows.map((r) => r.result).join(""),
      wins: rows.filter((r) => r.result === "W").length,
      draws: rows.filter((r) => r.result === "D").length,
      losses: rows.filter((r) => r.result === "L").length,
      goalsFor: gf,
      goalsAgainst: ga,
      avgGoalsFor: n ? round1(gf / n) : null,
      avgGoalsAgainst: n ? round1(ga / n) : null,
      cleanSheets: rows.filter((r) => r.goalsAgainst === 0).length,
      failedToScore: rows.filter((r) => r.goalsFor === 0).length,
      bothTeamsScored: rows.filter((r) => r.goalsFor > 0 && r.goalsAgainst > 0).length,
      over25: rows.filter((r) => r.goalsFor + r.goalsAgainst > 2).length,
      firstHalf: firstHalf(rows.map((r) => ({ for: r.halftimeFor, against: r.halftimeAgainst }))),
    },
    matches: rows,
  };
}

/** Historial entre dos equipos, contado desde teamA. */
export function headToHead(teamA: number, teamB: number, matches: Match[]) {
  const rows = played(matches)
    .filter(({ match: m }) => [m.home.id, m.away.id].includes(teamA) && [m.home.id, m.away.id].includes(teamB))
    .map((p) => ({ match: p.match, a: fromTeam(teamA, p) }));
  const n = rows.length;
  const goalsA = rows.reduce((s, r) => s + r.a.goalsFor, 0);
  const goalsB = rows.reduce((s, r) => s + r.a.goalsAgainst, 0);
  return {
    summary: {
      played: n,
      teamAWins: rows.filter((r) => r.a.result === "W").length,
      teamBWins: rows.filter((r) => r.a.result === "L").length,
      draws: rows.filter((r) => r.a.result === "D").length,
      teamAGoals: goalsA,
      teamBGoals: goalsB,
      avgTotalGoals: n ? round1((goalsA + goalsB) / n) : null,
      bothTeamsScored: rows.filter((r) => r.a.goalsFor > 0 && r.a.goalsAgainst > 0).length,
      over25: rows.filter((r) => r.a.goalsFor + r.a.goalsAgainst > 2).length,
      firstHalf: firstHalf(rows.map((r) => ({ for: r.a.halftimeFor, against: r.a.halftimeAgainst }))),
    },
    matches: rows.map((r) => r.match),
  };
}
