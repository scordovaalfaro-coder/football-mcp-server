import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FootballService } from "../services/index.js";
import { id, isoDate, optionalSeason, readOnly, resolveSeason, timezone } from "./common.js";
import { fail, json, limited, safe } from "./result.js";
import { matchView } from "./views.js";

export function registerFixtures(server: McpServer, service: FootballService) {
  server.registerTool(
    "get_fixtures",
    {
      title: "Partidos por fecha y liga",
      description:
        "Partidos de una fecha o de un rango de fechas, con hora, estado y marcador. Filtra por liga o equipo (con equipo, indica season). Devuelve el id de cada partido para las demás herramientas.",
      inputSchema: {
        date: isoDate.optional().describe("Un día, YYYY-MM-DD"),
        from: isoDate.optional().describe("Inicio del rango, YYYY-MM-DD"),
        to: isoDate.optional().describe("Fin del rango, YYYY-MM-DD"),
        leagueId: id("la liga").optional(),
        teamId: id("el equipo").optional(),
        season: optionalSeason,
        timezone,
      },
      annotations: readOnly,
    },
    safe(async (args) => {
      if (!args.date && !(args.from && args.to)) return fail("INVALID_INPUT", "Indica date, o bien from y to.");
      if (args.date && (args.from || args.to)) return fail("INVALID_INPUT", "Usa date o el rango from/to, no ambos.");
      if (args.from && args.to && args.from > args.to) return fail("INVALID_INPUT", "from debe ser anterior o igual a to.");
      // API-Football exige season al filtrar por liga o equipo junto con una fecha.
      const season = resolveSeason(args.leagueId, args.season, (args.date ?? args.from)!);
      if ((args.leagueId || args.teamId) && !season) {
        return fail("INVALID_INPUT", "Al filtrar por equipo, o por una liga que no está en list_leagues, indica season.");
      }
      // Con season calculada, un rango que cruza dos temporadas devolvería solo la primera.
      if (args.leagueId && args.season === undefined && args.to && resolveSeason(args.leagueId, undefined, args.to) !== season) {
        return fail("INVALID_INPUT", "El rango cruza dos temporadas de esa liga: acórtalo o indica season.");
      }
      const { items, ...meta } = limited(await service.getFixtures({ ...args, season }));
      return json({ ...meta, matches: items.map(matchView) });
    }),
  );
}
