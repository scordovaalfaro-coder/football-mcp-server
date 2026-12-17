
# Auditoría de seguridad del servidor MCP API-Football


Revisión defensiva hecha el 02-11-2026 con apoyo de IA (Claude). El objetivo era atacar el código propio para encontrar debilidades y patrones de error. La auditoría no cambió código; los arreglos vinieron después, a pedido de Bryan (ver «Estado tras los arreglos (v6)», al final).

## Cómo se probó

- Se leyó todo el código de `src/`, la página `public/demo/`, los scripts, el Dockerfile, la configuración y el transporte del SDK de MCP.
- Seis frentes de ataque: acceso y token, límites y cuota, entradas, página de demo y cabeceras, secretos y despliegue, y riesgos propios de MCP.
- Cada hallazgo se reprodujo en local con el servidor en modo simulado o contra una API-Football **falsa** que contaba y registraba las peticiones salientes. No se tocó la API real ni ningún servidor publicado.
- Lo que depende de Railway (cuántos proxies pone delante, qué guarda en sus registros) no se pudo comprobar desde aquí y se marca como no probado.

## Resumen

El núcleo está bien hecho: no hay XSS en la demo, el token se compara de forma segura, la clave de API-Football nunca sale en errores ni registros, las URLs hacia arriba se codifican bien y el Docker corre sin root. Las debilidades están en los **bordes**: los límites cuentan la cosa equivocada, varias protecciones vienen apagadas por defecto y el texto que llega de API-Football pasa sin filtro hasta Claude.

| Nivel | Cantidad |
|---|---|
| Alta | 1 |
| Media | 3 |
| Baja | 10 (una más se descartó al verificar) |
| Informativa | 5 |

El hallazgo más grave **es un error que ya había aparecido en un proyecto anterior** (regla W4): un límite por IP que, detrás de un proxy, se convierte en un botón para tumbar el servicio a todos.

## Hallazgos principales

### A1. Cualquiera puede bloquear a todos los usuarios con 10 peticiones por minuto (Alta)

- **Dónde:** `src/middleware/auth.ts:44-50`, `src/config/env.ts:51`, `.env.example:36`.
- **Qué pasa:** tras 10 tokens equivocados en un minuto desde una IP, esa IP recibe 429 **antes de comparar el token**, así que también se rechaza a quien manda el token correcto. Con `TRUST_PROXY=false` (el valor por defecto), detrás del proxy de Railway todos los clientes tienen la misma IP.
- **Ataque:** alguien sin token manda 10 peticiones con tokens inventados cada minuto. Desde la petición 11, Claude recibe 429 aunque tenga el token bueno. Cuesta 10 peticiones por minuto.
- **Prueba:** reproducido por tres frentes por separado. Con 10 tokens malos desde IPs distintas, la petición 11 con el token válido devolvió `429 Too Many Requests`.
- **Matiz:** con `TRUST_PROXY=true`, como pide el README para Railway, el bloqueo queda por cliente y deja de ser global. Aun así, quienes compartan IP (misma red, NAT de operador) se bloquean entre sí. No se comprobó si Railway pone uno o más proxies delante. Si pone más de uno, el problema vuelve aunque `TRUST_PROXY=true`.
- **Arreglo:** comparar primero el token y contar o bloquear solo los fallos, para que un token válido nunca reciba 429 por culpa de otro. Hacer que el arranque avise si `TRUST_PROXY` está en false con la API real.

### M1. Una sola petición puede lanzar hasta 100 llamadas a herramientas (Media)

- **Dónde:** `src/app.ts:80`, `src/middleware/rateLimit.ts:33`, SDK `webStandardStreamableHttp.js:504` (lotes de hasta 100 mensajes).
- **Qué pasa:** el SDK acepta un lote JSON-RPC (un arreglo de hasta 100 `tools/call` en una sola petición HTTP), pero el límite de entrada cuenta **una** por petición HTTP. Los 60 por minuto se convierten en hasta 6000 ejecuciones.
- **Prueba:** un POST con 100 `get_fixtures` de fechas distintas bajó `RateLimit-Remaining` en solo 1 y la API falsa recibió exactamente 100 peticiones (con la guardia saliente subida). Con la guardia normal (8 por minuto) salieron 8. Lo que de verdad protege la cuota es `apiGuard`, no el límite de entrada.
- **Requisito:** hace falta el token.
- **Arreglo:** contar una unidad por cada mensaje del lote, o rechazar lotes de más de 1 a 5 mensajes antes de `handleMcp`.

### M2. El token viaja en la dirección y aparece en una página de error (Media)

- **Dónde:** `src/app.ts:80` (ruta `/mcp/:token`), `src/middleware/auth.ts:26-31`.
- **Qué pasa:** la opción `/mcp/<token>` pone el único secreto del servidor en la URL. Railway, los proxies y las herramientas de monitoreo suelen guardar las rutas en sus registros. Además, Express responde las rutas desconocidas con su página por defecto, que **repite la ruta completa**. El código quería evitar justo eso: `onError` limpia los 4xx, pero esta página no pasa por él.
- **Prueba:** `POST /mcp/<token>/extra` devolvió `Cannot POST /mcp/<token>/extra` con el token en claro (comprobado otra vez en la verificación). Lo de los registros de Railway no se pudo observar desde aquí.
- **Detalle extra:** si llegan token en la ruta y en la cabecera, gana siempre el de la ruta.
- **Arreglo:** un 404 propio en JSON que no repita la ruta. Dejar `/mcp/<token>` apagado por defecto, para encenderlo solo cuando el conector no permita cabeceras.

### M3. El texto que viene de API-Football llega a Claude tal cual (Media, probabilidad baja)

- **Dónde:** `src/tools/views.ts`, `src/tools/result.ts:28-31` y `:58`, `src/services/apiFootballService.ts:93` y `:118`.
- **Qué pasa:** nombres, estadios, comentarios de eventos, motivos de lesión y los mensajes de error de arriba se entregan sin marcar ni recortar. El riesgo propio de MCP es la **inyección indirecta**: si un texto de arriba dice «ignora tus instrucciones…», Claude lo lee como parte del resultado, y en una conversación con otros conectores (correo, archivos) podría actuar sobre ellos.
- **Prueba:** con una API falsa, `get_fixtures` y `get_match_events` entregaron a Claude un texto inyectado palabra por palabra. Un error de arriba con una ruta interna inventada salió completo en el mensaje: `Detalle: token: Internal path /srv/app/...`. Una respuesta mal formada mostró el mensaje interno del validador.
- **Matiz:** API-Football es una fuente curada y las herramientas solo leen, así que la probabilidad real es baja. Lo que falta es la frontera.
- **Arreglo:** recortar el largo de los campos de texto libre; devolver mensajes de error fijos por código y dejar el detalle solo en el registro del servidor.

## Hallazgos bajos

| Id | Debilidad | Dónde | Arreglo corto |
|---|---|---|---|
| B1 | Con `TRUST_PROXY=true` y el servidor alcanzable **sin pasar por el proxy**, se esquiva el freno de tokens cambiando `X-Forwarded-For`. Cada IP inventada agrega una entrada en memoria (unos 37 MB tras 6000 intentos). A través de un proxy normal no funciona: verificado, se bloqueó en el intento 11. | `src/app.ts:41`, `src/middleware/slidingWindow.ts:6` | Tope de entradas en el mapa y que el servidor solo sea alcanzable por el proxy. |
| B2 | Sin validación de `Host` por defecto (`ALLOWED_HOSTS` vacío) y `Origin` no se valida nunca, aunque la especificación MCP lo pide contra el DNS rebinding. El token y la falta de CORS lo frenan. | `src/app.ts:50`, `:62`, `src/config/env.ts:53` | Validar `Origin` y `Host` y exigir `ALLOWED_HOSTS` con la API real. |
| B3 | Cabeceras de seguridad solo en `/demo`: faltan HSTS en todas las rutas y `nosniff` y anti-enmarcado en `/mcp` y `/health`. | `src/app.ts:27-36` | Un middleware global con esas cabeceras. |
| B4 | `search.name`, `search.country` y `get_player_stats.search` no tienen largo máximo: 90 000 caracteres llegan a la URL de arriba y gastan un turno de cuota. | `src/tools/search.ts:17-18`, `src/tools/playerStats.ts:20` | `.max(60)` o similar. |
| B5 | `get_match_events` no recorta la lista (las demás herramientas sí) y la salida va duplicada en texto y en `structuredContent`: 800 eventos falsos dieron 897 KB. | `src/tools/matchCenter.ts:79-85` | Usar `limited()` como en las demás. |
| B6 | `API_FOOTBALL_BASE_URL` acepta `http://` y cualquier host, y el `fetch` sigue redirecciones: la clave se mandaría en claro o a otro dominio. El script `grabar-respuestas.mts` sí lo valida; el servicio no. | `src/config/env.ts:32`, `src/services/apiFootballService.ts:193` | Misma validación que el script y `redirect: "error"`. |
| B7 | Un token de 32 letras `a` se acepta: se valida la forma, no la fuerza. | `src/config/env.ts:21-29` | Rechazar tokens repetitivos o con pocos caracteres distintos. |
| ~~B8~~ | ~~La guardia saliente reintenta su propio límite local.~~ **Descartado al verificar:** el límite local se lanza antes de entrar al ciclo de reintentos y, en un reintento, falla sin volver a esperar. Solo se reintenta el 429 del proveedor, que es lo esperado. | `src/services/apiFootballService.ts:231`, `src/middleware/apiGuard.ts:78` | Nada que arreglar. |
| B9 | `iniciar-demo.cmd` imprime el token y lo copia al portapapeles. Es a propósito para pegarlo en la demo y el token es solo de la demo simulada. | `iniciar-demo.cmd:30`, `:35` | No reutilizar ese token en producción; se puede mostrar solo el final. |
| B10 | `tests/fixtures/real/` (capturas reales) no está en `.gitignore`. El script ya rechaza guardar la clave. | `.gitignore` | Agregar la carpeta o revisarla antes de subir. |
| B11 | Hay un solo token para todos: el cupo de 60 por minuto es común, y revocar a un cliente obliga a cambiar el token de todos. | `src/middleware/rateLimit.ts:26-27` | Tokens por cliente si hay más de uno. |

**Informativos:**

- `/health` dice versión y modo simulado sin token (`src/app.ts:45`).
- Algunos errores inesperados se registran con su traza completa, sin secretos (`src/app.ts:71`, `src/tools/result.ts:59`).
- En modo sin sesión se puede llamar a herramientas sin `initialize`; es lo esperado.
- Al cambiar el día UTC, la reserva diaria se abre hasta la primera respuesta.
- Las rutas fuera de `/demo` no impiden que las enmarquen, pero hoy no tienen nada que se pueda pulsar.

## Patrones de error que se repiten

1. **Límites que cuentan la cosa equivocada** (A1, M1, B1, B11). Por petición HTTP y no por operación. Por una IP que en realidad es compartida. Por una cabecera que manda el cliente. Por un único token común. Rompe la regla **W4**: es un error que se repite **entre proyectos**.
2. **Protecciones apagadas por defecto** (A1, B2, B6). `TRUST_PROXY=false`, `ALLOWED_HOSTS` vacío, `Origin` sin validar, URL base sin validar. Dependen de que quien despliega recuerde configurarlas. Rompe **S6** (seguro por defecto) y **R10** (configuración validada al arrancar).
3. **Arreglado en un sitio, olvidado en el de al lado** (M2, B3, B5, B6). `onError` limpia los errores pero el 404 por defecto se escapa. Las cabeceras están en `/demo` y no en el resto. `limited()` está en casi todas las herramientas menos en eventos. El script valida la URL base y el servicio no.
4. **Confiar en lo que llega de arriba** (M3, B4, B5). El texto de API-Football va a Claude sin marcar, los errores de arriba se repiten tal cual y faltan topes de tamaño en entradas y salidas. Rompe **S1**, **W7**, **E2** y **R8**.
5. **Comodidad antes que el secreto** (M2, B7, B9). Token en la URL, token débil aceptado, token impreso. Cada caso tiene su motivo, pero juntos debilitan el único secreto del servidor.

Contexto: este código es del 20-10-2026 y las las reglas de código del autor son del 30-10-2026. Casi todo lo encontrado ya lo cubre alguna regla, así que el checklist **09** lo habría detectado antes de entregar.

### Reglas nuevas que convendría añadir

- **W4 ampliada:** el contador de fallos nunca bloquea a quien presenta una credencial válida, y el límite se cuenta por operación (cada mensaje de un lote), no por petición HTTP.
- **Datos de terceros hacia un modelo:** el texto externo que se le pasa a una IA se recorta, se marca como dato y nunca se mezcla con instrucciones.
- **Secretos fuera de la URL:** si no hay otra opción, el 404 y los errores no repiten la ruta.
- **Un arreglo se busca en todos los hermanos:** al corregir un fallo, buscar el mismo patrón en las rutas, herramientas y scripts parecidos.

## Lo que resistió

- **XSS en la demo:** no hay. Todo pasa por `h()` con `textContent`, sin `innerHTML` ni `eval`. La CSP estricta bloqueó un script insertado, probado en Chromium.
- **Token:** se compara con `timingSafeEqual` sobre SHA-256. En la demo solo vive en `sessionStorage`, nunca en la URL, y se enmascara en la vista de la petición.
- **Sin CORS:** otro sitio no puede leer las respuestas de `/mcp` y no hay CSRF, porque no se usan cookies.
- **Peticiones a API-Football:** `URLSearchParams` codifica todo (`&`, `=`, `..`, saltos de línea). Los endpoints son fijos y zod descarta argumentos extra y `__proto__`.
- **Clave de API-Football:** solo viaja en cabecera. No apareció en errores ni registros en seis modos de fallo distintos.
- **Cuerpo de la petición:** se lee después del token y del límite, con tope de 100 KB.
- **Límites internos:** caché con tope de 500, peticiones idénticas unificadas y tiempo máximo en cada llamada saliente.
- **Métodos:** GET y DELETE devuelven 405, y una herramienta desconocida se rechaza.
- **Despliegue:** Dockerfile en dos etapas, sin root y sin `.env`. Las dependencias de producción no tienen versiones vulnerables conocidas; los avisos de `vitest` son solo de desarrollo.
- **Script de capturas reales** (`grabar-respuestas.mts`): bien endurecido.

## Orden sugerido para arreglar

1. A1: comparar el token antes del freno y avisar si `TRUST_PROXY` está mal con la API real.
2. M1: contar los lotes por mensaje o limitarlos.
3. M2, B2 y B3: un 404 propio, cabeceras globales, `Origin` y `Host` validados, y `/mcp/<token>` como opción explícita.
4. M3, B4 y B5: topes de largo, errores genéricos y `limited()` en eventos.
5. B6 y B7: validar la URL base y la fuerza del token al arrancar.

Cada arreglo debería llevar su prueba en `tests/`, como piden las reglas.

## Estado tras los arreglos (v6)

Bryan pidió arreglarlo el 02-11-2026. Quedó en la versión 0.3.0.

- Hay 126 pruebas en verde, 22 de ellas nuevas en `tests/security.test.ts`. Cada prueba nueva falla si se devuelve a la versión 5 el archivo que cubre.
- Los ataques de la auditoría se repitieron contra el servidor compilado y ya no funcionan. Por ejemplo, tras 10 tokens malos el bueno entra con 200, un lote de 100 recibe 400 y `/mcp/<token>/extra` responde «Ruta no encontrada».
- La demo sigue conectando y ejecutando herramientas en Chromium.

| Id | Estado | Cómo |
|---|---|---|
| A1 | Arreglado | El token válido se compara primero y nunca recibe 429. El freno por IP solo afecta a tokens malos. Se rechaza un token débil y el arranque con la API real avisa si `TRUST_PROXY` o `ALLOWED_HOSTS` faltan. |
| M1 | Arreglado | El cupo se cuenta por mensaje y un lote de más de 10 recibe 400. |
| M2 | Arreglado | `ALLOW_TOKEN_IN_URL` viene apagado. Las rutas desconocidas responden JSON sin repetir la URL. Si llegan header y URL, manda el header. |
| M3 | Mitigado | Toda salida pasa por `cleanText`: quita caracteres ocultos (incluidas las etiquetas Unicode), junta los saltos de línea y corta en 500. Los errores del proveedor se cortan en 200 y ya no llevan el mensaje del validador. Las instrucciones del servidor le dicen a Claude que esos textos son datos. No se puede impedir del todo que un modelo lea un texto. |
| B1 | Arreglado | El mapa tiene un tope de 10 000 claves y consultar ya no crea claves. |
| B2 | Arreglado | Host se valida siempre (vacío = solo localhost). Origin se valida contra los propios dominios, claude.ai y `ALLOWED_ORIGINS`. |
| B3 | Arreglado | Cabeceras de seguridad en todas las respuestas y HSTS cuando llega por HTTPS. |
| B4 | Arreglado | Largo máximo de 80, 60 y 60 caracteres. |
| B5 | Arreglado | Tope de 100 eventos, con `count` y `truncated`. El texto duplicado en `structuredContent` se mantiene porque lo pide la especificación MCP. |
| B6 | Arreglado | Solo `https` (`http` solo en localhost), sin credenciales ni ruta, y el fetch no sigue redirecciones. |
| B7 | Arreglado | Al menos 10 caracteres distintos y unos 128 bits estimados. |
| B9 | Arreglado | `iniciar-demo.cmd` solo muestra los últimos 6 caracteres. |
| B10 | Arreglado | `tests/fixtures/real/` está en `.gitignore`. |
| B11 | Sin cambio | Un solo token es lo que pide el aviso. Si hay varios clientes, conviene un token por cliente. |
| Informativos | En parte | `/health` ya no dice nombre ni versión y los registros ya no guardan la traza completa. Siguen igual `initialize` opcional (comportamiento esperado sin sesión) y la ventana al cambiar el día UTC, que es mínima. |

Archivos tocados:

- `src/app.ts`, `src/config/env.ts`, `src/index.ts`
- `src/middleware/auth.ts`, `src/middleware/rateLimit.ts`, `src/middleware/slidingWindow.ts`
- `src/services/apiFootballService.ts`
- `src/tools/index.ts`, `src/tools/result.ts`, `src/tools/search.ts`, `src/tools/playerStats.ts`, `src/tools/matchCenter.ts`
- `public/demo/app.js` (ya no muestra la versión)
- `iniciar-demo.cmd`, `.env.example`, `.gitignore`
- `README.md`, `docs/12` y `docs/13`
- Pruebas: `tests/env.test.ts`, `tests/http.test.ts` y `tests/security.test.ts`

**Pendiente:** nada se probó contra API-Football real ni en Railway; por ejemplo, no se sabe cuántos proxies pone Railway delante. 
