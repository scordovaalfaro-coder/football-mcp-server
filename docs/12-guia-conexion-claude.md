---
tipo: guia
ia: ChatGPT Sol 6.1
proyecto: WA-01 Servidor MCP para Claude y API-Football
tags: [freelancer, practica, mcp, conexion]
---

# 12 Conectar el servidor con Claude

Despliegue: [13-guia-despliegue-railway](13-guia-despliegue-railway.md) · Demo: [14-prueba-en-vivo](14-prueba-en-vivo.md)

## Antes de empezar

Claude debe haber integrado Argon y esta entrega. Para una prueba real, configurar USE_MOCK=false y una clave con acceso al partido elegido. /health indica si el servidor está en modo mock, pero no prueba que API-Football funcione.

El servidor necesita una URL HTTPS accesible desde internet: el conector remoto llega desde Anthropic, no desde tu PC. localhost solo sirve para pruebas locales con Inspector o un cliente local. [Requisitos oficiales de Claude](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).

## claude.ai

1. En Pro/Max, abrir **Customize → Connectors → + Add → Add custom connector**. En Team/Enterprise, el responsable autorizado lo agrega desde **Organization settings → Connectors → Add → Custom → Web** y después los miembros se conectan. Free permite un conector personalizado. Verificar en pantalla los nombres y permisos de tu cuenta.
2. Escribir un nombre, por ejemplo «Fútbol», y https://<dominio>/mcp. Pulsar Continue.
3. En Authentication, seleccionar **No sign in** para este servidor de token fijo; eso no desactiva el middleware que exige el token.
4. Si aparece **Request headers**, agregar authorization con el valor **Bearer <token>**. Se envía el valor completo; no omitir Bearer.
5. Terminar de agregar y habilitar el conector en la conversación.

La configuración de cabeceras está documentada por Anthropic; su disponibilidad y edición en tu cuenta se deben comprobar. Para cambiar credenciales, la vía documentada es quitar el conector y volverlo a agregar. [Guía oficial](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).

Si tu cuenta no muestra Request headers, poner ALLOW_TOKEN_IN_URL=true en Railway y usar https://<dominio>/mcp/<token> (viene apagado por defecto). **Esa URL contiene la contraseña**: no compartirla ni mostrarla en capturas. Aunque la aplicación evita registrar rutas normales, el proxy o el hosting pueden guardar la URL. Preferir cabeceras cuando estén disponibles y cambiar el token si se expone.

Usar después el conector desde móvil es distinto de crearlo allí: verificar en pantalla si la app permite agregar uno. No presupongas que todas las opciones web existen en móvil. Los límites exactos de tamaño de respuesta y duración de llamada de tu cuenta también se deben verificar; las cifras de 150 000 caracteres y 240 s del prompt no se adoptan aquí como garantía comprobada.

## Claude Code

Desde tu terminal, sustituyendo los marcadores solo en tu equipo:

```sh
claude mcp add --transport http futbol https://<dominio>/mcp --header "Authorization: Bearer <token>"
```

Revisar la ayuda de la versión instalada si cambia la sintaxis. No pegar un comando con el token real en mensajes o capturas; también puede quedar en el historial de la terminal.

## MCP Inspector

Ejecutar npm run inspector. Elegir **Streamable HTTP**, URL https://<dominio>/mcp y cabecera Authorization: Bearer <token>. En local, usar http://localhost:3000/mcp. Comprobar que lista 13 herramientas y ejecutar list_leagues antes de consumir API.

## Problemas habituales

| Resultado | Qué revisar |
| --- | --- |
| 401 | Token ausente, incorrecto, con espacios o que no coincide con el del servidor |
| 403 | Dominio de la URL ausente de ALLOWED_HOSTS (vacío = solo localhost), u origen de navegador no permitido (ALLOWED_ORIGINS); /health puede seguir funcionando |
| 404 en /mcp/<token> | El token en la URL está apagado: usar el header o ALLOW_TOKEN_IN_URL=true |
| 405 al abrir /mcp en el navegador | GET no es una invocación MCP; la ruta usa POST y Streamable HTTP |
| 429 | Límite de peticiones del servidor; esperar Retry-After. Una herramienta también puede devolver RATE_LIMIT del proveedor |
| PLAN_LIMIT | El plan de API-Football no cubre los parámetros, temporada o consulta |
| NOT_IMPLEMENTED | Faltan los métodos reales de Argon; no se corrige comprando un plan |
| No alcanza el servidor / pide login | Revisar HTTPS, dominio, ruta, Authentication y token. Evitar redirecciones de dominio |
| Devuelve ejemplos | USE_MOCK sigue en true; no es una prueba de datos reales |

El código usa token fijo, no un servidor OAuth. No inventar credenciales OAuth para resolver un diálogo de conexión.

## Nueve preguntas para comprobar las funciones del aviso

1. «¿Qué partidos hay el <fecha> en la liga <id>, con hora de Lima, estado y marcador?»
2. «Muéstrame las alineaciones y formación publicadas para el partido <id>.»
3. «Dame remates, posesión, córners, tarjetas y xG disponible del partido <id>.»
4. «Resume goles, cambios y expulsiones del partido <id>.»
5. «Muéstrame los últimos diez enfrentamientos de <equipo A> y <equipo B>.»
6. «Resume los últimos cinco partidos finalizados de <equipo>, incluidos goles del primer tiempo.»
7. «¿Cómo está la tabla de la liga <id> en la temporada <año>?»
8. «¿Qué lesionados, suspendidos y jugadores en duda reporta el proveedor para el partido <id>?»
9. «Busca el equipo <nombre> y la liga <nombre>; si hay varias coincidencias, muéstralas.»

Completar IDs y fecha antes de preguntar. Si la API no publica algo, la respuesta debe decirlo y no inventarlo.
