import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createApiFootballService } from "../src/services/apiFootballService.js";
import { headToHead } from "../src/tools/analysis.js";
import { apiResponse } from "./helpers.js";

/** Las respuestas de ejemplo que armó Argon también pasan por su código y por el resumen de 90 minutos. */
const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/v2-argon/${name}.json`, import.meta.url), "utf8"));

function serviceWith(name: string) {
  const fetchImpl = vi.fn<typeof fetch>(async () => apiResponse(fixture(name)));
  return createApiFootballService({ apiKey: "clave", baseUrl: "https://api.test", fetchImpl, timeoutMs: 1_000 });
}

describe("respuestas de ejemplo de Argon", () => {
  it("detalle en vivo: alineaciones, estadísticas con porcentajes y xG", async () => {
    const m = await serviceWith("fixture-details").getMatchDetails({ fixtureId: 1200001 });
    expect(m).toMatchObject({ id: 1200001, status: { short: "2H" } });
    expect(m!.lineups).toHaveLength(2);
    expect(m!.statistics[0]).toMatchObject({ possession: 64, passAccuracy: 81, expectedGoals: 1.37 });
  });

  it("H2H: quita el partido sin jugar, ordena y el resumen cuenta el PEN como empate de 90", async () => {
    const matches = await serviceWith("headtohead").getHeadToHead({ teamA: 2553, teamB: 2539, last: 10 });
    expect(matches.map((m) => m.id)).toEqual([1100003, 1100002, 1100001, 1100000]);
    const { summary } = headToHead(2539, 2553, matches);
    expect(summary).toMatchObject({ played: 4, teamAWins: 1, teamBWins: 1, draws: 2 });
  });

  it("forma: deja fuera el aplazado y ordena del más reciente al más antiguo", async () => {
    const matches = await serviceWith("team-last").getRecentMatches({ teamId: 2539, last: 5 });
    expect(matches.map((m) => m.id)).toEqual([1300005, 1300004, 1300003, 1300002, 1300001]);
  });

  it("lesionados: separa lesión, sanción y otros motivos", async () => {
    const rows = await serviceWith("injuries").getInjuries({ fixtureId: 1200001 });
    expect(rows.map((r) => [r.status, r.kind])).toEqual([
      ["out", "injury"],
      ["out", "suspension"],
      ["out", "suspension"],
      ["doubtful", "injury"],
      ["out", "injury"],
      ["out", "other"],
    ]);
  });
});
