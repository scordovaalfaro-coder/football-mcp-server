// Demo en el navegador: habla con /mcp igual que Claude (JSON-RPC por HTTP con el token).
// Todo se pinta con textContent: nada de lo que llega del servidor se interpreta como HTML.

const TOKEN_KEY = "mcp-football-demo-token";

const GROUPS = [
  ["Empezar", ["list_leagues", "search"]],
  ["Partidos", ["get_fixtures", "get_live_matches"]],
  ["Centro del partido", ["get_match_lineups", "get_match_stats", "get_match_events"]],
  ["Antes del partido", ["get_head_to_head", "get_team_form", "get_standings", "get_injuries"]],
  ["Temporada", ["get_team_stats", "get_player_stats"]],
];

const SHORT = {
  list_leagues: "Ligas principales",
  search: "Buscar equipo o liga",
  get_fixtures: "Partidos por fecha",
  get_live_matches: "En vivo",
  get_match_lineups: "Alineaciones",
  get_match_stats: "Estadísticas y xG",
  get_match_events: "Eventos del partido",
  get_head_to_head: "Historial H2H",
  get_team_form: "Forma reciente",
  get_standings: "Tabla de posiciones",
  get_injuries: "Lesionados y sancionados",
  get_team_stats: "Equipo en la temporada",
  get_player_stats: "Jugadores",
};

// Número de la función en la lista de 9 que pide el proyecto.
const FUNCTION_NO = {
  get_fixtures: 1, get_live_matches: 1, get_match_lineups: 2, get_match_stats: 3, get_match_events: 4,
  get_head_to_head: 5, get_team_form: 6, get_standings: 7, get_injuries: 8, search: 9, list_leagues: 9,
};

const LABELS = {
  type: "Qué buscar", name: "Nombre", country: "País", date: "Fecha", from: "Desde", to: "Hasta",
  leagueId: "Liga (id)", teamId: "Equipo (id)", season: "Temporada", timezone: "Zona horaria",
  fixtureId: "Partido (id)", types: "Tipos de evento", teamA: "Equipo A (id)", teamB: "Equipo B (id)",
  last: "Cuántos partidos", playerId: "Jugador (id)", search: "Apellido",
};

const ENUM_LABELS = { team: "Equipo", league: "Liga", goal: "Goles", card: "Tarjetas", subst: "Cambios", var: "VAR" };

const TIMEZONES = [
  "America/Lima", "America/Bogota", "America/Mexico_City", "America/Argentina/Buenos_Aires",
  "America/Santiago", "America/Sao_Paulo", "Europe/Madrid", "UTC",
];

// Ejemplos con los ids de los datos de prueba y, con la API real, temporadas del plan gratis (2022 a 2024).
const EXAMPLES = {
  mock: {
    list_leagues: [{ label: "Ver todas", args: {} }],
    search: [
      { label: "Alianza Lima", args: { type: "team", name: "Alianza" } },
      { label: "Ligas de Perú", args: { type: "league", country: "Peru" } },
    ],
    get_fixtures: [
      { label: "22 oct 2026 · Liga 1", args: { date: "2026-10-22", leagueId: 281, timezone: "America/Lima" } },
      { label: "Rango de fechas", args: { from: "2026-10-19", to: "2026-10-25", leagueId: 281 } },
    ],
    get_live_matches: [{ label: "Todos", args: {} }, { label: "Solo Liga 1", args: { leagueId: 281 } }],
    get_match_lineups: [{ label: "Partido en vivo", args: { fixtureId: 900001 } }],
    get_match_stats: [{ label: "Partido en vivo", args: { fixtureId: 900001 } }],
    get_match_events: [
      { label: "Todos los eventos", args: { fixtureId: 900001 } },
      { label: "Solo goles y tarjetas", args: { fixtureId: 900001, types: ["goal", "card"] } },
    ],
    get_head_to_head: [
      { label: "Alianza vs Universitario", args: { teamA: 2539, teamB: 2553 } },
      { label: "Últimos 2", args: { teamA: 2539, teamB: 2553, last: 2 } },
    ],
    get_team_form: [
      { label: "Alianza Lima", args: { teamId: 2539 } },
      { label: "Últimos 3", args: { teamId: 2539, last: 3 } },
    ],
    get_standings: [
      { label: "Liga 1", args: { leagueId: 281 } },
      { label: "Temporada sin datos", args: { leagueId: 281, season: 2023 } },
    ],
    get_injuries: [
      { label: "Próximo partido", args: { fixtureId: 900002 } },
      { label: "Alianza 2026", args: { teamId: 2539, season: 2026 } },
    ],
    get_team_stats: [{ label: "Alianza en Liga 1", args: { teamId: 2539, leagueId: 281, season: 2026 } }],
    get_player_stats: [{ label: "Plantel de Alianza", args: { teamId: 2539, season: 2026 } }],
  },
  real: {
    list_leagues: [{ label: "Ver todas", args: {} }],
    search: [
      { label: "Alianza Lima", args: { type: "team", name: "Alianza", country: "Peru" } },
      { label: "Ligas de Perú", args: { type: "league", country: "Peru" } },
    ],
    get_fixtures: [
      { label: "Liga 1 · agosto 2024", args: { from: "2024-08-01", to: "2024-08-31", leagueId: 281, season: 2024, timezone: "America/Lima" } },
    ],
    get_live_matches: [{ label: "Todos", args: {} }],
    get_standings: [
      { label: "Liga 1 · 2024", args: { leagueId: 281, season: 2024 } },
      { label: "La Liga · 2023", args: { leagueId: 140, season: 2023 } },
    ],
    get_team_stats: [{ label: "Alianza 2024", args: { teamId: 2539, leagueId: 281, season: 2024 } }],
    get_player_stats: [{ label: "Alianza 2024", args: { teamId: 2539, season: 2024 } }],
    get_injuries: [{ label: "Alianza 2024", args: { teamId: 2539, season: 2024 } }],
  },
};

const LIVE = new Set(["1H", "HT", "2H", "ET", "BT", "P", "LIVE", "INT", "SUSP"]);
const STATUS_TEXT = {
  NS: "Por jugar", TBD: "Por definir", FT: "Final", AET: "Final (prórroga)", PEN: "Final (penales)",
  PST: "Aplazado", CANC: "Cancelado", ABD: "Suspendido", AWD: "Por mesa", WO: "W.O.", HT: "Descanso",
};
const DETAIL_TEXT = {
  "Normal Goal": "Gol", "Own Goal": "Autogol", Penalty: "Penal", "Missed Penalty": "Penal fallado",
  "Yellow Card": "Amarilla", "Red Card": "Roja", "Second Yellow card": "Doble amarilla",
};
// Motivos de tarjeta que API-Football manda en inglés; los que no estén aquí se muestran tal cual.
const COMMENT_TEXT = {
  Foul: "Falta", "Violent conduct": "Conducta violenta", Argument: "Protesta", "Time wasting": "Pérdida de tiempo",
  Handball: "Mano", "Unsportsmanlike conduct": "Conducta antideportiva", "Professional foul last man": "Falta de último hombre",
  Simulation: "Simulación", Roughing: "Juego brusco", "Serious foul": "Falta grave", "Off the ball foul": "Falta sin balón",
};
const RESULT_TEXT = { W: "G", D: "E", L: "P" };

const state = { token: "", tools: [], current: null, mode: "mock", rpcId: 0, leagues: [] };

const $ = (sel) => document.querySelector(sel);

// Estado visual: no participa en JSON-RPC ni cambia las respuestas del servidor.
let skeletonTimer;
let entranceTimer;
const graphemes = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("es", { granularity: "grapheme" }) : null;

function pipeline(phase, ms) {
  $("#pipeline").dataset.phase = phase;
  $("#flow-claude").dataset.state = phase === "success" ? "done" : "idle";
  $("#flow-mcp").dataset.state = phase === "loading" ? "active" : phase === "success" ? "done" : "idle";
  $("#flow-api").dataset.state = phase === "success" ? "done" : "idle";
  $("#flow-operation").textContent = phase === "loading" ? "Consultando…" : phase === "success" ? "Resultado recibido" : phase === "error" ? "Revisa el aviso" : "Listo para consultar";
  $("#flow-source").textContent = `${state.mode === "mock" ? "Datos de ejemplo" : "API-Football"}${ms != null ? ` · ${ms} ms` : ""}`;
}

function setAccess(connected) {
  $("#token-access").dataset.connected = String(connected);
  $("#access-title").textContent = connected ? "Acceso conectado" : "Conectar el servidor";
  $("#token-access").open = !connected;
  if (connected) {
    $("#token").type = "password";
    $("#toggle-token").setAttribute("aria-pressed", "false");
    $("#toggle-token").setAttribute("aria-label", "Mostrar el token");
  }
}

function beginQuery() {
  clearTimeout(skeletonTimer);
  pipeline("loading");
  const label = `Consultando: ${state.current.title ?? SHORT[state.current.name] ?? state.current.name}`;
  $("#live-message").textContent = label;
  $("#loading-label").textContent = label;
  $("#result").setAttribute("aria-busy", "true");
  document.querySelectorAll(".tool-btn, .chip, #clear").forEach((b) => { b.disabled = true; });
  skeletonTimer = setTimeout(() => {
    show($("#result"), false);
    show($("#loading-result"), true);
  }, 300);
}

function endQuery() {
  clearTimeout(skeletonTimer);
  show($("#loading-result"), false);
  $("#result").removeAttribute("aria-busy");
  document.querySelectorAll(".tool-btn, .chip, #clear").forEach((b) => { b.disabled = false; });
}

function activateTab(tab, focus = false) {
  document.querySelectorAll(".tabs button").forEach((t) => {
    const active = t === tab;
    t.setAttribute("aria-selected", String(active));
    t.tabIndex = active ? 0 : -1;
  });
  document.querySelectorAll(".tab").forEach((panel) => { panel.hidden = panel.id !== `tab-${tab.dataset.tab}`; });
  if (focus) tab.focus();
}

function enterResult() {
  clearTimeout(entranceTimer);
  const view = $("#tab-view");
  const root = view.firstElementChild;
  if (!root) return;
  const blocks = root.matches(".matches") ? [...root.children] : root.matches(".match, .notice, .table-wrap, pre") ? [root] : [...root.children];
  const entering = blocks.slice(0, 4);
  entering.forEach((el) => {
    el.classList.add("is-new");
    el.addEventListener("transitionend", () => el.classList.remove("is-new"), { once: true });
  });
  entranceTimer = setTimeout(() => entering.forEach((el) => el.classList.remove("is-new")), 450);
}

function teamLabel(name, home) {
  const words = String(name ?? "").trim().split(/\s+/u).filter(Boolean);
  const first = (word) => graphemes ? [...graphemes.segment(word)][0]?.segment ?? "" : Array.from(word)[0] ?? "";
  const initials = words.length ? [first(words[0]), ...(words.length > 1 ? [first(words.at(-1))] : [])].join("").toLocaleUpperCase("es") : "FC";
  return h("div", { class: `team-name${home ? " home" : ""}`, dir: "auto" },
    h("span", { class: "crest", text: initials, "aria-hidden": "true" }),
    h("span", { text: name ?? "Equipo sin nombre" }));
}

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === "class") el.className = value;
      else if (key === "text") el.textContent = value;
      else if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
      else el.setAttribute(key, value === true ? "" : String(value));
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : String(kid));
  }
  return el;
}

const show = (el, visible) => { el.hidden = !visible; };
const num = (v) => (v == null ? "–" : String(v));

function storage(action, value) {
  try {
    if (action === "get") return sessionStorage.getItem(TOKEN_KEY) ?? "";
    if (action === "set") sessionStorage.setItem(TOKEN_KEY, value);
    if (action === "del") sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Sin almacenamiento (ventana privada, bloqueado): el token solo vive en el campo.
  }
  return "";
}

// ---------- Conexión con el servidor ----------

class DemoError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

function parseMessages(text, contentType) {
  if (contentType.includes("application/json")) {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [parsed];
  }
  // Streamable HTTP responde como SSE: "event: message\ndata: {...}\n\n"
  const messages = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (data) messages.push(JSON.parse(data));
  }
  return messages;
}

async function rpc(method, params) {
  const id = ++state.rpcId;
  const body = { jsonrpc: "2.0", id, method, ...(params ? { params } : {}) };
  let res;
  try {
    res = await fetch("/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${state.token}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new DemoError("network", "No hay conexión con el servidor. ¿Sigue corriendo npm run dev?");
  }
  if (res.status === 401) throw new DemoError("auth", "El token no coincide con MCP_AUTH_TOKEN del archivo .env.");
  if (res.status === 429) throw new DemoError("rate", "Demasiadas peticiones seguidas. Espera un minuto y vuelve a intentar.");
  const text = await res.text();
  if (!res.ok) {
    let detail = "";
    try { detail = JSON.parse(text).error?.message ?? ""; } catch { /* respuesta sin JSON */ }
    throw new DemoError("http", `El servidor respondió ${res.status}${detail ? `: ${detail}` : ""}.`);
  }
  const messages = parseMessages(text, res.headers.get("content-type") ?? "");
  const msg = messages.find((m) => m.id === id) ?? messages[0];
  if (!msg) throw new DemoError("http", "La respuesta del servidor llegó vacía.");
  if (msg.error) throw new DemoError("rpc", msg.error.message);
  return { request: body, result: msg.result };
}

async function checkHealth() {
  const status = $("#status");
  try {
    const res = await fetch("/health");
    const info = await res.json();
    state.mode = info.mock ? "mock" : "real";
    status.dataset.state = state.mode;
    // /health ya no dice la versión (no le sirve a un atacante saberla).
    $("#status-text").textContent = info.mock ? "Datos de ejemplo" : "API-Football real";
    $("#flow-source").textContent = info.mock
      ? "Datos de ejemplo · sin gastar consultas"
      : "Datos de API-Football";
  } catch {
    status.dataset.state = "down";
    $("#status-text").textContent = "El servidor no responde";
  }
}

function tokenMessage(text, kind) {
  const msg = $("#token-msg");
  msg.textContent = text;
  msg.className = `hint${kind ? ` ${kind}` : ""}`;
  if (kind === "error") setAccess(false);
}

async function connect(token) {
  state.token = token;
  const button = $("#connect");
  button.disabled = true;
  button.textContent = "Conectando…";
  try {
    const { result } = await rpc("tools/list");
    state.tools = result.tools ?? [];
    storage("set", token);
    tokenMessage(`Conectado: ${state.tools.length} ${state.tools.length === 1 ? "herramienta disponible" : "herramientas disponibles"}.`, "ok");
    setAccess(true);
    renderNav();
    loadLeagues();
  } catch (err) {
    state.tools = [];
    renderNav();
    if (err.kind === "auth") storage("del");
    tokenMessage(err.message, "error");
    setAccess(false);
  } finally {
    button.disabled = false;
    button.textContent = "Conectar";
  }
}

// La lista de ligas sale de la configuración del servidor y no gasta peticiones: sirve para sugerir ids.
async function loadLeagues() {
  try {
    const { result } = await rpc("tools/call", { name: "list_leagues", arguments: {} });
    state.leagues = JSON.parse(result.content[0].text).leagues ?? [];
    const list = $("#dl-leagues");
    list.replaceChildren(...state.leagues.map((l) => h("option", { value: l.id, label: `${l.name} · ${l.country}` })));
  } catch {
    // Solo son sugerencias.
  }
}

// ---------- Lista de herramientas ----------

function renderNav() {
  const nav = $("#tools");
  const byName = new Map(state.tools.map((t) => [t.name, t]));
  const used = new Set();
  const groups = GROUPS.map(([title, names]) => {
    const tools = names.filter((n) => byName.has(n)).map((n) => { used.add(n); return byName.get(n); });
    return [title, tools];
  });
  const rest = state.tools.filter((t) => !used.has(t.name));
  if (rest.length) groups.push(["Otras", rest]);

  nav.replaceChildren(
    ...groups
      .filter(([, tools]) => tools.length)
      .map(([title, tools]) =>
        h("div", { class: "tool-group" },
          h("h3", { text: title }),
          tools.map((tool) =>
            h("button", {
              type: "button",
              class: "tool-btn",
              "data-tool": tool.name,
              "aria-current": state.current?.name === tool.name ? "true" : "false",
              onclick: () => selectTool(tool.name),
            },
            h("span", { text: SHORT[tool.name] ?? tool.title ?? tool.name }),
            h("small", { text: FUNCTION_NO[tool.name] ? String(FUNCTION_NO[tool.name]) : "Extra", "aria-label": FUNCTION_NO[tool.name] ? `Función ${FUNCTION_NO[tool.name]} de 9` : "Herramienta adicional" })),
          ),
        ),
      ),
  );
  $("#nav-count").textContent = state.tools.length ? `${state.tools.length} ${state.tools.length === 1 ? "herramienta disponible" : "herramientas disponibles"} · 9 funciones del proyecto` : "Conecta para ver las herramientas.";
  if (!state.tools.length) {
    show($("#tool-view"), false);
    show($("#empty"), true);
  }
}

// ---------- Formulario de parámetros ----------

const firstSentence = (text = "") => {
  const cut = text.indexOf(". ");
  return cut === -1 ? text : text.slice(0, cut + 1);
};

function fieldHelp(name, prop) {
  if (name === "season") {
    return state.mode === "mock"
      ? "Año en que empieza. Datos de ejemplo: 2026. API real en plan gratis: solo 2022 a 2024."
      : "Año en que empieza. El plan gratis de API-Football solo trae 2022, 2023 y 2024.";
  }
  if (name === "timezone") return "Para las horas, p. ej. America/Lima. Por defecto UTC.";
  return firstSentence(prop.description);
}

function buildField(name, prop, required) {
  const id = `arg-${name}`;
  const label = h("label", { for: id }, LABELS[name] ?? name, required ? h("span", { class: "req", text: "*", title: "Obligatorio" }) : null);
  let control;

  if (prop.type === "array" && prop.items?.enum) {
    control = h("div", { class: "checks", id, role: "group" },
      prop.items.enum.map((value) =>
        h("label", null, h("input", { type: "checkbox", name, value }), ENUM_LABELS[value] ?? value)));
  } else if (prop.enum) {
    control = h("select", { id, name },
      required ? null : h("option", { value: "", text: "— elige —" }),
      prop.enum.map((value) => h("option", { value, text: ENUM_LABELS[value] ?? value })));
  } else if (prop.type === "integer" || prop.type === "number") {
    const min = prop.minimum ?? (prop.exclusiveMinimum != null ? prop.exclusiveMinimum + 1 : null);
    const max = prop.maximum != null && prop.maximum < 1e6 ? prop.maximum : null;
    control = h("input", {
      id, name, type: "number", step: 1, inputmode: "numeric", min, max,
      placeholder: prop.default != null ? `Por defecto ${prop.default}` : name === "season" ? "p. ej. 2024" : "",
      list: name === "leagueId" ? "dl-leagues" : null,
    });
  } else if (prop.pattern === "^\\d{4}-\\d{2}-\\d{2}$") {
    control = h("input", { id, name, type: "date" });
  } else {
    control = h("input", {
      id, name, type: "text", spellcheck: "false",
      list: name === "timezone" ? "dl-timezones" : null,
      placeholder: name === "timezone" ? "UTC" : name === "country" ? "Peru, Spain…" : "",
    });
  }

  const help = fieldHelp(name, prop);
  if (help) control.setAttribute("aria-describedby", `${id}-help`);
  if (required) control.setAttribute("aria-required", "true");
  return h("div", { class: "field" }, label, control, help ? h("div", { class: "help", id: `${id}-help`, text: help }) : null);
}

function selectTool(name, prefill) {
  const tool = state.tools.find((t) => t.name === name);
  if (!tool) return;
  state.current = tool;
  document.querySelectorAll(".tool-btn").forEach((b) => b.setAttribute("aria-current", String(b.dataset.tool === name)));

  $("#tool-fn").textContent = FUNCTION_NO[name] ? `Función ${FUNCTION_NO[name]} de 9` : "Extra";
  $("#tool-name").textContent = name;
  $("#tool-title").textContent = tool.title ?? name;
  $("#tool-desc").textContent = tool.description ?? "";
  $("#tool-summary").textContent = firstSentence(tool.description);
  $("#tool-help").open = false;
  const context = name === "get_match_stats" ? "xG (goles esperados) estima la calidad de las ocasiones." : name === "get_head_to_head" ? "H2H significa historial de enfrentamientos entre dos equipos." : "";
  $("#tool-context").textContent = context;
  show($("#tool-context"), Boolean(context));

  const examples = EXAMPLES[state.mode][name] ?? [];
  $("#examples").replaceChildren(
    ...examples.map((ex) => h("button", { type: "button", class: "chip", onclick: () => { fillForm(ex.args); run(); } }, ex.label)),
  );

  const schema = tool.inputSchema ?? {};
  const props = Object.entries(schema.properties ?? {});
  const required = new Set(schema.required ?? []);
  const form = $("#args-form");
  form.replaceChildren(
    ...(props.length
      ? props.map(([key, prop]) => buildField(key, prop, required.has(key)))
      : [h("p", { class: "no-args", text: "Esta herramienta no pide parámetros." })]),
  );

  show($("#empty"), false);
  show($("#tool-view"), true);
  show($("#result"), false);
  $("#timing").textContent = "";
  pipeline("idle");
  if (window.matchMedia("(max-width: 900px)").matches) $("#tool-picker").open = false;
  $("#tool-title").tabIndex = -1;
  $("#tool-title").focus({ preventScroll: true });

  if (prefill) {
    fillForm(prefill);
    run();
  } else if (window.matchMedia("(max-width: 900px)").matches) {
    $("#tool-view").scrollIntoView({ behavior: "instant", block: "start" });
  }
}

function fillForm(args) {
  const form = $("#args-form");
  form.reset();
  for (const [key, value] of Object.entries(args)) {
    if (Array.isArray(value)) {
      form.querySelectorAll(`input[type=checkbox][name="${key}"]`).forEach((box) => { box.checked = value.includes(box.value); });
    } else if (form.elements[key]) {
      form.elements[key].value = String(value);
    }
  }
}

function readArgs() {
  const schema = state.current.inputSchema ?? {};
  const form = $("#args-form");
  const args = {};
  for (const [key, prop] of Object.entries(schema.properties ?? {})) {
    if (prop.type === "array") {
      const values = [...form.querySelectorAll(`input[type=checkbox][name="${key}"]:checked`)].map((b) => b.value);
      if (values.length) args[key] = values;
      continue;
    }
    const raw = String(form.elements[key]?.value ?? "").trim();
    if (!raw) continue;
    if (prop.type === "integer" || prop.type === "number") {
      const n = Number(raw);
      if (!Number.isFinite(n)) throw new DemoError("input", `${LABELS[key] ?? key} debe ser un número.`);
      args[key] = n;
    } else {
      args[key] = raw;
    }
  }
  const missing = (schema.required ?? []).filter((key) => args[key] === undefined);
  if (missing.length) throw new DemoError("input", `Falta: ${missing.map((k) => LABELS[k] ?? k).join(", ")}.`);
  return args;
}

// ---------- Ejecutar ----------

async function run() {
  if (!state.current) return;
  const button = $("#run");
  let args;
  try {
    args = readArgs();
  } catch (err) {
    showResult({ error: err.message, request: null, raw: "" });
    return;
  }
  button.disabled = true;
  button.textContent = "Consultando…";
  $("#timing").textContent = "";
  const started = performance.now();
  beginQuery();
  try {
    const { request, result } = await rpc("tools/call", { name: state.current.name, arguments: args });
    const ms = Math.round(performance.now() - started);
    $("#timing").textContent = `Respondió en ${ms} ms`;
    pipeline(result.isError ? "error" : "success", ms);
    const raw = result.content?.map((c) => c.text ?? "").join("\n") ?? "";
    let data = null;
    try { data = JSON.parse(raw); } catch { /* el SDK devuelve texto plano si los parámetros no pasan el esquema */ }
    showResult({ request, raw, data, isError: Boolean(result.isError) });
  } catch (err) {
    if (err.kind === "auth") tokenMessage(err.message, "error");
    showResult({ error: err.message, request: null, raw: "" });
  } finally {
    endQuery();
    button.disabled = false;
    button.textContent = "Ejecutar";
  }
}

function showResult({ request, raw, data, isError, error }) {
  clearTimeout(skeletonTimer);
  show($("#loading-result"), false);
  if (error) pipeline("error");
  activateTab($("#switch-view"));
  show($("#result"), true);
  const view = $("#tab-view");
  if (error) {
    view.replaceChildren(notice("No se pudo ejecutar", error, "error"));
  } else if (isError) {
    view.replaceChildren(
      data?.error
        ? notice(`Error ${data.error.code}`, data.error.message, "error")
        : notice("Parámetros no válidos", raw, "error"),
    );
  } else if (data?.found === false) {
    view.replaceChildren(notice("Sin datos", data.message ?? "La API no devolvió resultados."));
  } else if (data) {
    try {
      const render = RENDERERS[state.current.name] ?? renderGeneric;
      view.replaceChildren(render(data));
    } catch {
      view.replaceChildren(renderGeneric(data));
    }
  } else {
    view.replaceChildren(h("pre", { class: "code", text: raw }));
  }

  const pretty = data ? JSON.stringify(data, null, 2) : raw;
  $("#json-out").replaceChildren(...highlight(pretty));
  const bytes = new TextEncoder().encode(raw).length;
  $("#json-size").textContent = raw ? `${bytes.toLocaleString("es-PE")} bytes · unos ${Math.ceil(raw.length / 4).toLocaleString("es-PE")} tokens para Claude` : "";
  $("#json-out").dataset.copy = pretty;

  const req = $("#request-out");
  if (request) {
    req.replaceChildren(
      "POST /mcp\nAuthorization: Bearer ••••••••\nContent-Type: application/json\nAccept: application/json, text/event-stream\n\n",
      ...highlight(JSON.stringify(request, null, 2)),
    );
  } else {
    req.replaceChildren("No se envió ninguna petición.");
  }
  $("#live-message").textContent = error || isError ? "La consulta terminó con un error. Revisa el aviso del resultado." : data?.found === false ? "La consulta terminó sin datos. Revisa los filtros." : "Resultado recibido. Puedes revisar la vista, el JSON o la petición MCP.";
  enterResult();
}

function highlight(json) {
  const out = [];
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  let last = 0;
  for (const m of json.matchAll(re)) {
    if (m.index > last) out.push(json.slice(last, m.index));
    if (m[1] && m[2]) out.push(h("span", { class: "k", text: m[1] }), m[2]);
    else if (m[1]) out.push(h("span", { class: "s", text: m[1] }));
    else if (m[3]) out.push(h("span", { class: "l", text: m[3] }));
    else out.push(h("span", { class: "n", text: m[0] }));
    last = m.index + m[0].length;
  }
  out.push(json.slice(last));
  return out;
}

// ---------- Vistas ----------

function notice(title, text, kind) {
  return h("div", { class: `notice${kind ? ` ${kind}` : ""}` }, h("b", { text: title }), h("span", { text }),
    h("span", { text: kind === "error" ? "Revisa los parámetros o el acceso y vuelve a ejecutar." : "Prueba con otros filtros o ejecuta un ejemplo." }));
}

const dateFmt = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", year: "numeric" });
const fmtDate = (iso, fmt = dateFmt) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso ?? "" : fmt.format(d); };

function statusPill(match) {
  const s = match.status;
  if (LIVE.has(s)) return h("span", { class: "pill live", text: s === "HT" ? "Descanso" : `En vivo ${match.minute ?? ""}'` });
  if (["FT", "AET", "PEN"].includes(s)) return h("span", { class: "pill done", text: STATUS_TEXT[s] });
  return h("span", { class: "pill", text: STATUS_TEXT[s] ?? s });
}

const pair = (p) => (p && p.home != null && p.away != null ? `${p.home} - ${p.away}` : null);

function eventRow(e, homeName) {
  const isHome = e.team === homeName;
  let icon = "ball";
  let who = e.player ?? "";
  let detail = DETAIL_TEXT[e.detail] ?? e.detail ?? "";
  const type = String(e.type).toLowerCase();
  if (type === "card") icon = /red|second/i.test(e.detail) ? "booking red" : "booking yellow";
  if (type === "subst") { icon = "sub"; who = `Entra ${e.playerIn ?? e.assist ?? "?"}`; detail = `Sale ${e.playerOut ?? e.player ?? "?"}`; }
  if (type === "var") icon = "var";
  if (type === "goal" && e.assist) detail = `${detail} · asist. ${e.assist}`;
  if (type === "card" && e.comments) detail = `${detail} · ${COMMENT_TEXT[e.comments] ?? e.comments}`;
  const side = h("div", { class: `side${isHome ? " home" : ""}` },
    isHome ? null : h("span", { class: `ico ${icon}`, "aria-hidden": "true" }),
    h("div", { class: "who" }, who, detail ? h("small", { text: detail }) : null),
    isHome ? h("span", { class: `ico ${icon}`, "aria-hidden": "true" }) : null);
  const minute = `${e.minute}${e.extra ? `+${e.extra}` : ""}'`;
  return h("li", { class: "ev" }, isHome ? side : h("span"), h("span", { class: "min", text: minute }), isHome ? h("span") : side);
}

function matchCard(m, { actions = false, events = true } = {}) {
  const score = pair(m.goals);
  const extras = [
    pair(m.halftime) && `Descanso ${pair(m.halftime)}`,
    pair(m.fulltime) && `90 min ${pair(m.fulltime)}`,
    pair(m.penalty) && `Penales ${pair(m.penalty)}`,
    m.venue,
  ].filter(Boolean);
  const meta = [m.league?.name, m.league?.round].filter(Boolean).join(" · ");
  return h("div", { class: "match" },
    h("div", { class: "match-meta" }, h("span", { text: meta }), h("span", null, statusPill(m), " ", fmtDate(m.date))),
    h("div", { class: "score-row" },
      teamLabel(m.home?.name, true),
      score ? h("div", { class: "score", text: score }) : h("div", { class: "score pending", text: "vs" }),
      teamLabel(m.away?.name, false)),
    extras.length ? h("div", { class: "sub-score", text: extras.join(" · ") }) : null,
    events && m.keyEvents?.length ? h("ul", { class: "events" }, m.keyEvents.map((e) => eventRow(e, m.home?.name))) : null,
    actions ? matchActions(m) : null);
}

function matchActions(m) {
  const jump = (tool, label) => h("button", { type: "button", class: "btn ghost small", onclick: () => selectTool(tool, { fixtureId: m.id }) }, label);
  const items = m.status === "NS"
    ? [jump("get_injuries", "Lesionados"), jump("get_match_lineups", "Alineaciones")]
    : [jump("get_match_stats", "Estadísticas"), jump("get_match_events", "Eventos"), jump("get_match_lineups", "Alineaciones")];
  return h("div", { class: "actions" }, h("span", { class: "muted", text: `Partido ${m.id}:` }), items);
}

function matchList(data) {
  const matches = data.matches ?? [];
  if (!matches.length) return notice("Sin partidos", "No hay partidos con esos filtros.");
  return h("div", { class: "matches" }, matches.map((m) => matchCard(m, { actions: true })));
}

function tiles(items) {
  return h("div", { class: "tiles" }, items.filter(Boolean).map(([k, v]) => h("div", { class: "tile" }, h("div", { class: "v", text: v }), h("div", { class: "k", text: k }))));
}

function formChips(form, small) {
  if (!form) return null;
  return h("span", { class: `form${small ? " small" : ""}`, title: "G ganó · E empató · P perdió" },
    [...form].map((r) => h("i", { class: r, text: RESULT_TEXT[r] ?? r })));
}

function table(columns, rows) {
  return h("div", { class: "table-wrap", tabindex: "0", role: "region", "aria-label": "Tabla de resultados. Desplázate horizontalmente para ver todas las columnas." },
    h("table", null,
      h("thead", null, h("tr", null, columns.map((c) => h("th", { scope: "col", class: c.num ? "num" : null, text: c.label })))),
      h("tbody", null, rows.map((row) =>
        h("tr", { title: row.__title ?? null }, columns.map((c) => {
          const value = c.get(row);
          return h("td", { class: [c.num && "num", c.strong && "strong"].filter(Boolean).join(" ") || null }, value instanceof Node ? value : num(value));
        }))))));
}

const pct = (part, total) => (total ? `${part} de ${total}` : "–");

const RENDERERS = {
  list_leagues: (d) => table([
    { label: "Id", get: (r) => r.id, num: true },
    { label: "Liga", get: (r) => r.name, strong: true },
    { label: "País", get: (r) => r.country },
    { label: "Tipo", get: (r) => (r.type === "Cup" ? "Copa" : "Liga") },
    { label: "Temporada actual", get: (r) => r.currentSeason, num: true },
  ], d.leagues ?? []),

  search: (d) => {
    const rows = d.results ?? [];
    if (!rows.length) return notice("Sin resultados", "Prueba con otra parte del nombre o sin país.");
    const columns = d.type === "league"
      ? [
          { label: "Id", get: (r) => r.id, num: true },
          { label: "Liga", get: (r) => r.name, strong: true },
          { label: "País", get: (r) => r.country },
          { label: "Tipo", get: (r) => (r.type === "Cup" ? "Copa" : "Liga") },
          { label: "Temporada actual", get: (r) => r.currentSeason, num: true },
        ]
      : [
          { label: "Id", get: (r) => r.id, num: true },
          { label: "Equipo", get: (r) => r.name, strong: true },
          { label: "País", get: (r) => r.country },
          { label: "Fundado", get: (r) => r.founded, num: true },
          { label: "Estadio", get: (r) => r.venue },
        ];
    return h("div", null, table(columns, rows), h("p", { class: "note", text: "Usa el id en las demás herramientas." }));
  },

  get_fixtures: matchList,
  get_live_matches: matchList,

  get_match_lineups: (d) => h("div", null,
    matchCard(d.match, { events: false }),
    d.available === false ? notice("Todavía no hay alineaciones", d.note ?? "La API las publica cerca del inicio del partido.") : null,
    h("div", { class: "lineups" }, (d.lineups ?? []).map((l) =>
      h("div", { class: "lineup" },
        h("h3", { text: l.team?.name ?? "" }),
        h("div", { class: "formation", text: l.formation ?? "–" }),
        h("div", { class: "muted", text: l.coach ? `DT: ${l.coach}` : "" }),
        h("ul", null, (l.startXI ?? []).map(playerRow)),
        h("h4", { text: "Suplentes" }),
        (l.substitutes ?? []).length ? h("ul", null, l.substitutes.map(playerRow)) : h("p", { class: "note", text: "Sin suplentes en los datos." }))))),

  get_match_stats: (d) => {
    const [home, away] = d.teams ?? [];
    const rows = [
      ["Posesión", (t) => t.possession, "%"],
      ["Goles esperados (xG)", (t) => t.xg],
      ["Remates", (t) => t.shots?.total],
      ["Remates al arco", (t) => t.shots?.onGoal],
      ["Remates dentro del área", (t) => t.shots?.insideBox],
      ["Córners", (t) => t.corners],
      ["Faltas", (t) => t.fouls],
      ["Fueras de juego", (t) => t.offsides],
      ["Amarillas", (t) => t.yellowCards],
      ["Rojas", (t) => t.redCards],
      ["Atajadas", (t) => t.saves],
      ["Pases", (t) => t.passes?.total],
      ["Precisión de pase", (t) => t.passes?.accuracy, "%"],
    ];
    return h("div", null,
      matchCard(d.match, { events: false }),
      d.note ? h("p", { class: "note", text: d.note }) : null,
      d.available === false || !home || !away
        ? notice("Sin estadísticas todavía", "La API las publica cuando empieza el partido.")
        : h("div", { class: "stats" },
            h("div", { class: "legend" }, h("span", { class: "h", text: home.team?.name }), h("span", { class: "a", text: away.team?.name })),
            rows.map(([label, get, unit = ""]) => {
              const a = get(home);
              const b = get(away);
              if (a == null && b == null) return null;
              const total = (Number(a) || 0) + (Number(b) || 0);
              const left = total ? ((Number(a) || 0) / total) * 100 : 50;
              return h("div", null,
                h("div", { class: "stat-label" }, h("b", { text: a == null ? "–" : `${a}${unit}` }), h("span", { text: label }), h("b", { text: b == null ? "–" : `${b}${unit}` })),
                h("div", { class: "bar", role: "img", "aria-label": `${label}: ${home.team?.name ?? "Local"} ${num(a)}${unit}, ${away.team?.name ?? "Visita"} ${num(b)}${unit}` },
                  barPart("h", left),
                  barPart("a", 100 - left)));
            })));
  },

  get_match_events: (d) => h("div", null,
    matchCard(d.match, { events: false }),
    (d.events ?? []).length
      ? h("ul", { class: "events timeline" }, d.events.map((e) => eventRow(e, d.match?.home?.name)))
      : notice("Sin eventos", "No hay eventos de ese tipo en el partido.")),

  get_head_to_head: (d) => {
    const s = d.summary ?? {};
    const a = d.teamA?.name ?? `Equipo ${d.teamA?.id}`;
    const b = d.teamB?.name ?? `Equipo ${d.teamB?.id}`;
    if (!s.played) return notice("Sin enfrentamientos", `No hay partidos terminados entre ${a} y ${b}.`);
    return h("div", null,
      h("div", { class: "versus" }, h("h3", { text: `${a} vs ${b}` }), h("span", { class: "muted", text: `últimos ${s.played} partidos` })),
      tiles([
        [`Ganó ${a}`, num(s.teamAWins)],
        ["Empates", num(s.draws)],
        [`Ganó ${b}`, num(s.teamBWins)],
        ["Goles", `${num(s.teamAGoals)} - ${num(s.teamBGoals)}`],
        ["Goles por partido", num(s.avgTotalGoals)],
        ["Ambos marcan", pct(s.bothTeamsScored, s.played)],
        ["Más de 2.5 goles", pct(s.over25, s.played)],
        s.firstHalf?.matchesWithGoalPct != null && ["Con gol en el 1.er tiempo", `${s.firstHalf.matchesWithGoalPct}%`],
      ]),
      h("div", { class: "section-title", text: "Partidos" }),
      h("div", { class: "matches" }, (d.matches ?? []).map((m) => matchCard(m))));
  },

  get_team_form: (d) => {
    const s = d.summary ?? {};
    return h("div", null,
      h("div", { class: "versus" }, h("h3", { text: d.team?.name ?? "" }), formChips(s.form)),
      d.note ? notice("Ojo", d.note) : null,
      tiles([
        ["Partidos", num(s.played)],
        ["G - E - P", `${num(s.wins)} - ${num(s.draws)} - ${num(s.losses)}`],
        ["Goles a favor / en contra", `${num(s.goalsFor)} / ${num(s.goalsAgainst)}`],
        ["Promedio de goles", `${num(s.avgGoalsFor)} / ${num(s.avgGoalsAgainst)}`],
        ["Vallas invictas", num(s.cleanSheets)],
        ["Sin marcar", num(s.failedToScore)],
        s.firstHalf?.matchesWithGoalPct != null && ["Con gol en el 1.er tiempo", `${s.firstHalf.matchesWithGoalPct}%`],
        s.firstHalf && ["Goles en el 1.er tiempo", `${num(s.firstHalf.goalsFor)} / ${num(s.firstHalf.goalsAgainst)}`],
      ]),
      h("div", { class: "section-title", text: "Partidos" }),
      table([
        { label: "Fecha", get: (r) => fmtDate(r.date, dayFmt) },
        { label: "Rival", get: (r) => `${r.opponent?.name ?? ""} (${r.venue === "home" ? "local" : "visita"})`, strong: true },
        { label: "Res.", get: (r) => formChips(r.result, true) },
        { label: "Marcador", get: (r) => `${num(r.goalsFor)} - ${num(r.goalsAgainst)}`, num: true },
        { label: "Descanso", get: (r) => `${num(r.halftimeFor)} - ${num(r.halftimeAgainst)}`, num: true },
        { label: "Torneo", get: (r) => r.league },
      ], d.matches ?? []));
  },

  get_standings: (d) => h("div", null,
    h("div", { class: "versus" }, h("h3", { text: d.league?.name ?? "" }), h("span", { class: "muted", text: [d.league?.country, d.league?.season].filter(Boolean).join(" · ") })),
    (d.tables ?? []).map((t) => h("div", null,
      t.group ? h("div", { class: "section-title", text: t.group }) : null,
      table([
        { label: "#", get: (r) => r.rank, num: true },
        { label: "Equipo", get: (r) => r.team?.name, strong: true },
        { label: "PJ", get: (r) => r.played, num: true },
        { label: "G", get: (r) => r.win, num: true },
        { label: "E", get: (r) => r.draw, num: true },
        { label: "P", get: (r) => r.lose, num: true },
        { label: "GF", get: (r) => r.goalsFor, num: true },
        { label: "GC", get: (r) => r.goalsAgainst, num: true },
        { label: "DG", get: (r) => r.goalsDiff, num: true },
        { label: "Pts", get: (r) => r.points, num: true, strong: true },
        { label: "Forma", get: (r) => formChips(r.form, true) ?? "–" },
      ], (t.rows ?? []).map((r) => ({ ...r, __title: r.description ?? null })))))),

  get_injuries: (d) => {
    const rows = d.absences ?? [];
    if (!rows.length) return notice("Sin bajas", "No hay lesionados ni sancionados en los datos.");
    return h("div", null,
      (d.fixtures ?? []).length ? h("p", { class: "muted" }, `Partidos: ${d.fixtures.map((f) => `${f.id} (${fmtDate(f.date, dayFmt)})`).join(", ")}`) : null,
      table([
        { label: "Jugador", get: (r) => r.player, strong: true },
        { label: "Equipo", get: (r) => r.team },
        { label: "Estado", get: (r) => h("span", { class: `badge ${r.status === "out" ? "out" : "doubtful"}`, text: r.status === "out" ? "Baja" : "En duda" }) },
        { label: "Motivo", get: (r) => h("span", { class: `badge ${r.kind}`, text: r.kind === "suspension" ? "Sanción" : r.kind === "injury" ? "Lesión" : r.kind ?? "–" }) },
        { label: "Detalle", get: (r) => r.reason },
      ], rows));
  },

  get_team_stats: (d) => h("div", null,
    h("div", { class: "versus" },
      h("h3", { text: d.team?.name ?? "" }),
      h("span", { class: "muted", text: [d.league?.name, d.league?.season].filter(Boolean).join(" · ") }),
      formChips(d.form?.slice(-10))),
    tiles([
      ["Partidos", num(d.played)],
      ["Ganados", num(d.wins)],
      ["Empatados", num(d.draws)],
      ["Perdidos", num(d.losses)],
      ["Goles a favor", num(d.goalsFor)],
      ["Goles en contra", num(d.goalsAgainst)],
      ["Vallas invictas", num(d.cleanSheets)],
      ["Sin marcar", num(d.failedToScore)],
    ])),

  get_player_stats: (d) => {
    const rows = d.players ?? [];
    if (!rows.length) return notice("Sin jugadores", "No hay estadísticas con esos filtros.");
    return table([
      { label: "Jugador", get: (r) => r.name, strong: true },
      { label: "Edad", get: (r) => r.age, num: true },
      { label: "Posición", get: (r) => r.position },
      { label: "Equipo", get: (r) => r.team?.name },
      { label: "PJ", get: (r) => r.appearances, num: true },
      { label: "Min", get: (r) => r.minutes, num: true },
      { label: "Goles", get: (r) => r.goals, num: true, strong: true },
      { label: "Asist.", get: (r) => r.assists, num: true },
      { label: "Nota", get: (r) => r.rating, num: true },
    ], rows);
  },
};

function playerRow(p) {
  return h("li", null, h("span", { class: "num", text: num(p.number) }), h("span", { text: p.name ?? "" }), h("span", { class: "pos", text: p.pos ?? "" }));
}

function renderGeneric(data) {
  const list = Object.values(data).find((v) => Array.isArray(v) && v.length && typeof v[0] === "object");
  if (!list) return h("p", { class: "muted", text: "Mira la pestaña «JSON que recibe Claude»." });
  const keys = Object.keys(list[0]).filter((k) => list[0][k] == null || typeof list[0][k] !== "object" || "name" in list[0][k]);
  return table(keys.map((k) => ({ label: k, get: (r) => (r[k] && typeof r[k] === "object" ? r[k].name : r[k]) })), list);
}

// La CSP no deja usar el atributo style, pero sí asignar el ancho desde JavaScript.
function barPart(side, width) {
  const part = h("i", { class: side });
  part.style.width = `${width.toFixed(1)}%`;
  return part;
}

// ---------- Arranque ----------

function init() {
  document.body.append(
    h("datalist", { id: "dl-timezones" }, TIMEZONES.map((tz) => h("option", { value: tz }))),
    h("datalist", { id: "dl-leagues" }),
  );

  $("#token-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const token = $("#token").value.trim();
    if (!token) {
      tokenMessage("Pega el token antes de conectar.", "error");
      return;
    }
    connect(token);
  });

  $("#toggle-token").addEventListener("click", () => {
    const input = $("#token");
    const visible = input.type === "text";
    input.type = visible ? "password" : "text";
    $("#toggle-token").setAttribute("aria-label", visible ? "Mostrar el token" : "Ocultar el token");
    $("#toggle-token").setAttribute("aria-pressed", String(!visible));
  });

  $("#args-form").addEventListener("submit", (event) => {
    event.preventDefault();
    run();
  });

  $("#clear").addEventListener("click", () => {
    $("#args-form").reset();
    show($("#result"), false);
    $("#timing").textContent = "";
    pipeline("idle");
    $("#live-message").textContent = "Parámetros y resultado limpiados.";
  });

  const tabs = [...document.querySelectorAll(".tabs button")];
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(tab));
    tab.addEventListener("keydown", (event) => {
      const next = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
      if (next == null) return;
      event.preventDefault();
      activateTab(tabs[next], true);
    });
  });

  new IntersectionObserver(([entry]) => {
    $("#result").dataset.visible = String(entry.isIntersecting);
  }).observe($("#result"));

  const mobile = window.matchMedia("(max-width: 900px)");
  $("#tool-picker").open = !mobile.matches;
  mobile.addEventListener("change", () => { $("#tool-picker").open = !mobile.matches; });
  // El pulso solo existe en la pestaña visible; no trabaja en segundo plano.
  document.documentElement.dataset.visibility = document.hidden ? "hidden" : "visible";
  document.addEventListener("visibilitychange", () => {
    document.documentElement.dataset.visibility = document.hidden ? "hidden" : "visible";
  });

  $("#copy-json").addEventListener("click", async () => {
    const button = $("#copy-json");
    try {
      await navigator.clipboard.writeText($("#json-out").dataset.copy ?? "");
      button.textContent = "Copiado";
    } catch {
      button.textContent = "No se pudo copiar";
    }
    setTimeout(() => { button.textContent = "Copiar"; }, 1500);
  });

  checkHealth().then(() => {
    const saved = storage("get");
    if (saved) {
      $("#token").value = saved;
      connect(saved);
    }
  });
}

init();
