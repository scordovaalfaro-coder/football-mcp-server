/**
 * Centro del partido: alineaciones, estadísticas (con xG) y eventos.
 * Las tres herramientas usan service.getMatchDetails, que es UNA petición a la API
 * y queda en caché: pedir las tres seguidas gasta una sola petición.
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { MatchDetails } from "../schemas/index.js";
import type { FootballService } from "../services/index.js";
import { fixtureId, readOnly, timezone } from "./common.js";
import { json, limited, safe } from "./result.js";
import { eventView, lineupView, matchStatsView, matchView } from "./views.js";

const MAX_EVENTS = 100;

const notFound = (id: number) => json({ found: false, message: `No existe el partido ${id}. Búscalo con get_fixtures.` });
const notStarted = (m: MatchDetails) => ["NS", "TBD"].includes(m.status.short);

export function registerMatchCenter(server: McpServer, service: FootballService) {
  server.registerTool(
    "get_match_lineups",
    {
      title: "Alineaciones confirmadas",
      description: "Once titular, suplentes, formación y DT de cada equipo en un partido. La API las publica unos 20 a 40 minutos antes del inicio.",
      inputSchema: { fixtureId, timezone },
      annotations: readOnly,
    },
    safe(async ({ fixtureId: id, timezone: tz }) => {
      const m = await service.getMatchDetails({ fixtureId: id, timezone: tz });
      if (!m) return notFound(id);
      const available = m.lineups.length > 0;
      return json({
        match: matchView(m),
        available,
        note: available ? null : "Todavía no hay alineaciones confirmadas para este partido.",
        lineups: m.lineups.map(lineupView),
      });
    }),
  );

  server.registerTool(
    "get_match_stats",
    {
      title: "Estadísticas del partido (en vivo)",
      description:
        "Posesión, remates (total, al arco, fuera, bloqueados), xG si existe, córners, faltas, fueras de juego, tarjetas, atajadas y pases de cada equipo. Sirve en vivo y para partidos terminados. Un conteo que no aparece (p. ej. redCards) casi siempre es 0: la API manda vacío en vez de cero.",
      inputSchema: { fixtureId, timezone },
      annotations: readOnly,
    },
    safe(async ({ fixtureId: id, timezone: tz }) => {
      const m = await service.getMatchDetails({ fixtureId: id, timezone: tz });
      if (!m) return notFound(id);
      const available = m.statistics.length > 0;
      const hasXg = m.statistics.some((s) => s.expectedGoals !== null);
      const note = !available
        ? notStarted(m)
          ? "El partido todavía no empieza."
          : "La API no tiene estadísticas para este partido."
        : hasXg
          ? null
          : "xG no disponible para este partido.";
      return json({ match: matchView(m), available, note, teams: m.statistics.map(matchStatsView) });
    }),
  );

  server.registerTool(
    "get_match_events",
    {
      title: "Eventos del partido",
      description: "Goles, tarjetas, cambios y VAR con su minuto, en orden. Filtra por tipo si solo quieres, por ejemplo, goles y tarjetas.",
      inputSchema: {
        fixtureId,
        types: z
          .array(z.enum(["goal", "card", "subst", "var"]))
          .optional()
          .describe("Tipos a incluir. Por defecto todos"),
        timezone,
      },
      annotations: readOnly,
    },
    safe(async ({ fixtureId: id, types, timezone: tz }) => {
      const m = await service.getMatchDetails({ fixtureId: id, timezone: tz });
      if (!m) return notFound(id);
      const wanted = types && types.length > 0 ? new Set<string>(types) : null;
      const events = m.events.filter((e) => !wanted || wanted.has(e.type.toLowerCase()));
      // Tope como en las demás listas; un partido real no pasa de unos 60 eventos.
      const { items, ...meta } = limited(events, MAX_EVENTS);
      return json({ match: matchView(m), ...meta, events: items.map(eventView) });
    }),
  );
}
