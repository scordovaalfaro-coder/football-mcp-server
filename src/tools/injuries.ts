import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Absence } from "../schemas/index.js";
import type { FootballService } from "../services/index.js";
import { fixtureId, id, isoDate, optionalSeason, readOnly, resolveSeason, todayOf, type ToolContext } from "./common.js";
import { fail, json, limited, safe } from "./result.js";
import { absenceView } from "./views.js";

/** Con equipo o liga la API devuelve bajas de muchos partidos: nos quedamos con el más reciente de cada equipo. */
function latestPerTeam(items: Absence[]): Absence[] {
  const latest = new Map<number, string>();
  for (const a of items) {
    const date = a.fixture?.date ?? "";
    if (date > (latest.get(a.team.id) ?? "")) latest.set(a.team.id, date);
  }
  const seen = new Set<string>();
  return items.filter((a) => {
    if ((a.fixture?.date ?? "") !== (latest.get(a.team.id) ?? "")) return false;
    const key = `${a.team.id}:${a.player.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Sin bajas puede ser "nadie falta", "no hay partidos ese día" o "la API no cubre esa liga": se dice cuál puede ser. */
function emptyMessage(p: { fixtureId?: number; teamId?: number; leagueId?: number; season?: number; date?: string }): string {
  const coverage = "o la API no tiene datos de lesiones de esa liga";
  if (p.fixtureId) return `No hay bajas reportadas para el partido ${p.fixtureId}: nadie falta, todavía no se publican, ${coverage}.`;
  if (p.date) {
    return `No hay bajas reportadas para partidos del ${p.date}${p.leagueId ? " en esa liga" : " de ese equipo"}: puede que no jueguen ese día ${coverage}. Prueba con la fecha de la próxima jornada (get_fixtures) o con el fixtureId del partido.`;
  }
  return `No hay bajas reportadas de ese equipo en la temporada ${p.season}: nadie falta ${coverage}.`;
}

export function registerInjuries(server: McpServer, service: FootballService, ctx: ToolContext) {
  server.registerTool(
    "get_injuries",
    {
      title: "Lesionados y sancionados",
      description:
        "Jugadores que no juegan (status out) o están en duda (doubtful), por lesión (kind injury) o sanción (kind suspension). Lo más preciso es pasar el fixtureId del partido. Con teamId o leagueId devuelve el último reporte de cada equipo. Las bajas se reportan por partido: con leagueId solo salen las de los partidos de esa fecha (hoy por defecto). La API no tiene lesiones de todas las ligas.",
      inputSchema: {
        fixtureId: fixtureId.optional(),
        teamId: id("el equipo").optional(),
        leagueId: id("la liga").optional(),
        season: optionalSeason,
        date: isoDate.optional().describe("Fecha de los partidos, YYYY-MM-DD. Con leagueId, por defecto hoy"),
      },
      annotations: readOnly,
    },
    safe(async (args) => {
      if (!args.fixtureId && !args.teamId && !args.leagueId) return fail("INVALID_INPUT", "Indica fixtureId (recomendado), teamId o leagueId.");
      const today = todayOf(ctx);
      let params;
      if (args.fixtureId) {
        params = { fixtureId: args.fixtureId };
      } else {
        const season = resolveSeason(args.leagueId, args.season, args.date ?? today);
        if (!season) return fail("INVALID_INPUT", "Indica season (o un leagueId de list_leagues), o mejor el fixtureId del partido.");
        params = args.teamId
          ? { teamId: args.teamId, season, date: args.date }
          : { leagueId: args.leagueId, season, date: args.date ?? today };
      }
      const raw = await service.getInjuries(params);
      if (raw.length === 0) return json({ found: false, message: emptyMessage(params) });
      const absences = args.fixtureId ? raw : latestPerTeam(raw);
      const fixtures = [...new Map(absences.flatMap((a) => (a.fixture ? [[a.fixture.id, a.fixture]] : []))).values()];
      const { items, ...meta } = limited(absences, 40);
      return json({ ...meta, fixtures, absences: items.map(absenceView) });
    }),
  );
}
