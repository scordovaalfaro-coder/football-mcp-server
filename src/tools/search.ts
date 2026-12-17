import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FootballService } from "../services/index.js";
import { readOnly } from "./common.js";
import { fail, json, limited, safe } from "./result.js";
import { leagueView, teamView } from "./views.js";

export function registerSearch(server: McpServer, service: FootballService) {
  server.registerTool(
    "search",
    {
      title: "Buscar equipo o liga",
      description:
        "Busca equipos o ligas por nombre y país, y devuelve sus ids. Las demás herramientas piden ids, no nombres. Para las ligas principales usa antes list_leagues, que no gasta peticiones.",
      inputSchema: {
        type: z.enum(["team", "league"]).describe("Qué buscar"),
        name: z.string().trim().min(3).max(80).optional().describe("Nombre o parte del nombre (mínimo 3 letras). Obligatorio para equipos"),
        country: z.string().trim().max(60).optional().describe("País en inglés, p. ej. Peru, Spain, England"),
      },
      annotations: readOnly,
    },
    safe(async ({ type, name, country }) => {
      if (type === "team") {
        if (!name) return fail("INVALID_INPUT", "Para buscar un equipo indica name (mínimo 3 letras).");
        const { items, ...meta } = limited(await service.searchTeams({ name, country }));
        return json({ type, ...meta, results: items.map(teamView) });
      }
      if (!name && !country) return fail("INVALID_INPUT", "Para buscar ligas indica name, country o ambos.");
      const { items, ...meta } = limited(await service.searchLeagues({ name, country }));
      return json({ type, ...meta, results: items.map(leagueView) });
    }),
  );
}
