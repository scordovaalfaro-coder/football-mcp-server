/**
 * Caché en memoria con tiempo de vida. Se pierde al reiniciar; para la demo basta.
 * Base: idea de Gemini (Argon 4); la terminó Claude.
 * Guarda los datos vencidos un tiempo más para poder responder con ellos si la cuota
 * de API-Football se agota o la API se cae (getStale).
 */
interface Entry<T> {
  value: T;
  storedAt: number;
  expiresAt: number;
  ttlSeconds: number;
}

export class TtlCache {
  private readonly store = new Map<string, Entry<unknown>>();

  constructor(
    private readonly maxEntries = 500,
    /** Cuánto se conserva un dato vencido como respaldo */
    private readonly staleGraceSeconds = 24 * 3600,
  ) {}

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) return undefined;
    return entry.value as T;
  }

  /**
   * Devuelve el dato aunque esté vencido, si sigue dentro del margen de respaldo.
   * El margen es 5 veces su tiempo de vida (mínimo 5 min, máximo staleGraceSeconds):
   * así un partido en vivo (60 s) no se muestra "en juego" horas después de terminar.
   */
  getStale<T>(key: string): { value: T; ageSeconds: number } | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    const graceSeconds = Math.min(this.staleGraceSeconds, Math.max(300, entry.ttlSeconds * 5));
    if (entry.expiresAt + graceSeconds * 1000 <= Date.now()) {
      if (entry.expiresAt + this.staleGraceSeconds * 1000 <= Date.now()) this.store.delete(key);
      return undefined;
    }
    return { value: entry.value as T, ageSeconds: Math.round((Date.now() - entry.storedAt) / 1000) };
  }

  set<T>(key: string, value: T, ttlSeconds: number): void {
    // Si se llena, se borra la entrada más antigua (Map conserva el orden de inserción).
    this.store.delete(key);
    if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, { value, storedAt: Date.now(), expiresAt: Date.now() + ttlSeconds * 1000, ttlSeconds });
  }

  clear(): void {
    this.store.clear();
  }
}

/**
 * Tiempos de vida en segundos. Pensados para el plan gratis: 100 peticiones al día
 * y 10 por minuto (ver docs/05-limites-api-football.md).
 * Ejemplo: consultar partidos en vivo cada minuto durante 90 min gastaría ~90 peticiones;
 * con 60 s de caché, varias preguntas seguidas comparten la misma petición.
 */
export const TTL = {
  LIVE: 60,
  FIXTURES: 1800,
  STANDINGS: 6 * 3600,
  TEAM_STATS: 6 * 3600,
  PLAYERS: 12 * 3600,
  SEARCH: 7 * 24 * 3600,
  // Versión 2. Centro del partido según su estado:
  MATCH_LIVE: 60,
  MATCH_UPCOMING: 15 * 60, // las alineaciones salen unos 20-40 min antes
  MATCH_FINISHED: 24 * 3600,
  HEAD_TO_HEAD: 12 * 3600,
  RECENT_MATCHES: 3600,
  INJURIES: 3 * 3600,
} as const;
