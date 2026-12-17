---
tipo: guia
ia: ChatGPT Sol 6.1
proyecto: WA-01 Servidor MCP para Claude y API-Football
tags: [freelancer, practica, mcp, pruebas, demo]
---

# 14 Prueba en vivo de un partido

Preparación: [13-guia-despliegue-railway](13-guia-despliegue-railway.md) · Conector: [12-guia-conexion-claude](12-guia-conexion-claude.md) · Contrato: 09-contrato-v2

## Antes

- Integrar Argon y Sol. Typecheck y todas las pruebas deben pasar. No usar los métodos NOT_IMPLEMENTED como si funcionaran.
- Confirmar Pro activo o un plan que cubra la temporada y partido actuales, con cuota suficiente.
- /health debe mostrar mock false. Conector agregado, token correcto y dominio permitido.
- Tener una conversación nueva, fecha/zona horaria e IDs anotados. Grabar la ventana del cliente, sin mostrar el token, variables o URL secreta.
- Anotar fecha/hora de la prueba, partido y cuota inicial. Una demo grabada se presenta como grabada; no como datos en vivo después de terminar.

## Recorrido

1. Usar list_leagues o search para resolver IDs.
2. Pedir get_live_matches y elegir un encuentro cubierto. Si no hay ninguno, programar la demo; no fabricar un partido activo.
3. Con el fixtureId, pedir get_match_stats, get_match_events y get_match_lineups.
4. Consultar get_injuries para ese partido; si no hay registros, explicar que no confirma ausencia de bajas ni cobertura universal.
5. Con ambos equipos, consultar get_head_to_head. Para uno, get_team_form y get_standings con liga/temporada.
6. Comparar marcador, minuto y algún evento con la misma respuesta del proveedor y anotar la hora. No exigir que una web externa y la API se actualicen al mismo segundo.

## Registro de evidencia

| Función del aviso | Pregunta hecha | Herramienta usada | ¿Correcto? / límite encontrado | Captura o archivo |
| --- | --- | --- | --- | --- |
| Partidos por fecha/liga | | get_fixtures / get_live_matches | | |
| Alineaciones y formación | | get_match_lineups | | |
| Estadísticas y xG disponible | | get_match_stats | | |
| Goles, cambios y expulsiones | | get_match_events | | |
| H2H últimos diez | | get_head_to_head | | |
| Forma y goles al descanso | | get_team_form | | |
| Tabla | | get_standings | | |
| Lesionados y suspendidos | | get_injuries | | |
| Búsquedas | | search / list_leagues | | |

No marcar «correcto» solo porque responde JSON. Revisar IDs, temporada, localía, estado, datos faltantes y si la muestra trae menos partidos de los solicitados. Confirmar con Argon las hipótesis del contrato sobre sustituciones y marcador a los 90 minutos en AET/PEN.

## Consumo y caché

Los valores salen de src/services/cache.ts; segundos desde la consulta, en memoria por instancia:

| Consulta | Caché |
| --- | --- |
| En vivo | 60 s |
| Detalle del partido en vivo | 60 s |
| Detalle previo | 15 min |
| Detalle terminado | 24 h |
| Lesionados | 3 h |
| H2H | 12 h |
| Forma reciente | 1 h |
| Partidos por fecha | 30 min |
| Clasificación | 6 h |
| Búsqueda | 7 días |

Las tres herramientas de detalle deben compartir una petición si usan el mismo partido y timezone. Todas las consultas en vivo comparten live=all y filtran liga localmente. Cambiar parámetros, expirar caché o reiniciar puede gastar otra petición. Los reintentos también gastan cuota; el grabador omite la caché y hace una petición propia.

Un recorrido con búsqueda de equipo y liga, en vivo, detalle, ausencias, H2H, forma, tabla y partidos por fecha consume aproximadamente **nueve consultas externas en frío**, sin fallos ni reintentos. list_leagues no consulta al proveedor. No ejecutarlas simultáneamente: el plan también puede tener límite por segundo. Medir con el header de cuota y registrar consumo final.

La caché vencida se usa como respaldo ante cuota o caída y el código lo registra en consola. Revisar si ese respaldo queda claramente señalado al usuario: una respuesta vieja no debe presentarse como actualización recién obtenida.

## Grabar respuestas para revisar el mapeo

Después de integrar el script, ejecutar desde la raíz:

```sh
npm run grabar -- fixture <id>
npm run grabar -- h2h <equipo-a> <equipo-b>
npm run grabar -- last <equipo>
npm run grabar -- injuries <partido>
```

Cada ejecución hace una sola petición, sin reintentos ni redirecciones. Usa .env o variables del proceso, guarda el sobre recibido en tests/fixtures/real/ y muestra cuota y presencia de errors, no el contenido completo. errors.plan se guarda para diagnosticar límites. No sobrescribe una captura existente: renombrarla o moverla antes de repetir, conservando fecha y origen.

El script impide guardar su clave dentro de la respuesta, pero eso no concede derechos de publicación. Revisar términos de API-Football, datos, permisos y secretos antes de subir capturas o JSON a un repositorio público. No se incluyen respuestas reales en la entrega de Sol.
