/**
 * Ventana deslizante en memoria: cuántos usos tuvo una clave en los últimos windowMs.
 * La usan rateLimit.ts (cupo por token) y auth.ts (intentos fallidos por IP).
 *
 * El mapa tiene un tope de claves: si alguien inventa una IP distinta en cada petición,
 * se descartan las claves más viejas en lugar de llenar la memoria (auditoría 02-11-2026, B1).
 */
export class SlidingWindow {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now,
    private readonly maxKeys = 10_000,
  ) {
    // Limpieza periódica para que el mapa no crezca sin fin. unref: no impide cerrar el proceso.
    setInterval(() => {
      const cutoff = this.now() - this.windowMs;
      for (const [key, times] of this.hits) {
        if ((times.at(-1) ?? 0) <= cutoff) this.hits.delete(key);
      }
    }, windowMs).unref();
  }

  /** Cantidad de claves guardadas (para pruebas y diagnóstico). */
  get size(): number {
    return this.hits.size;
  }

  /** Usos dentro de la ventana. No crea la clave si no existe. */
  private recent(key: string): number[] {
    const stored = this.hits.get(key);
    if (!stored) return [];
    const t = this.now();
    const list = stored.filter((x) => x > t - this.windowMs);
    if (list.length === 0) this.hits.delete(key);
    else this.hits.set(key, list);
    return list;
  }

  /** Segundos que faltan para que quepan `cost` usos, o 0 si ya caben. No registra nada. */
  retryAfter(key: string, cost = 1): number {
    const list = this.recent(key);
    if (list.length + cost <= this.limit) return 0;
    if (cost > this.limit) return Math.ceil(this.windowMs / 1000);
    // Hay que esperar a que venzan los usos más viejos que sobran.
    const oldestToExpire = list[list.length + cost - this.limit - 1]!;
    return Math.max(1, Math.ceil((oldestToExpire + this.windowMs - this.now()) / 1000));
  }

  /** Registra `cost` usos y devuelve cuántos quedan. */
  hit(key: string, cost = 1): number {
    const list = this.recent(key);
    if (list.length === 0 && !this.hits.has(key) && this.hits.size >= this.maxKeys) {
      // Map conserva el orden de inserción: la primera clave es la más vieja.
      const oldest = this.hits.keys().next().value;
      if (oldest !== undefined) this.hits.delete(oldest);
    }
    const t = this.now();
    for (let i = 0; i < cost; i++) list.push(t);
    this.hits.set(key, list);
    return Math.max(0, this.limit - list.length);
  }
}

export const tooManyRequests = (retryAfter: number) => ({
  jsonrpc: "2.0",
  error: { code: -32029, message: `Demasiadas peticiones. Intenta de nuevo en ${retryAfter} s.` },
  id: null,
});
