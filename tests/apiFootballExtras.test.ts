import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiFootballService } from '../src/services/apiFootballService.js';
import { ApiFootballError } from '../src/services/types.js';
import { apiResponse } from './helpers.js';

interface Envelope {
  get: string;
  parameters: Record<string, string>;
  errors: unknown;
  results: number;
  paging: { current: number; total: number };
  response: unknown[];
}
interface MutableDetails {
  fixture: { status: { short: string } };
  statistics: { statistics: { type: string; value: number | string | null }[] }[];
}

function fixture(name: string): Envelope {
  return JSON.parse(readFileSync(new URL(`./fixtures/v2-sol/${name}.json`, import.meta.url), 'utf8')) as Envelope;
}

function setup(body: Envelope) {
  const calls: URL[] = [];
  const fetchImpl = vi.fn<typeof fetch>(async input => {
    calls.push(new URL(input instanceof Request ? input.url : String(input)));
    return apiResponse(body);
  });
  const service = createApiFootballService({
    apiKey: 'clave-simulada-sol', baseUrl: 'https://api.test', fetchImpl, timeoutMs: 1_000,
  });
  return { service, calls, fetchImpl };
}

function parameters(url: URL, expected: Record<string, string>): void {
  expect([...url.searchParams.keys()].sort()).toEqual(Object.keys(expected).sort());
  for (const [key, value] of Object.entries(expected)) expect(url.searchParams.get(key)).toBe(value);
}

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('extras API-Football V2: contrato independiente de Sol', () => {
  it('01a detalles: envía exactamente id y timezone explícita', async () => {
    const { service, calls } = setup(fixture('fixture-details'));
    await service.getMatchDetails({ fixtureId: 9001, timezone: 'America/Lima' });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.pathname).toBe('/fixtures');
    parameters(calls[0]!, { id: '9001', timezone: 'America/Lima' });
  });

  it('01b detalles: no agrega timezone por defecto', async () => {
    const { service, calls } = setup(fixture('fixture-details'));
    await service.getMatchDetails({ fixtureId: 9001 });
    parameters(calls[0]!, { id: '9001' });
  });

  it('02 detalles: response vacío se convierte en null', async () => {
    const body = fixture('fixture-details'); body.response = []; body.results = 0;
    expect(await setup(body).service.getMatchDetails({ fixtureId: 9001 })).toBeNull();
  });

  it('03 alineaciones: formación, entrenador, titulares y suplentes conservan sus campos y null', async () => {
    const result = await setup(fixture('fixture-details')).service.getMatchDetails({ fixtureId: 9001 });
    expect(result).not.toBeNull();
    expect(result!.lineups).toHaveLength(2);
    expect(result!.lineups[0]).toMatchObject({
      team: { id: 50, name: 'Costa Demo' }, formation: '4-2-3-1', coach: 'Entrenador Demo Sol',
    });
    expect(result!.lineups[0]!.startXI).toHaveLength(11);
    expect(result!.lineups[0]!.startXI[0]).toEqual({ id: 100, name: 'Jugador Sol 100', number: 1, position: 'G', grid: '1:1' });
    expect(result!.lineups[0]!.startXI[1]!.position).toBeNull();
    expect(result!.lineups[0]!.substitutes[0]).toEqual({ id: 120, name: 'Suplente Sol Uno', number: 20, position: 'M', grid: null });
    expect(result!.lineups[0]!.substitutes[1]!.position).toBeNull();
  });

  it('04 estadísticas: convierte porcentajes y xG, ignora mayúsculas y conserva ausencias', async () => {
    const result = await setup(fixture('fixture-details')).service.getMatchDetails({ fixtureId: 9001 });
    expect(result!.statistics[0]).toMatchObject({
      team: { id: 50 }, possession: 64, passAccuracy: 81, expectedGoals: 1.37,
      totalShots: 12, corners: null, fouls: null,
    });
    expect(result!.statistics[1]!.passAccuracy).toBeNull();
  });

  it('05 estadísticas: xG no publicado queda null, sin usar goals_prevented', async () => {
    const body = fixture('fixture-details');
    const details = body.response[0] as MutableDetails;
    details.statistics[0]!.statistics = details.statistics[0]!.statistics.filter(s => s.type.toLowerCase() !== 'expected_goals');
    const result = await setup(body).service.getMatchDetails({ fixtureId: 9001 });
    expect(result!.statistics[0]!.expectedGoals).toBeNull();
    expect(result!.statistics[1]!.expectedGoals).toBeNull();
  });

  it('06 marcador PEN y sustitución: separa descanso, 90 minutos y tanda; conserva salida y entrada', async () => {
    const result = await setup(fixture('fixture-details')).service.getMatchDetails({ fixtureId: 9001 });
    expect(result).toMatchObject({ status: { short: 'PEN' }, goals: { home: 3, away: 3 },
      halftime: { home: 1, away: 0 }, fulltime: { home: 1, away: 1 }, penalty: { home: 4, away: 3 } });
    expect(result!.events[0]).toMatchObject({ type: 'subst', player: 'Sale Demo Sol', assist: 'Entra Demo Sol', comments: null });
    expect(result!.events[1]).toMatchObject({ type: 'Goal', detail: 'Penalty', comments: 'Penalty Shootout' });
  });

  it('07a caché: encuentro en vivo vuelve a consultar a los 61 segundos', async () => {
    const t0 = Date.parse('2026-10-19T18:00:00Z');
    vi.useFakeTimers(); vi.setSystemTime(t0);
    const body = fixture('fixture-details'); (body.response[0] as MutableDetails).fixture.status.short = '2H';
    const { service, calls } = setup(body);
    await service.getMatchDetails({ fixtureId: 9001 });
    vi.setSystemTime(t0 + 61_000);
    await service.getMatchDetails({ fixtureId: 9001 });
    expect(calls).toHaveLength(2);
  });

  it('07b caché: encuentro terminado mantiene respuesta a los 61 segundos', async () => {
    const t0 = Date.parse('2026-10-19T18:00:00Z');
    vi.useFakeTimers(); vi.setSystemTime(t0);
    const { service, calls } = setup(fixture('fixture-details'));
    await service.getMatchDetails({ fixtureId: 9001 });
    vi.setSystemTime(t0 + 61_000);
    await service.getMatchDetails({ fixtureId: 9001 });
    expect(calls).toHaveLength(1);
  });

  it('08 H2H: normaliza equipo menor primero y no envía last', async () => {
    const { service, calls } = setup(fixture('headtohead'));
    await service.getHeadToHead({ teamA: 50, teamB: 7, last: 2 });
    expect(calls[0]!.pathname).toBe('/fixtures/headtohead');
    parameters(calls[0]!, { h2h: '7-50' });
  });

  it('09a H2H: excluye no finalizados, ordena instantes con distinto huso y recorta', async () => {
    const result = await setup(fixture('headtohead')).service.getHeadToHead({ teamA: 50, teamB: 7, last: 2 });
    expect(result.map(m => m.id)).toEqual([702, 701]);
    expect(result.map(m => m.status.short)).toEqual(['AET', 'FT']);
  });

  it('09b H2H: A-B y B-A, con distinto last, comparten una sola petición', async () => {
    const { service, calls } = setup(fixture('headtohead'));
    expect((await service.getHeadToHead({ teamA: 50, teamB: 7, last: 2 })).map(m => m.id)).toEqual([702, 701]);
    expect((await service.getHeadToHead({ teamA: 7, teamB: 50, last: 10 })).map(m => m.id)).toEqual([702, 701, 703, 706]);
    expect(calls).toHaveLength(1);
  });

  it('10a forma sin season: envía team y last=20, no el tamaño solicitado', async () => {
    const { service, calls } = setup(fixture('team-last'));
    await service.getRecentMatches({ teamId: 50, last: 5 });
    expect(calls[0]!.pathname).toBe('/fixtures');
    parameters(calls[0]!, { team: '50', last: '20' });
  });

  it('10b forma con season: envía team, season y league, sin last', async () => {
    const { service, calls } = setup(fixture('team-last'));
    await service.getRecentMatches({ teamId: 50, last: 5, season: 2026, leagueId: 281 });
    parameters(calls[0]!, { team: '50', season: '2026', league: '281' });
  });

  it('11 forma: solo FT/AET/PEN, orden reciente, recorte y goles del descanso', async () => {
    const { service, calls } = setup(fixture('team-last'));
    const five = await service.getRecentMatches({ teamId: 50, last: 5 });
    expect(five.map(m => m.id)).toEqual([801, 802, 803, 804, 805]);
    expect(five.map(m => m.status.short)).toEqual(['FT', 'AET', 'PEN', 'FT', 'FT']);
    expect(five[0]!.halftime).toEqual({ home: 1, away: 0 });
    expect((await service.getRecentMatches({ teamId: 50, last: 10 })).map(m => m.id)).toEqual([801, 802, 803, 804, 805, 806]);
    expect(calls).toHaveLength(1);
  });

  it('12a ausencias por partido: envía exclusivamente fixture', async () => {
    const { service, calls } = setup(fixture('injuries'));
    await service.getInjuries({ fixtureId: 9001 });
    expect(calls[0]!.pathname).toBe('/injuries');
    parameters(calls[0]!, { fixture: '9001' });
  });

  it('12b ausencias por equipo: envía team y season', async () => {
    const { service, calls } = setup(fixture('injuries'));
    await service.getInjuries({ teamId: 50, season: 2026 });
    parameters(calls[0]!, { team: '50', season: '2026' });
  });

  it('13 ausencias: clasifica estado y motivo sin confundir Cardiac con Card', async () => {
    const rows = await setup(fixture('injuries')).service.getInjuries({ fixtureId: 9001 });
    expect(rows.map(r => r.kind)).toEqual([
      'suspension', 'suspension', 'suspension', 'suspension', 'injury', 'injury', 'injury',
      'other', 'other', 'other', 'other', 'other', 'other',
    ]);
    expect(rows[0]).toEqual({ player: { id: 1000, name: 'Ausente Demo Sol 0' },
      team: { id: 50, name: 'Costa Demo' }, status: 'out', kind: 'suspension', reason: 'Red Card',
      fixture: { id: 9001, date: '2026-10-19T18:00:00Z' } });
    expect(rows[1]!.status).toBe('doubtful');
    expect(rows[10]!.reason).toBeNull();
  });

  it('14 errors.plan conserva ApiFootballError PLAN_LIMIT aunque HTTP sea 200', async () => {
    const body = fixture('team-last'); body.response = []; body.results = 0;
    body.errors = { plan: 'Free plans do not have access to the Last parameter.' };
    let caught: unknown;
    try { await setup(body).service.getRecentMatches({ teamId: 50, last: 5 }); }
    catch (error) { caught = error; }
    expect(caught).toBeInstanceOf(ApiFootballError);
    expect(caught).toMatchObject({ code: 'PLAN_LIMIT' });
  });
});
