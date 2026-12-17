import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FootballService } from "../services/index.js";
import { id, NEED_SEASON, optionalSeason, readOnly, resolveSeason, todayOf, type ToolContext } from "./common.js";
import { fail, json, safe } from "./result.js";
import { teamStatsView } from "./views.js";

export function registerTeamStats(server: McpServer, service: FootballService, ctx: ToolContext) {
  server.registerTool(
    "get_team_stats",
    {
      title: "Estadísticas de un equipo en la temporada",
      description: "Resumen de un equipo en una liga y temporada: forma, resultados, goles, porterías a cero y partidos sin marcar.",
      inputSchema: { teamId: id("el equipo"), leagueId: id("la liga"), season: optionalSeason },
      annotations: readOnly,
    },
    safe(async ({ teamId, leagueId, season: given }) => {
      const season = resolveSeason(leagueId, given, todayOf(ctx));
      if (!season) return fail("INVALID_INPUT", NEED_SEASON);
      const t = await service.getTeamStats({ teamId, leagueId, season });
      return json(t ? teamStatsView(t) : { found: false, message: "No hay estadísticas para ese equipo, liga y temporada." });
    }),
  );
}
