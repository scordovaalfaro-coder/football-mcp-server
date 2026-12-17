---
tipo: guia
ia: ChatGPT Sol 6.1
proyecto: WA-01 Servidor MCP para Claude y API-Football
tags: [freelancer, practica, mcp, railway, despliegue]
---

# 13 Publicar en Railway

Conexión: [12-guia-conexion-claude](12-guia-conexion-claude.md) · Prueba: [14-prueba-en-vivo](14-prueba-en-vivo.md) · Entrega: [15-entrega-y-transferencia](15-entrega-y-transferencia.md)

## Preparar una versión integrada

Esta entrega todavía tiene pruebas rojas esperadas por NOT_IMPLEMENTED. No publicarla como versión final. Claude debe integrar los cuatro métodos de Argon, revisar Sol y conseguir que typecheck y tests pasen. Después ejecutar npm run build y comprobar el Dockerfile existente. Esta guía no crea railway.json, railway.toml ni cambia Dockerfile.

Railway ha deprecado Config as Code: los archivos antiguos dejan de leerse el 2026-12-01 y los servicios nuevos no deben depender de ellos. Aquí usaremos el panel. [Documentación oficial](https://docs.railway.com/config-as-code).

## Crear el servicio

1. Subir a GitHub la carpeta del proyecto integrado, con package.json y Dockerfile en su raíz, sin .env, tokens ni claves.
2. En Railway, crear un proyecto y elegir **Deploy from GitHub repo**. Verificar en pantalla el nombre exacto del botón y seleccionar el repositorio.
3. Confirmar en los logs de construcción que se usa el Dockerfile. Si es un monorepo, seleccionar como Root Directory la carpeta que lo contiene; verificar en pantalla.
4. Agregar estas variables al servicio:

| Variable | Valor o acción |
| --- | --- |
| MCP_AUTH_TOKEN | Token propio generado al azar; al menos 32 caracteres variados de letras, números, guion o guion bajo (uno repetitivo se rechaza) |
| API_FOOTBALL_KEY | Clave del proveedor; no mostrarla en capturas |
| API_FOOTBALL_BASE_URL | https://v3.football.api-sports.io |
| USE_MOCK | false para la demo real |
| TRUST_PROXY | true detrás del proxy de Railway; el código confía en un salto |
| ALLOWED_HOSTS | El hostname público generado, sin https:// ni rutas. Si queda vacío, el servidor solo acepta localhost y responde 403 |
| ALLOW_TOKEN_IN_URL | Solo true si el conector de claude.ai de tu cuenta no tiene "Request headers"; si no, no definirla |
| API_FOOTBALL_PER_MINUTE | 250 como margen propuesto para Pro, tras confirmar que la cuenta admite 300/min |
| API_FOOTBALL_DAILY_RESERVE | 100 como reserva propuesta para Pro |

Railway proporciona PORT; no hace falta fijarlo. Los valores 250 y 100 no se autodetectan. Con los valores por defecto del proyecto (8 y 5), la guardia frena la novena petición externa de un minuto. Un intento repetido también puede consumir cuota. La documentación del proveedor informa además un límite por segundo para Pro que la guardia actual no implementa: no lanzar ráfagas, ver NOTAS-SOL.md. [Límites del proveedor](https://www.api-football.com/news/post/how-to-optimize-api-sports-calls-and-quota-usage).

## Dominio y comprobación

En Settings → Networking → Public Networking, usar **Generate Domain** y colocar el hostname resultante en ALLOWED_HOSTS. Railway proporciona dominio y TLS automático. Acceder directamente por HTTPS. [Red pública oficial](https://docs.railway.com/networking/public-networking).

En la configuración del servicio, establecer Healthcheck Path en /health; verificar en pantalla el campo. Railway espera una respuesta 2xx y el timeout predeterminado es 300 s. Ese control decide si el despliegue arranca; no sustituye monitorización permanente. Sus peticiones usan healthcheck.railway.app. En este código /health está antes de la validación Host. [Healthchecks oficiales](https://docs.railway.com/deployments/healthchecks).

Abrir https://<dominio>/health. Debe responder status ok y mock false para la demo real. Después conectar el cliente según [12-guia-conexion-claude](12-guia-conexion-claude.md); /health por sí solo no demuestra acceso a API-Football.

## Costos para presupuestar

Referencias consultadas el 2026-10-19, no una factura ni una compra realizada:

| Servicio | Referencia mensual |
| --- | --- |
| Railway Hobby | USD 5 mínimos, con USD 5 de consumo incluidos; lo que exceda se cobra adicionalmente |
| API-Football Pro | USD 19 y 7 500 peticiones diarias |
| Base conjunta | USD 24 antes de extras, impuestos y cambio de moneda |

Fuentes: [Railway](https://railway.com/pricing), [API-Football](https://www.api-football.com/pricing/). No garantizar que un servidor siempre quede dentro del consumo incluido. El Trial de Railway concede USD 5 una vez; verificar plazo y elegibilidad en la cuenta.

La página pública de API-Football confirma que Free tiene 100 consultas diarias y restricciones de temporadas. Las restricciones exactas de last/next y años deben comprobarse en el dashboard o en la respuesta PLAN_LIMIT; no dar por vigente en todas las cuentas la cifra «2022–2024» del prompt. Para la demo actual, planificar Pro o un plan que confirme esa cobertura.

Como **ejemplo aritmético**, a S/ 3,44 por USD: USD 24 serían S/ 82,56. No hemos verificado ese valor como tipo de cambio oficial BCRP del día. Si a ambas partidas se les aplica 18% de IGV, el ejemplo sería USD 28,32 o S/ 97,42. Confirmar el impuesto que corresponda y la factura; no añadirlo dos veces si ya está incluido. La SUNAT explica el régimen de servicios digitales para personas naturales sin actividad empresarial. [Referencia SUNAT](https://orientacion.sunat.gob.pe/igv-servicios-digitales). La tarjeta puede usar otro cambio o cobrar cargos adicionales.

Alternativas: Render Starter suele presupuestarse desde USD 7, pero confirmar en su [página de precios](https://render.com/pricing). El servicio gratis se suspende tras inactividad y requiere despertar, por lo que no se propone para una demo confiable. [Límites gratuitos de Render](https://render.com/docs/free). Fly.io cobra por recursos, región y máquinas: verificar su [calculadora](https://docs.fly.io/about/pricing); no adoptar USD 2,19 como cotización fija. Si se elige Fly, revisar cantidad de máquinas y autoapagado antes de lanzar; esta guía no configura esa plataforma.

## Control del gasto

En la página Usage del workspace, buscar **Set Usage Limits** y configurar una alerta de correo y un Hard limit para Compute Usage. Verificar en pantalla el mínimo permitido: no se confirmó aquí que sea exactamente USD 10. El límite duro puede apagar el servidor cuando se alcanza; elegirlo sabiendo ese efecto. No confundirlo con Agent Usage. [Control de costos oficial](https://docs.railway.com/pricing/cost-control).

El despliegue, los planes y las pruebas con claves los realiza Bryan en sus cuentas después de integrar. Esta guía no ha publicado ni contratado ningún servicio.
