import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FootballService } from "../services/index.js";
import { teamForm } from "./analysis.js";
import { id, NEED_SEASON, optionalSeason, readOnly, resolveSeason, timezone, todayOf, type ToolContext } from "./common.js";
import { fail, json, safe } from "./result.js";

export function registerTeamForm(server: McpServer, service: FootballService, ctx: ToolContext) {
  server.registerTool(
    "get_team_form",
    {
      title: "Forma reciente de un equipo",
      description:
        "Últimos partidos terminados de un equipo (5 por defecto) con resultado, goles y goles en el primer tiempo, más un resumen: forma (W/D/L, del más reciente al más antiguo), promedios, ambos marcan, más de 2.5 y estadísticas del primer tiempo. Con leagueId cuenta solo esa liga. Resultados y goles a los 90 minutos: en partidos con prórroga o penales (status AET o PEN) no cuenta la prórroga.",
      inputSchema: {
        teamId: id("el equipo"),
        last: z.number().int().min(1).max(20).default(5).describe("Cuántos partidos (1 a 20). Por defecto 5"),
        leagueId: id("la liga").optional().describe("Solo partidos de esta liga"),
        season: optionalSeason,
        timezone,
      },
      annotations: readOnly,
    },
    safe(async ({ teamId, last, leagueId, season: given, timezone: tz }) => {
      const season = resolveSeason(leagueId, given, todayOf(ctx));
      if (leagueId && !season) return fail("INVALID_INPUT", NEED_SEASON);
      const matches = await service.getRecentMatches({ teamId, last, leagueId, season, timezone: tz });
      const { summary, matches: rows } = teamForm(teamId, matches.slice(0, last));
      const first = matches[0];
      const team = (first ? [first.home, first.away].find((t) => t.id === teamId) : undefined) ?? { id: teamId };
      const note =
        summary.played > 0
          ? null
          : season
            ? `Sin partidos terminados en la temporada ${season}${leagueId ? " de esa liga" : ""}. Si recién empieza, prueba con season ${season - 1} o sin leagueId.`
            : "Sin partidos terminados recientes para este equipo.";
      return json({ team, summary, note, matches: rows });
    }),
  );
}
