import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FootballService } from "../services/index.js";
import { id, NEED_SEASON, optionalSeason, readOnly, resolveSeason, todayOf, type ToolContext } from "./common.js";
import { fail, json, safe } from "./result.js";
import { standingsView } from "./views.js";

export function registerStandings(server: McpServer, service: FootballService, ctx: ToolContext) {
  server.registerTool(
    "get_standings",
    {
      title: "Tabla de posiciones",
      description: "Tabla de una liga: posición, puntos, PJ, G/E/P, goles y forma. En copas devuelve una tabla por grupo.",
      inputSchema: { leagueId: id("la liga"), season: optionalSeason },
      annotations: readOnly,
    },
    safe(async ({ leagueId, season: given }) => {
      const season = resolveSeason(leagueId, given, todayOf(ctx));
      if (!season) return fail("INVALID_INPUT", NEED_SEASON);
      const s = await service.getStandings({ leagueId, season });
      return json(s ? standingsView(s) : { found: false, message: `No hay tabla para la liga ${leagueId} en la temporada ${season}. Si todavía no empieza, prueba con season ${season - 1}.` });
    }),
  );
}
