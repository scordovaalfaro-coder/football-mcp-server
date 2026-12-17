import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockFootballService } from "../src/services/mockService.js";
import { ApiFootballError, type FootballService } from "../src/services/types.js";
import { createMcpServer } from "../src/tools/index.js";
import { isKeyEvent } from "../src/tools/views.js";

const NOW = new Date("2026-10-20T15:00:00Z");

async function connect(service: FootballService) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer(service, { now: () => NOW });
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return { client, close: () => Promise.all([client.close(), server.close()]) };
}

type Result = Awaited<ReturnType<Client["callTool"]>>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const body = (res: Result): any => {
  const text = (res.content as { text: string }[])[0]!.text;
  const parsed = JSON.parse(text);
  expect(res.structuredContent).toEqual(parsed); // texto y structuredContent dicen lo mismo
  return parsed;
};

const TOOLS = [
  "get_fixtures",
  "get_head_to_head",
  "get_injuries",
  "get_live_matches",
  "get_match_events",
  "get_match_lineups",
  "get_match_stats",
  "get_player_stats",
  "get_standings",
  "get_team_form",
  "get_team_stats",
  "list_leagues",
  "search",
];

describe("herramientas MCP con el servicio de prueba", () => {
  let client: Client;
  let close: () => Promise<unknown>;
  let call: (name: string, args?: Record<string, unknown>) => Promise<Result>;
  beforeAll(async () => {
    ({ client, close } = await connect(createMockFootballService()));
    call = (name, args = {}) => client.callTool({ name, arguments: args });
  });
  afterAll(() => close());

  it("registra las 13 herramientas, todas de solo lectura", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(TOOLS);
    expect(tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
  });

  it("responde JSON compacto y sin campos null", async () => {
    const res = await call("get_fixtures", { date: "2026-10-22" });
    const text = (res.content as { text: string }[])[0]!.text;
    expect(text).not.toContain("null");
    expect(text).not.toContain("\n");
  });

  it("list_leagues trae las ligas del aviso con la temporada calculada", async () => {
    const { leagues } = body(await call("list_leagues"));
    const byId = Object.fromEntries(leagues.map((l: { id: number }) => [l.id, l]));
    for (const id of [281, 128, 71, 140, 39, 135, 78, 2, 13, 11]) expect(byId[id]).toBeDefined();
    expect(byId[281].currentSeason).toBe(2026);
    expect(byId[39].currentSeason).toBe(2026); // octubre 2026 = temporada 2026-27
  });

  it("search devuelve ids de equipos y ligas", async () => {
    expect(body(await call("search", { type: "team", name: "alianza" }))).toMatchObject({
      type: "team",
      count: 1,
      results: [{ id: 2539, name: "Alianza Lima", country: "Peru" }],
    });
    expect(body(await call("search", { type: "league", country: "Peru" })).results[0].id).toBe(281);
  });

  it("los errores de entrada salen como JSON con code", async () => {
    const res = await call("search", { type: "team" });
    expect(res.isError).toBe(true);
    expect(body(res)).toEqual({ error: { code: "INVALID_INPUT", message: expect.stringContaining("name") } });
  });

  it("get_live_matches trae marcador, minuto, goles y rojas (no amarillas ni cambios)", async () => {
    const { count, matches } = body(await call("get_live_matches"));
    expect(count).toBe(1);
    expect(matches[0]).toMatchObject({ id: 900001, status: "2H", minute: 67, goals: { home: 1, away: 1 }, halftime: { home: 1, away: 0 } });
    expect(matches[0].keyEvents.map((e: { detail: string }) => e.detail)).toEqual(["Normal Goal", "Penalty", "Red Card"]);
  });

  it("los eventos clave no cuentan los tiros de una tanda de penales", () => {
    const base = { minute: 120, extraMinute: 1, team: { id: 1, name: "A" }, player: "X", assist: null, type: "Goal", detail: "Penalty" };
    expect(isKeyEvent({ ...base, comments: "Penalty Shootout" })).toBe(false);
    expect(isKeyEvent({ ...base, minute: 88, extraMinute: null, comments: null })).toBe(true);
    expect(isKeyEvent({ ...base, type: "Card", detail: "Red Card", comments: null })).toBe(true);
    expect(isKeyEvent({ ...base, type: "Card", detail: "Yellow Card", comments: null })).toBe(false);
    // Un penal fallado llega como "Goal" con detail "Missed Penalty"
    expect(isKeyEvent({ ...base, minute: 30, extraMinute: null, detail: "Missed Penalty", comments: null })).toBe(false);
  });

  it("get_fixtures valida las fechas", async () => {
    expect((await call("get_fixtures")).isError).toBe(true);
    expect((await call("get_fixtures", { from: "2026-10-30", to: "2026-10-01" })).isError).toBe(true);
    expect((await call("get_fixtures", { date: "22/10/2026" })).isError).toBe(true);
    expect((await call("get_fixtures", { date: "2026-02-30" })).isError).toBe(true);
    expect((await call("get_fixtures", { date: "2026-10-22", timezone: "Marte/Olimpo" })).isError).toBe(true);
    expect((await call("get_fixtures", { date: "2026-10-22", timezone: "America/Lima" })).isError).toBeFalsy();
    // La Premier cambia de temporada en agosto: el rango cruza dos y sin season se perdería una parte
    const cross = await call("get_fixtures", { from: "2026-07-25", to: "2026-08-05", leagueId: 39 });
    expect(body(cross).error.code).toBe("INVALID_INPUT");
    expect((await call("get_fixtures", { from: "2026-07-25", to: "2026-08-05", leagueId: 39, season: 2026 })).isError).toBeFalsy();
    // Con un equipo sin season no se puede calcular la temporada (la API la exige)
    expect((await call("get_fixtures", { from: "2026-10-01", to: "2026-10-30", teamId: 2539 })).isError).toBe(true);
    expect((await call("get_fixtures", { date: "2026-10-22", teamId: 2539 })).isError).toBe(true);
    expect((await call("get_fixtures", { date: "2026-10-22", leagueId: 999 })).isError).toBe(true);
  });

  it("get_fixtures calcula la temporada de una liga conocida", async () => {
    const service = createMockFootballService();
    const spy = vi.spyOn(service, "getFixtures");
    const { client: c, close: done } = await connect(service);
    await c.callTool({ name: "get_fixtures", arguments: { from: "2027-03-01", to: "2027-03-07", leagueId: 39 } });
    expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ leagueId: 39, season: 2026 }));
    await c.callTool({ name: "get_fixtures", arguments: { date: "2027-03-01", leagueId: 281 } });
    expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ leagueId: 281, season: 2027 }));
    await done();
  });

  it("get_fixtures lista partidos con su id", async () => {
    const { matches } = body(await call("get_fixtures", { date: "2026-10-22" }));
    expect(matches[0]).toMatchObject({ id: 900002, status: "NS", home: { name: "Sporting Cristal" }, away: { name: "Alianza Lima" } });
    expect(matches[0].goals).toBeUndefined();
  });

  it("get_match_lineups da formación, once y suplentes", async () => {
    const res = body(await call("get_match_lineups", { fixtureId: 900001 }));
    expect(res.available).toBe(true);
    expect(res.lineups[0]).toMatchObject({ team: { id: 2539 }, formation: "4-3-3", startXI: [{ number: 1, pos: "G" }, { number: 9 }] });
    const before = body(await call("get_match_lineups", { fixtureId: 900002 }));
    expect(before).toMatchObject({ available: false, lineups: [] });
    expect(before.note).toMatch(/Todavía no hay alineaciones/);
  });

  it("get_match_stats da posesión, remates, córners, tarjetas y xG", async () => {
    const res = body(await call("get_match_stats", { fixtureId: 900001 }));
    expect(res.teams[0]).toMatchObject({ possession: 55, shots: { total: 9, onGoal: 4 }, xg: 1.21, corners: 5, yellowCards: 0, redCards: 1 });
    expect(res.note).toBeUndefined();
    expect(body(await call("get_match_stats", { fixtureId: 900002 }))).toMatchObject({ available: false, note: "El partido todavía no empieza." });
  });

  it("get_match_events filtra por tipo", async () => {
    const all = body(await call("get_match_events", { fixtureId: 900001 }));
    expect(all.count).toBe(5);
    const some = body(await call("get_match_events", { fixtureId: 900001, types: ["goal", "subst"] }));
    expect(some.events.map((e: { type: string }) => e.type)).toEqual(["Goal", "subst", "Goal"]);
    expect(some.events[0]).toMatchObject({ minute: 23, team: "Alianza Lima", player: "Jugador A", assist: "Jugador D" });
    expect(some.events[1]).toMatchObject({ type: "subst", playerOut: "Jugador E", playerIn: "Jugador F" });
    expect(some.events[1].player).toBeUndefined();
  });

  it("un partido que no existe no es un error, pero lo dice", async () => {
    expect(body(await call("get_match_stats", { fixtureId: 1 }))).toMatchObject({ found: false });
  });

  it("get_head_to_head resume los últimos enfrentamientos desde teamA", async () => {
    const res = body(await call("get_head_to_head", { teamA: 2539, teamB: 2553 }));
    expect(res.teamA).toEqual({ id: 2539, name: "Alianza Lima" });
    expect(res.summary).toMatchObject({ played: 3, teamAWins: 1, teamBWins: 1, draws: 1, teamAGoals: 3, teamBGoals: 3, bothTeamsScored: 1, over25: 1 });
    expect(res.summary.firstHalf).toMatchObject({ matchesWithData: 3, matchesWithGoal: 1, goalsFor: 1, goalsAgainst: 1 });
    expect((await call("get_head_to_head", { teamA: 2539, teamB: 2539 })).isError).toBe(true);
  });

  it("get_team_form da la forma y los goles del primer tiempo", async () => {
    const res = body(await call("get_team_form", { teamId: 2539, last: 5 }));
    expect(res.team).toEqual({ id: 2539, name: "Alianza Lima" });
    expect(res.summary).toMatchObject({ played: 5, form: "WDWLW", wins: 3, draws: 1, losses: 1, goalsFor: 8, goalsAgainst: 4 });
    expect(res.summary.firstHalf).toMatchObject({ goalsFor: 4, goalsAgainst: 1, scoredIn: 3, matchesWithGoal: 3, matchesWithGoalPct: 60 });
    expect(res.matches[0]).toMatchObject({ venue: "away", opponent: { name: "Sporting Cristal" }, goalsFor: 2, halftimeFor: 1, result: "W" });
  });

  it("get_injuries separa lesión de sanción y, por equipo, muestra solo el último reporte", async () => {
    const byFixture = body(await call("get_injuries", { fixtureId: 900002 }));
    expect(byFixture.count).toBe(3);
    expect(byFixture.absences).toContainEqual(expect.objectContaining({ player: "Jugador G", status: "out", kind: "suspension", reason: "Red Card" }));
    const byTeam = body(await call("get_injuries", { teamId: 2539, season: 2026 }));
    expect(byTeam.absences.map((a: { player: string }) => a.player).sort()).toEqual(["Jugador G", "Jugador H"]);
    expect((await call("get_injuries", { teamId: 2539 })).isError).toBe(true); // sin season ni liga
    expect((await call("get_injuries")).isError).toBe(true);
  });

  it("get_injuries sin bajas explica por qué puede estar vacío", async () => {
    const service = createMockFootballService();
    vi.spyOn(service, "getInjuries").mockResolvedValue([]);
    const { client: c, close: done } = await connect(service);
    const league = body(await c.callTool({ name: "get_injuries", arguments: { leagueId: 281 } }));
    expect(league).toMatchObject({ found: false, message: expect.stringContaining("2026-10-20") });
    const match = body(await c.callTool({ name: "get_injuries", arguments: { fixtureId: 900001 } }));
    expect(match.message).toContain("900001");
    await done();
  });

  it("get_standings calcula la temporada si falta y avisa si no hay tabla", async () => {
    expect(body(await call("get_standings", { leagueId: 281 })).tables[0].rows[0]).toMatchObject({ rank: 1, team: { name: "Universitario" }, points: 30 });
    expect(body(await call("get_standings", { leagueId: 39, season: 2026 }))).toMatchObject({ found: false });
    expect((await call("get_standings", { leagueId: 999 })).isError).toBe(true); // liga desconocida sin season
  });

  it("get_team_stats y get_player_stats resumen los datos", async () => {
    expect(body(await call("get_team_stats", { teamId: 2539, leagueId: 281, season: 2026 }))).toMatchObject({ cleanSheets: 5, failedToScore: 1 });
    expect(body(await call("get_player_stats", { season: 2026, teamId: 2539 })).players[0]).toMatchObject({ goals: 9, assists: 3 });
    expect((await call("get_player_stats", { season: 2026 })).isError).toBe(true);
    expect((await call("get_player_stats", { teamId: 2539 })).isError).toBe(true); // sin season ni liga conocida
  });
});

describe("errores del servicio", () => {
  it("convierte ApiFootballError en JSON con el código", async () => {
    const failing = createMockFootballService();
    failing.getStandings = async () => {
      throw new ApiFootballError("PLAN_LIMIT", "Free plans do not have access to this season");
    };
    const { client, close } = await connect(failing);
    const res = await client.callTool({ name: "get_standings", arguments: { leagueId: 281, season: 2026 } });
    expect(res.isError).toBe(true);
    expect(body(res).error).toMatchObject({ code: "PLAN_LIMIT", message: expect.stringContaining("El plan de API-Football no cubre") });
    await close();
  });

  it("NOT_IMPLEMENTED llega como error claro (versión 2 pendiente de Argon)", async () => {
    const pending = createMockFootballService();
    pending.getMatchDetails = async () => {
      throw new ApiFootballError("NOT_IMPLEMENTED", "pendiente");
    };
    const { client, close } = await connect(pending);
    const res = await client.callTool({ name: "get_match_stats", arguments: { fixtureId: 900001 } });
    expect(body(res).error.code).toBe("NOT_IMPLEMENTED");
    await close();
  });

  it("no filtra detalles de errores inesperados", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = createMockFootballService();
    failing.searchTeams = async () => {
      throw new Error("secreto interno");
    };
    const { client, close } = await connect(failing);
    const res = await client.callTool({ name: "search", arguments: { type: "team", name: "alianza" } });
    expect(body(res)).toEqual({ error: { code: "INTERNAL", message: "Error interno del servidor MCP." } });
    await close();
  });
});
