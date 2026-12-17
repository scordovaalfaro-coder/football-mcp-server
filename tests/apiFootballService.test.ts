import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createApiFootballService, resolveTtl } from "../src/services/apiFootballService.js";
import { ApiFootballError } from "../src/services/types.js";
import { apiResponse } from "./helpers.js";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));

const byPath: Record<string, string> = {
  "/teams": "teams",
  "/leagues": "leagues",
  "/fixtures": "fixtures-live",
  "/standings": "standings",
  "/teams/statistics": "team-statistics",
  "/players": "players",
};

function setup(respond?: (url: URL) => Response | Promise<Response>) {
  const calls: URL[] = [];
  const fetchImpl = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    calls.push(url);
    if (respond) return respond(url);
    return apiResponse(fixture(byPath[url.pathname]!), {
      "x-ratelimit-requests-limit": "100",
      "x-ratelimit-requests-remaining": "97",
      "X-RateLimit-Limit": "10",
      "X-RateLimit-Remaining": "9",
    });
  }) as unknown as typeof fetch;
  const service = createApiFootballService({ apiKey: "clave", baseUrl: "https://api.test", fetchImpl, timeoutMs: 50 });
  return { service, calls, fetchImpl };
}

describe("cliente de API-Football (respuestas simuladas)", () => {
  it("envía la clave y normaliza equipos", async () => {
    const { service, fetchImpl } = setup();
    const teams = await service.searchTeams({ name: "alianza" });
    expect(teams).toEqual([
      { id: 2539, name: "Alianza Lima", country: "Peru", founded: 1901, logo: expect.any(String), venue: "Estadio Alejandro Villanueva" },
    ]);
    const init = (fetchImpl as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0]![1];
    expect((init.headers as Record<string, string>)["x-apisports-key"]).toBe("clave");
  });

  it("toma la temporada actual de las ligas", async () => {
    const [liga] = await setup().service.searchLeagues({ country: "Peru" });
    expect(liga).toMatchObject({ id: 281, currentSeason: 2026, country: "Peru" });
  });

  it("partidos en vivo usan siempre live=all (una sola petición en caché) y traen eventos", async () => {
    const { service, calls } = setup();
    const [m] = await service.getLiveMatches({});
    expect(calls[0]!.searchParams.get("live")).toBe("all");
    expect(m).toMatchObject({ id: 1001, goals: { home: 1, away: 1 }, status: { elapsed: 67 } });
    expect(m!.events[1]).toMatchObject({ minute: 45, extraMinute: 2, detail: "Penalty" });
    // Con liga se filtra la misma respuesta: no hay otra petición
    expect(await service.getLiveMatches({ leagueId: 281 })).toHaveLength(1);
    expect(await service.getLiveMatches({ leagueId: 39 })).toHaveLength(0);
    expect(calls).toHaveLength(1);
  });

  it("mapea el marcador al descanso y los campos nuevos de los eventos", async () => {
    const [m] = await setup().service.getLiveMatches({});
    expect(m!.halftime).toEqual({ home: 1, away: 0 });
    expect(m!.fulltime).toEqual({ home: null, away: null });
    expect(m!.penalty).toEqual({ home: null, away: null });
    expect(m!.events[0]).toMatchObject({ assist: null, comments: null });
  });

  it("una función de TTL que falla o da un valor raro no rompe la respuesta (usa 60 s)", () => {
    expect(resolveTtl(900, [])).toBe(900);
    expect(resolveTtl(() => 120, [])).toBe(120);
    expect(resolveTtl(() => { throw new TypeError("sin datos"); }, [])).toBe(60);
    expect(resolveTtl(() => Number.NaN, [])).toBe(60);
    expect(resolveTtl(() => -5, [])).toBe(60);
  });

  it("normaliza la tabla", async () => {
    const s = await setup().service.getStandings({ leagueId: 281, season: 2026 });
    expect(s!.tables[0]![1]).toMatchObject({ rank: 2, team: { name: "Alianza Lima" }, played: 13, goalsFor: 22, goalsAgainst: 11 });
  });

  it("lee bien los contadores { home, away, total } de las estadísticas", async () => {
    const t = await setup().service.getTeamStats({ teamId: 2539, leagueId: 281, season: 2026 });
    expect(t).toMatchObject({ played: 13, wins: 8, losses: 2, goalsFor: 22, goalsAgainst: 11, cleanSheets: 5, failedToScore: 1 });
  });

  it("elige la competición pedida en las estadísticas del jugador", async () => {
    const { service } = setup();
    const [p] = await service.getPlayerStats({ season: 2026, teamId: 2539, leagueId: 281 });
    expect(p).toMatchObject({ goals: 9, assists: 3, appearances: 13, league: { id: 281 } });
    const [cup] = await service.getPlayerStats({ season: 2026, teamId: 2539, leagueId: 13 });
    expect(cup).toMatchObject({ goals: 1, assists: 0 });
  });

  it("usa la caché: la segunda consulta igual no llama a la API", async () => {
    const { service, calls } = setup();
    await service.getStandings({ leagueId: 281, season: 2026 });
    await service.getStandings({ leagueId: 281, season: 2026 });
    expect(calls).toHaveLength(1);
  });

  it("dos consultas iguales al mismo tiempo hacen una sola petición", async () => {
    const { service, calls } = setup();
    const [a, b] = await Promise.all([service.searchTeams({ name: "alianza" }), service.searchTeams({ name: "alianza" })]);
    expect(a).toEqual(b);
    expect(calls).toHaveLength(1);
  });

  it("lee la cuota diaria y por minuto de los headers", async () => {
    const { service } = setup();
    await service.searchTeams({ name: "alianza" });
    expect(service.getQuotaStatus()).toMatchObject({ requestsRemainingDay: 97, requestsLimitDay: 100, requestsRemainingMinute: 9, requestsLimitMinute: 10 });
  });

  it.each([
    [{ token: "Error/Missing application key." }, "AUTH"],
    [{ requests: "You have reached the request limit for the day" }, "RATE_LIMIT"],
    [{ plan: "Free plans do not have access to this season, try from 2022 to 2024." }, "PLAN_LIMIT"],
    [{ search: "The Search field must be at least 3 characters." }, "BAD_REQUEST"],
    [{ plan: "Your plan is limited to recent seasons." }, "PLAN_LIMIT"],
    [{ season: "The Season field is required." }, "BAD_REQUEST"],
  ])("clasifica errors=%j como %s aunque el HTTP sea 200", async (errors, code) => {
    const { service } = setup(() => apiResponse({ errors, response: [] }));
    await expect(service.searchTeams({ name: "abc" })).rejects.toMatchObject({ code });
  });

  it("traduce los códigos HTTP", async () => {
    await expect(setup(() => apiResponse({}, {}, 429)).service.searchTeams({ name: "abc" })).rejects.toMatchObject({ code: "RATE_LIMIT" });
    await expect(setup(() => apiResponse({}, {}, 403)).service.searchTeams({ name: "abc" })).rejects.toMatchObject({ code: "AUTH" });
    await expect(setup(() => apiResponse({}, {}, 502)).service.searchTeams({ name: "abc" })).rejects.toMatchObject({ code: "UPSTREAM" });
  });

  it("corta por timeout", async () => {
    // fetch falso que solo termina cuando el AbortSignal del cliente lo cancela
    const slow = createApiFootballService({
      apiKey: "k",
      baseUrl: "https://api.test",
      timeoutMs: 30,
      fetchImpl: ((_u: string, init: RequestInit) =>
        new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted"))))) as typeof fetch,
    });
    await expect(slow.searchTeams({ name: "abc" })).rejects.toMatchObject({ code: "UPSTREAM" });
  });

  it("rechaza una respuesta con forma inesperada", async () => {
    const { service } = setup(() => apiResponse({ errors: [], response: [{ team: { nombre: "x" } }] }));
    await expect(service.searchTeams({ name: "abc" })).rejects.toBeInstanceOf(ApiFootballError);
  });

  it("si se agota la cuota, responde con la caché vencida", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let n = 0;
    const { service } = setup(() => (n++ === 0 ? apiResponse(fixture("standings")) : apiResponse({ errors: { requests: "limit for the day" }, response: [] })));
    await service.getStandings({ leagueId: 281, season: 2026 });
    vi.advanceTimersByTime(7 * 3600 * 1000); // vencida (TTL 6 h) pero dentro del margen de 24 h
    const again = await service.getStandings({ leagueId: 281, season: 2026 });
    expect(again!.tables[0]![0]!.team.name).toBe("Universitario");
    expect(n).toBe(2);
    vi.useRealTimers();
  });

  it("los partidos en vivo no se sirven vencidos más de 5 minutos", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let n = 0;
    const { service } = setup(() => (n++ === 0 ? apiResponse(fixture("fixtures-live")) : apiResponse({ errors: { requests: "limit for the day" }, response: [] })));
    await service.getLiveMatches({});
    vi.advanceTimersByTime(4 * 60 * 1000);
    expect(await service.getLiveMatches({})).toHaveLength(1); // 4 min: todavía sirve de respaldo
    vi.advanceTimersByTime(5 * 60 * 1000);
    await expect(service.getLiveMatches({})).rejects.toMatchObject({ code: "RATE_LIMIT" });
    vi.useRealTimers();
  });
});
