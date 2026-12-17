import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FootballService } from "../services/index.js";
import { id, NEED_SEASON, optionalSeason, readOnly, resolveSeason, todayOf, type ToolContext } from "./common.js";
import { fail, json, limited, safe } from "./result.js";
import { playerStatsView } from "./views.js";

export function registerPlayerStats(server: McpServer, service: FootballService, ctx: ToolContext) {
  server.registerTool(
    "get_player_stats",
    {
      title: "Estadísticas de jugadores",
      description:
        "Goles, asistencias, partidos, minutos y nota de jugadores en una temporada. Pide un jugador por id, o los de un equipo, o busca por nombre dentro de un equipo o liga.",
      inputSchema: {
        season: optionalSeason.describe("Año en que empieza la temporada. Obligatorio salvo que leagueId esté en list_leagues"),
        playerId: id("el jugador").optional(),
        teamId: id("el equipo").optional(),
        leagueId: id("la liga").optional(),
        search: z.string().trim().min(4).max(60).optional().describe("Apellido del jugador (mínimo 4 letras); requiere teamId o leagueId"),
      },
      annotations: readOnly,
    },
    safe(async (args) => {
      if (!args.playerId && !args.teamId && !args.leagueId) return fail("INVALID_INPUT", "Indica playerId, teamId o leagueId.");
      if (args.search && !args.teamId && !args.leagueId) return fail("INVALID_INPUT", "Para buscar por nombre indica también teamId o leagueId.");
      const season = resolveSeason(args.leagueId, args.season, todayOf(ctx));
      if (!season) return fail("INVALID_INPUT", NEED_SEASON);
      const { items, ...meta } = limited(await service.getPlayerStats({ ...args, season }));
      return json({ ...meta, players: items.map(playerStatsView) });
    }),
  );
}
