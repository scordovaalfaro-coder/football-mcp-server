import { describe, expect, it } from "vitest";
import { createApiGuard } from "../src/middleware/apiGuard.js";
import type { QuotaStatus } from "../src/services/apiFootballService.js";
import { ApiFootballError } from "../src/services/types.js";

const quota = (remainingDay: number | null): QuotaStatus => ({
  requestsRemainingDay: remainingDay,
  requestsLimitDay: 100,
  requestsRemainingMinute: null,
  requestsLimitMinute: 10,
  lastUpdated: null,
});

function guard(opts: { remainingDay?: number | null; perMinute?: number; maxRetries?: number } = {}) {
  let t = 0;
  const sleeps: number[] = [];
  const g = createApiGuard({
    perMinute: opts.perMinute ?? 8,
    dailyReserve: 5,
    maxRetries: opts.maxRetries ?? 2,
    getQuota: () => quota(opts.remainingDay ?? null),
    now: () => t,
    sleep: async (ms) => void sleeps.push(ms),
    random: () => 0,
  });
  return { g, sleeps, advance: (ms: number) => (t += ms) };
}

describe("guardia hacia API-Football", () => {
  it("no deja pasar más de N peticiones por minuto", async () => {
    const { g, advance } = guard({ perMinute: 2 });
    await g.onBeforeRequest!("/teams");
    await g.onBeforeRequest!("/teams");
    expect(() => g.onBeforeRequest!("/teams")).toThrow(/2 peticiones por minuto/);
    advance(60_001);
    expect(() => g.onBeforeRequest!("/teams")).not.toThrow();
  });

  it("respeta la reserva diaria", () => {
    const { g } = guard({ remainingDay: 5 });
    expect(() => g.onBeforeRequest!("/teams")).toThrow(ApiFootballError);
    expect(guard({ remainingDay: 6 }).g.onBeforeRequest!("/teams")).toBeUndefined();
  });

  it("la reserva diaria deja de frenar al cambiar el día UTC (la API reinicia la cuota a las 00:00 UTC)", () => {
    const read = (lastUpdated: string) =>
      createApiGuard({
        perMinute: 8,
        dailyReserve: 5,
        maxRetries: 0,
        getQuota: () => ({ ...quota(5), lastUpdated }),
        now: () => Date.parse("2026-10-21T00:10:00Z"),
      });
    expect(() => read("2026-10-21T00:05:00.000Z").onBeforeRequest!("/teams")).toThrow(ApiFootballError);
    expect(read("2026-10-20T23:50:00.000Z").onBeforeRequest!("/teams")).toBeUndefined();
  });

  it("reintenta caídas con backoff exponencial", async () => {
    const { g, sleeps } = guard();
    let calls = 0;
    const result = await g.executeWithRetry!(async () => {
      calls++;
      if (calls < 3) throw new ApiFootballError("UPSTREAM", "caída");
      return "ok";
    }, "/teams");
    expect(result).toBe("ok");
    expect(calls).toBe(3);
    expect(sleeps).toEqual([1000, 2000]);
  });

  it("se rinde después de maxRetries", async () => {
    const { g } = guard({ maxRetries: 1 });
    let calls = 0;
    await expect(
      g.executeWithRetry!(async () => {
        calls++;
        throw new ApiFootballError("UPSTREAM", "caída");
      }, "/teams"),
    ).rejects.toThrow("caída");
    expect(calls).toBe(2);
  });

  it("no reintenta errores de clave, parámetros, plan ni cuota diaria agotada", async () => {
    for (const code of ["AUTH", "BAD_REQUEST", "PLAN_LIMIT"] as const) {
      const { g } = guard();
      let calls = 0;
      await expect(g.executeWithRetry!(async () => (calls++, Promise.reject(new ApiFootballError(code, code))), "/x")).rejects.toThrow();
      expect(calls).toBe(1);
    }
    const { g } = guard({ remainingDay: 0 });
    let calls = 0;
    await expect(g.executeWithRetry!(async () => (calls++, Promise.reject(new ApiFootballError("RATE_LIMIT", "día"))), "/x")).rejects.toThrow();
    expect(calls).toBe(1);
  });

  it("los reintentos también cuentan contra el límite por minuto", async () => {
    const { g } = guard({ perMinute: 2, maxRetries: 5 });
    g.onBeforeRequest!("/teams");
    let calls = 0;
    await expect(
      g.executeWithRetry!(async () => {
        calls++;
        throw new ApiFootballError("UPSTREAM", "caída");
      }, "/teams"),
    ).rejects.toThrow(/por minuto/);
    expect(calls).toBe(2);
  });
});
