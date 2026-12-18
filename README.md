# football-mcp-server

Servidor MCP · versión 2 (paquete `mcp-api-football`)

Servidor MCP remoto en TypeScript para consultar API-Football desde Claude: partidos, alineaciones, estadísticas, eventos, historial, forma, clasificación, ausencias y búsquedas.

**Estado de integración:** el núcleo y las 13 herramientas funcionan con datos simulados, y los métodos de la API real (incluidos getMatchDetails, getHeadToHead, getRecentMatches y getInjuries) ya están implementados. Todavía no se han probado contra API-Football real ni hay un despliegue público, así que no presentar esta base como una demo con datos reales.

## Funciones

| Función | Herramienta |
| --- | --- |
| Partidos por fecha y liga, hora, estado y marcador | get_fixtures, get_live_matches |
| Alineaciones y formación publicadas | get_match_lineups |
| Tiros, posesión, córners, tarjetas y xG disponible | get_match_stats |
| Goles, sustituciones y expulsiones | get_match_events |
| Últimos diez enfrentamientos entre equipos | get_head_to_head |
| Forma reciente con goles del primer tiempo | get_team_form |
| Tabla de posiciones | get_standings |
| Lesionados, suspendidos y dudas | get_injuries |
| Búsqueda de equipos y ligas | search, list_leagues |

## Captura

Página de prueba en el navegador (`/demo`) ejecutando *Forma reciente* con datos de ejemplo:

![Demo: forma reciente de un equipo con datos de ejemplo](docs/capturas/demo-forma-reciente.jpg)

## Las 13 herramientas

| Herramienta | Uso |
| --- | --- |
| list_leagues | IDs y temporada calculada de ligas conocidas, sin API |
| search | Resolver equipos o ligas por nombre/país |
| get_fixtures | Encuentros por fecha o rango y filtros |
| get_live_matches | Marcador, minuto y eventos de partidos en juego |
| get_match_lineups | Formación y jugadores publicados |
| get_match_stats | Estadísticas por equipo, con xG si existe |
| get_match_events | Eventos del encuentro |
| get_head_to_head | Historial reciente entre dos equipos |
| get_team_form | Resultados recientes y resumen con primer tiempo |
| get_standings | Clasificación por liga/temporada |
| get_injuries | Ausencias y dudas informadas por el proveedor |
| get_team_stats | Resumen de la temporada de un equipo |
| get_player_stats | Estadísticas de jugadores |

Las herramientas devuelven JSON compacto y structuredContent. Los campos nulos se omiten en la salida de tools/: ausente significa que no hay ese dato, no confirma cero. Las entradas inválidas pueden producir texto de validación del SDK en lugar de JSON de herramienta.

## Inicio rápido local, sin gastar API

Requiere Node.js 20.12 o superior. Se recomienda una rama LTS vigente.

```sh
git clone https://github.com/scordovaalfaro-coder/football-mcp-server.git
cd football-mcp-server
npm ci
```

Copiar .env.example a .env (en Windows: copy .env.example .env; en otras terminales: cp .env.example .env). Editar solo en tu equipo:

- MCP_AUTH_TOKEN: token propio, al menos 32 caracteres de letras, números, guion o guion bajo. El valor de ejemplo se rechaza.
- USE_MOCK=true: todos los datos son simulados; no hace falta clave para ese modo.

Generar un token sin compartir su salida:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm run dev
```

Abrir http://localhost:3000/health y comprobar mock true. Esto prueba el arranque, no conexión real con el proveedor. En Inspector, elegir Streamable HTTP, http://localhost:3000/mcp y Authorization con valor Bearer <token>.

### Verlo en el navegador

En Windows lo más fácil es hacer doble clic en `iniciar-demo.cmd`: la primera vez corre `npm install`, crea el `.env` con datos de ejemplo y un token nuevo, copia ese token al portapapeles y abre la página.

Con `npm run dev` corriendo, abre **http://localhost:3000/demo**, pega el `MCP_AUTH_TOKEN` de tu `.env` y pulsa **Conectar**. A la izquierda salen las 13 herramientas; los botones de ejemplo llenan los parámetros (incluida la temporada) y **Ejecutar** muestra el resultado de tres formas: como ficha o tabla, el JSON exacto que recibe Claude y la petición MCP que lo pidió.

La página llama a `/mcp` con el token, igual que Claude: no se salta la autenticación ni guarda el token fuera de esa pestaña. Está encendida cuando `USE_MOCK=true` y apagada con la API real, salvo que pongas `ENABLE_DEMO=true` (o `ENABLE_DEMO=false` para apagarla siempre). Con el plan gratis de API-Football, usa temporadas 2022 a 2024.

No hace falta Live Server ni abrir el `index.html` con doble clic: la página la sirve el mismo servidor.

### En VS Code

Abre la carpeta que contiene `package.json`. Después de `npm install` y de crear el `.env`, pulsa **F5** y elige **Servidor MCP (F5)**: arranca el servidor con depurador, así puedes poner puntos de parada. **Tests (F5)** corre los tests. VS Code también te sugerirá la extensión de Vitest.

### Problemas comunes en Windows

| Lo que ves | Qué hacer |
|---|---|
| `node` o `npm` "no se reconoce como un comando" | Instala Node.js LTS desde [nodejs.org](https://nodejs.org) y **cierra y vuelve a abrir VS Code**. |
| "la ejecución de scripts está deshabilitada en este sistema" | En la terminal de VS Code, usa la flecha junto al **+** y elige **Command Prompt**. También puedes escribir `npm.cmd` en vez de `npm`. |
| `npm error enoent Could not read package.json` | Estás en otra carpeta. Abre en VS Code la carpeta `mcp-api-football`, la que tiene `package.json`. |
| `No se pudo arrancar... ¿Creaste el archivo .env?` | Corre `copy .env.example .env` y edita el token. |
| `El puerto 3000 ya está en uso` | Cierra la otra terminal donde corre el servidor o cambia `PORT` en `.env`. |
| El botón ▶ "Run Code" falla | Ese botón no sirve aquí. Usa F5 o `npm run dev`. |
| Live Server abre `127.0.0.1:5500` y no funciona | Live Server no tiene que ver con este proyecto. Apágalo y abre http://localhost:3000/demo con `npm run dev` corriendo. |


## Comandos

| Comando | Resultado |
| --- | --- |
| npm run dev | Servidor en desarrollo con recarga |
| npm run typecheck | Tipos de src, tests y scripts |
| npm test | Suite Vitest, sin consumir API real |
| npm run build | Compilación a dist/ |
| npm start | Ejecuta el build |
| npm run inspector | Abre la herramienta de inspección MCP |
| npm run grabar -- fixture <id> | Captura real, una petición; instrucciones abajo |

Todas las pruebas pasan con datos simulados (126 el 02-11-2026, incluidas las 22 de `tests/security.test.ts` de la auditoría de seguridad). Las pruebas de `tests/apiFootballExtras.test.ts` se escribieron por separado de la implementación que verifican, y `tests/argonFixtures.test.ts` pasa respuestas de ejemplo por ese mismo código.

## Capturar respuestas reales

Configurar API_FOOTBALL_KEY=<tu-clave> y API_FOOTBALL_BASE_URL=https://v3.football.api-sports.io en .env. Nunca subir ese archivo.

```sh
npm run grabar -- fixture <id>
npm run grabar -- h2h <a> <b>
npm run grabar -- last <equipo>
npm run grabar -- injuries <partido>
```

Cada ejecución consume una consulta y guarda el sobre recibido en tests/fixtures/real/, incluso errors.plan. No reintenta, no sigue redirecciones, no imprime la clave y rechaza respuestas que la incluyan. No sobrescribe capturas existentes. Revisar datos, derechos de uso y permisos antes de publicarlas; el script no habilita su publicación automáticamente.

## Conectar y desplegar

- [Conectar con Claude web, Code o Inspector](docs/12-guia-conexion-claude.md).
- [Publicar con el Dockerfile en Railway](docs/13-guia-despliegue-railway.md).
- [Verificar las nueve funciones durante un partido real](docs/14-prueba-en-vivo.md).
- [Separar portafolio y entrega a un cliente](docs/15-entrega-y-transferencia.md).

Para Railway: MCP_AUTH_TOKEN y API_FOOTBALL_KEY propios; USE_MOCK=false; TRUST_PROXY=true; ALLOWED_HOSTS=<app>.up.railway.app (sin eso solo acepta localhost). ALLOW_TOKEN_IN_URL=true solo si el conector no permite headers. Al arrancar con la API real, el servidor avisa en el log si falta alguna de estas. Para Pro, tras confirmar límites de la cuenta, API_FOOTBALL_PER_MINUTE=250 y API_FOOTBALL_DAILY_RESERVE=100. Los defaults 8 y 5 están pensados para una cuota pequeña y frenan la novena petición externa del minuto. Railway proporciona PORT; configurar /health como healthcheck y generar dominio HTTPS desde el panel.

Costo base de referencia: Railway Hobby USD 5 mínimos con consumo incluido + API-Football Pro USD 19, unos USD 24 antes de consumo adicional, impuestos y cargos de la tarjeta. No es un total garantizado. Consultar las [fuentes y supuestos](docs/13-guia-despliegue-railway.md) antes de contratar. No se crearon archivos de Config as Code.

## Límites y seguridad

- La cobertura cambia por liga, temporada, dato y plan. Confirmar temporadas actuales y parámetros del plan gratuito en la cuenta; una respuesta PLAN_LIMIT no se arregla con reintentos.
- xG o lesiones pueden no estar disponibles. No convertir ausencia de información en cero ni en «nadie está lesionado».
- El token Bearer es la vía preferida. El respaldo /mcp/<token> viene apagado; con ALLOW_TOKEN_IN_URL=true sirve para cuentas sin cabeceras, pero la URL puede quedar en logs de proxy y debe tratarse como contraseña.
- Seguridad revisada el 02-11-2026 ([auditoría completa](docs/auditoria-seguridad.md)): el token válido nunca queda bloqueado por fallos de otros, los lotes JSON-RPC cuentan por mensaje (máximo 10), Host y Origin se validan siempre, las rutas desconocidas no repiten la URL y los textos de API-Football llegan limpios y recortados.
- Caché, cuotas y ventanas de peticiones son por instancia en memoria. Reiniciar las borra; varias réplicas requieren coordinación adicional.
- El respaldo de caché vencida puede devolver datos anteriores durante una caída. Comprobar y comunicar su antigüedad antes de llamarlos actuales.
- La guardia saliente limita por minuto y reserva diaria; no implementa un control de ráfagas por segundo del proveedor.
- Pruebas simuladas y compilación no acreditan despliegue, HTTPS o integración real. La demo requiere la cuenta de Bryan y una versión integrada.
- El acceso fijo no implementa OAuth para una distribución pública multiusuario.
- La página /demo es para probar en local. En un despliegue con la API real queda apagada; si la enciendes con ENABLE_DEMO=true, cualquiera puede ver la página, pero sin el token no puede usar ninguna herramienta.

## Estructura

```text
src/                 Núcleo, herramientas, middleware, servicios y esquemas
tests/               Pruebas y fixtures simulados; capturas reales separadas
scripts/             Grabador de respuestas reales
public/demo/         Página para probar las herramientas en el navegador
docs/demo/           Diseño de esa página: PRODUCT y DESIGN
docs/12–15           Guías de conexión, despliegue, demo y entrega
docs/auditoria-seguridad.md  Auditoría de seguridad y estado de los arreglos
Dockerfile           Compilación y ejecución, sin secretos
.env.example         Nombres de configuración, nunca claves reales
```

## Cómo se hizo

Proyecto de práctica para portafolio, construido a partir de los requisitos de un aviso real publicado en Workana (no fue un encargo pagado).

- **Bryan Córdova** definió el alcance a partir del aviso y coordinó el desarrollo con asistentes de IA (Claude, Gemini y ChatGPT) mediante especificaciones y contratos por escrito. Revisó cada entrega, encargó una auditoría de seguridad y pidió sus correcciones.
- **Pendiente:** probar contra API-Football real y desplegar en Railway. Hasta entonces, todo lo anterior está verificado solo con datos simulados.

## Licencia

MIT. Conservar los avisos que correspondan al reutilizar el código. Para un cliente, acordar los derechos de la copia de entrega sin borrar los avisos de componentes reutilizados.
