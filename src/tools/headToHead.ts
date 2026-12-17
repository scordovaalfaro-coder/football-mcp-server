import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FootballService } from "../services/index.js";
import { headToHead } from "./analysis.js";
import { id, readOnly, timezone } from "./common.js";
import { fail, json, safe } from "./result.js";
import { matchView } from "./views.js";

export function registerHeadToHead(server: McpServer, service: FootballService) {
  server.registerTool(
    "get_head_to_head",
    {
      title: "Historial entre dos equipos (H2H)",
      description:
        "Últimos enfrentamientos terminados entre dos equipos (10 por defecto) con un resumen: victorias de cada uno, empates, goles, ambos marcan, más de 2.5 y goles en el primer tiempo. El resumen se cuenta desde teamA, con resultados y goles a los 90 minutos (sin prórroga). En cada partido, goals incluye la prórroga, fulltime es el marcador a los 90 y penalty la tanda.",
      inputSchema: {
        teamA: id("el primer equipo"),
        teamB: id("el segundo equipo"),
        last: z.number().int().min(1).max(20).default(10).describe("Cuántos partidos (1 a 20). Por defecto 10"),
        timezone,
      },
      annotations: readOnly,
    },
    safe(async ({ teamA, teamB, last, timezone: tz }) => {
      if (teamA === teamB) return fail("INVALID_INPUT", "teamA y teamB deben ser equipos distintos.");
      const matches = await service.getHeadToHead({ teamA, teamB, last, timezone: tz });
      const { summary, matches: counted } = headToHead(teamA, teamB, matches.slice(0, last));
      const first = counted[0];
      const nameOf = (teamId: number) => (first ? [first.home, first.away].find((t) => t.id === teamId) : undefined) ?? { id: teamId };
      return json({ teamA: nameOf(teamA), teamB: nameOf(teamB), summary, matches: counted.map(matchView) });
    }),
  );
}
