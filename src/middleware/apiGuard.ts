/**
 * Guardia de las peticiones SALIENTES a API-Football (implementa ExternalRequestInterceptor).
 *  - onBeforeRequest: no pasar de N peticiones por minuto y guardar una reserva de la cuota diaria.
 *  - executeWithRetry: reintenta caídas (UPSTREAM) y el límite por minuto, con backoff exponencial y jitter.
 *    Nunca reintenta AUTH, BAD_REQUEST, PLAN_LIMIT ni la cuota diaria agotada.
 *
 * Límites del plan gratis (docs/05-limites-api-football.md): 10 por minuto, 100 por día.
 * Apartado de ChatGPT Astra; lo escribió Claude a pedido de Bryan.
 */
import type { ExternalRequestInterceptor, QuotaStatus } from "../services/apiFootballService.js";
import { ApiFootballError } from "../services/types.js";

export interface ApiGuardOptions {
  perMinute: number;
  /** No gastar las últimas N peticiones del día (para emergencias o pruebas manuales) */
  dailyReserve: number;
  maxRetries: number;
  /** Se lee de forma diferida porque el cliente se crea después que la guardia */
  getQuota: () => QuotaStatus | undefined;
  baseDelayMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createApiGuard(opts: ApiGuardOptions): ExternalRequestInterceptor {
  const { perMinute, dailyReserve, maxRetries, getQuota, baseDelayMs = 1000 } = opts;
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? defaultSleep;
  const random = opts.random ?? Math.random;
  const sent: number[] = [];

  const utcDay = (t: number) => new Date(t).toISOString().slice(0, 10);

  const dailyExhausted = () => {
    const q = getQuota();
    if (q?.requestsRemainingDay === null || q?.requestsRemainingDay === undefined) return false;
    // La cuota se reinicia a las 00:00 UTC: una lectura de un día anterior ya no vale, así que
    // se deja pasar la petición y sus headers traen el saldo nuevo.
    if (q.lastUpdated && q.lastUpdated.slice(0, 10) < utcDay(now())) return false;
    return q.requestsRemainingDay <= dailyReserve;
  };

  /** Cuenta una petición contra los límites o lanza RATE_LIMIT. */
  const admit = () => {
      if (dailyExhausted()) {
        throw new ApiFootballError(
          "RATE_LIMIT",
          `Quedan ${getQuota()?.requestsRemainingDay} peticiones hoy y se reservan ${dailyReserve}. La cuota se reinicia a las 00:00 UTC.`,
        );
      }
      const t = now();
      while (sent.length > 0 && sent[0]! <= t - 60_000) sent.shift();
      if (sent.length >= perMinute) {
        const wait = Math.ceil((sent[0]! + 60_000 - t) / 1000);
        throw new ApiFootballError("RATE_LIMIT", `Límite de ${perMinute} peticiones por minuto hacia API-Football. Intenta en ${wait} s.`);
      }
      sent.push(t);
  };

  return {
    onBeforeRequest: admit,

    async executeWithRetry<T>(fn: () => Promise<T>): Promise<T> {
      for (let attempt = 0; ; attempt++) {
        try {
          return await fn();
        } catch (err) {
          const retryable =
            err instanceof ApiFootballError &&
            (err.code === "UPSTREAM" || (err.code === "RATE_LIMIT" && !dailyExhausted()));
          if (!retryable || attempt >= maxRetries) throw err;
          // 1 s, 2 s, 4 s... más hasta un 30 % al azar para no reintentar todos a la vez
          const delay = baseDelayMs * 2 ** attempt * (1 + random() * 0.3);
          await sleep(delay);
          admit(); // cada reintento también cuenta contra los límites
        }
      }
    },
  };
}
