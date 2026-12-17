import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { KNOWN_LEAGUES, seasonFor } from "../config/leagues.js";
import { readOnly, todayOf, type ToolContext } from "./common.js";
import { json, safe } from "./result.js";

export function registerListLeagues(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "list_leagues",
    {
      title: "Ligas principales",
      description:
        "Ids y temporada actual de las ligas principales (Perú, Argentina, Brasil, España, Inglaterra, Italia, Alemania, Champions, Libertadores, Sudamericana y otras). No gasta peticiones. Para otras ligas usa search.",
      inputSchema: {},
      annotations: { ...readOnly, openWorldHint: false },
    },
    safe(async () => {
      const today = todayOf(ctx);
      return json({
        leagues: KNOWN_LEAGUES.map((l) => ({
          id: l.id,
          name: l.name,
          country: l.country,
          type: l.type,
          currentSeason: seasonFor(l.id, today),
        })),
      });
    }),
  );
}
