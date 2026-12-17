import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FootballService } from "../services/index.js";
import { id, readOnly } from "./common.js";
import { json, limited, safe } from "./result.js";
import { eventView, isKeyEvent, matchView } from "./views.js";

export function registerLiveMatches(server: McpServer, service: FootballService) {
  server.registerTool(
    "get_live_matches",
    {
      title: "Partidos en vivo",
      description:
        "Partidos que se juegan ahora: marcador, minuto, goles y expulsiones. Filtra por liga. Para estadísticas, alineaciones o todos los eventos de uno, usa su id con get_match_stats, get_match_lineups o get_match_events.",
      inputSchema: { leagueId: id("la liga").optional() },
      annotations: readOnly,
    },
    safe(async ({ leagueId }) => {
      const { items, ...meta } = limited(await service.getLiveMatches({ leagueId }));
      return json({
        ...meta,
        matches: items.map((m) => ({ ...matchView(m), keyEvents: m.events.filter(isKeyEvent).map(eventView) })),
      });
    }),
  );
}
