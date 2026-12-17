/**
 * Ligas que pide el aviso, con su id en API-Football y el mes en que suele empezar su temporada.
 * Sirve para dos cosas sin gastar peticiones:
 *  - la herramienta list_leagues (Claude ve los ids al instante)
 *  - calcular la temporada cuando Claude no la indica
 *
 * Temporada en API-Football = año en que EMPIEZA:
 *  - "calendar": se juega dentro de un año (Perú, Argentina, Brasil, Libertadores). 2026 = 2026.
 *  - "split": cruza dos años (Europa). La 2026-27 es season 2026.
 * startMonth: desde ese mes cuenta la temporada nueva. En Europa es agosto (julio en las copas
 * de la UEFA y en la Liga MX), así que en julio la Premier da la temporada que terminó en mayo.
 * En las de año calendario es 1: cualquier fecha del año es de esa temporada. En enero, antes de
 * que empiece, la tabla o la forma pueden salir vacías; las herramientas lo dicen y sugieren la anterior.
 *
 * Ids: los 10 del aviso están confirmados (20-10-2026); Argon revisa el resto (docs/10-prompt-argon-v2.md).
 */
export type SeasonCalendar = "calendar" | "split";

export interface KnownLeague {
  id: number;
  name: string;
  country: string;
  type: "League" | "Cup";
  calendar: SeasonCalendar;
  /** 1 a 12 */
  startMonth: number;
}

export const KNOWN_LEAGUES: readonly KnownLeague[] = [
  // Las que nombra el aviso
  { id: 281, name: "Liga 1", country: "Peru", type: "League", calendar: "calendar", startMonth: 1 },
  { id: 128, name: "Liga Profesional Argentina", country: "Argentina", type: "League", calendar: "calendar", startMonth: 1 },
  { id: 71, name: "Serie A (Brasileirão)", country: "Brazil", type: "League", calendar: "calendar", startMonth: 1 },
  { id: 140, name: "La Liga", country: "Spain", type: "League", calendar: "split", startMonth: 8 },
  { id: 39, name: "Premier League", country: "England", type: "League", calendar: "split", startMonth: 8 },
  { id: 135, name: "Serie A", country: "Italy", type: "League", calendar: "split", startMonth: 8 },
  { id: 78, name: "Bundesliga", country: "Germany", type: "League", calendar: "split", startMonth: 8 },
  { id: 2, name: "UEFA Champions League", country: "World", type: "Cup", calendar: "split", startMonth: 7 },
  { id: 13, name: "CONMEBOL Libertadores", country: "World", type: "Cup", calendar: "calendar", startMonth: 1 },
  { id: 11, name: "CONMEBOL Sudamericana", country: "World", type: "Cup", calendar: "calendar", startMonth: 1 },
  // "Entre otras"
  { id: 3, name: "UEFA Europa League", country: "World", type: "Cup", calendar: "split", startMonth: 7 },
  { id: 61, name: "Ligue 1", country: "France", type: "League", calendar: "split", startMonth: 8 },
  { id: 94, name: "Primeira Liga", country: "Portugal", type: "League", calendar: "split", startMonth: 8 },
  { id: 88, name: "Eredivisie", country: "Netherlands", type: "League", calendar: "split", startMonth: 8 },
  { id: 262, name: "Liga MX", country: "Mexico", type: "League", calendar: "split", startMonth: 7 },
  { id: 239, name: "Primera A", country: "Colombia", type: "League", calendar: "calendar", startMonth: 1 },
  { id: 265, name: "Primera División", country: "Chile", type: "League", calendar: "calendar", startMonth: 1 },
];

export const findKnownLeague = (id: number) => KNOWN_LEAGUES.find((l) => l.id === id);

/**
 * Temporada de una liga conocida en una fecha dada (YYYY-MM-DD o ISO): la que empezó en el
 * último startMonth. null si la liga no está en la lista.
 */
export function seasonFor(leagueId: number, date: string): number | null {
  const league = findKnownLeague(leagueId);
  if (!league) return null;
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month >= league.startMonth ? year : year - 1;
}
