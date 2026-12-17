/**
 * Punto de entrada de services/. index.ts solo importa createFootballService de aquí.
 */
import type { Env } from "../config/env.js";
import { createApiGuard } from "../middleware/apiGuard.js";
import { createApiFootballService } from "./apiFootballService.js";
import { createMockFootballService } from "./mockService.js";
import type { FootballService } from "./types.js";

export * from "./types.js";

export function createFootballService(env: Env): FootballService {
  if (env.USE_MOCK) return createMockFootballService();

  // La guardia necesita leer la cuota del cliente, y el cliente necesita la guardia.
  let client: ReturnType<typeof createApiFootballService> | undefined;
  const interceptor = createApiGuard({
    perMinute: env.API_FOOTBALL_PER_MINUTE,
    dailyReserve: env.API_FOOTBALL_DAILY_RESERVE,
    maxRetries: env.API_FOOTBALL_MAX_RETRIES,
    getQuota: () => client?.getQuotaStatus(),
  });
  client = createApiFootballService({
    apiKey: env.API_FOOTBALL_KEY,
    baseUrl: env.API_FOOTBALL_BASE_URL,
    timeoutMs: env.API_FOOTBALL_TIMEOUT_MS,
    interceptor,
  });
  return client;
}
