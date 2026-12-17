import { describe, expect, it } from "vitest";
import { seasonFor } from "../src/config/leagues.js";
import type { Match } from "../src/schemas/index.js";
import { headToHead, teamForm } from "../src/tools/analysis.js";
import { matchView } from "../src/tools/views.js";

const A = { id: 1, name: "Equipo A" };
const B = { id: 2, name: "Equipo B" };
const none = { home: null, away: null };

function match(id: number, short: string, goals: [number, number], fulltime: [number, number] | null, penalty: [number, number] | null = null): Match {
  return {
    id,
    date: `2026-0${id}-01T20:00:00+00:00`,
    status: { short, long: short, elapsed: 90 },
    league: { id: 13, name: "CONMEBOL Libertadores", country: "World", season: 2026, round: null },
    venue: null,
    home: A,
    away: B,
    goals: { home: goals[0], away: goals[1] },
    halftime: { home: 0, away: 0 },
    fulltime: fulltime ? { home: fulltime[0], away: fulltime[1] } : none,
    penalty: penalty ? { home: penalty[0], away: penalty[1] } : none,
    events: [],
  };
}

// 2-1 en 90'; 3-2 tras prórroga (2-2 a los 90); 1-1 y penales 4-3 (1-1 a los 90)
const aet = match(2, "AET", [3, 2], [2, 2]);
const pen = match(3, "PEN", [1, 1], [1, 1], [4, 3]);
const ft = match(1, "FT", [2, 1], [2, 1]);

describe("resúmenes a los 90 minutos", () => {
  it("la forma no cuenta la prórroga: AET y PEN quedan como empate de 90", () => {
    const { summary, matches } = teamForm(A.id, [pen, aet, ft]);
    expect(summary).toMatchObject({ played: 3, form: "DDW", wins: 1, draws: 2, goalsFor: 5, goalsAgainst: 4, over25: 2 });
    expect(matches.map((r) => r.status)).toEqual(["PEN", "AET", "FT"]);
    expect(matches[1]).toMatchObject({ goalsFor: 2, goalsAgainst: 2, result: "D" });
  });

  it("el H2H también usa el marcador de los 90", () => {
    const { summary } = headToHead(B.id, A.id, [pen, aet, ft]);
    expect(summary).toMatchObject({ played: 3, teamAWins: 0, teamBWins: 1, draws: 2, teamAGoals: 4, teamBGoals: 5 });
  });

  it("si la API no da el marcador de los 90 en un AET, ese partido no se cuenta", () => {
    expect(teamForm(A.id, [match(4, "AET", [3, 2], null), ft]).summary.played).toBe(1);
  });

  it("la vista del partido muestra fulltime solo si hubo prórroga, y la tanda si la hubo", () => {
    expect(matchView(ft)).toMatchObject({ goals: { home: 2, away: 1 }, fulltime: null, penalty: null });
    expect(matchView(aet)).toMatchObject({ goals: { home: 3, away: 2 }, fulltime: { home: 2, away: 2 } });
    expect(matchView(pen)).toMatchObject({ fulltime: { home: 1, away: 1 }, penalty: { home: 4, away: 3 } });
  });
});

describe("temporada según el mes de inicio de cada liga", () => {
  it("Europa cambia en agosto, la Champions en julio", () => {
    expect(seasonFor(39, "2026-07-31")).toBe(2025);
    expect(seasonFor(39, "2026-08-01")).toBe(2026);
    expect(seasonFor(2, "2026-07-08")).toBe(2026);
  });

  it("Sudamérica usa el año calendario (el Brasileirão 2026 empezó en enero)", () => {
    expect(seasonFor(71, "2026-02-15")).toBe(2026);
    expect(seasonFor(281, "2027-01-20")).toBe(2027);
    expect(seasonFor(13, "2026-12-31")).toBe(2026);
  });

  it("una liga que no está en la lista devuelve null", () => {
    expect(seasonFor(999, "2026-10-20")).toBeNull();
  });
});
