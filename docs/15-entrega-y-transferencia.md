---
tipo: guia
ia: ChatGPT Sol 6.1
proyecto: WA-01 Servidor MCP para Claude y API-Football
tags: [freelancer, practica, mcp, entrega]
---

# 15 Entrega y transferencia

Demo: [14-prueba-en-vivo](14-prueba-en-vivo.md) · Despliegue: [13-guia-despliegue-railway](13-guia-despliegue-railway.md)

## Mantener separado el portafolio

El repositorio de práctica queda como proyecto de Bryan. **No se transfiere este portafolio** por preparar un ejemplo de encargo. Para un cliente real se acuerdan alcance, derechos y licencia, y se prepara una copia independiente en otra carpeta.

No ejecutar operaciones de limpieza sobre el original. La siguiente lista es una guía para una futura copia del cliente; aquí no se borró ni transfirió nada.

## Preparar la copia del cliente

1. Copiar o clonar la versión integrada y probada a una carpeta nueva. Revisar que se está trabajando en esa copia.
2. En la copia, excluir docs/01 a docs/11, docs/entregas/, NOTAS-ARGON.md y NOTAS-SOL.md. Mantener las guías 12–15 y actualizar sus enlaces para que no apunten a notas internas eliminadas.
3. Cambiar el README para describir el encargo y su alcance real. Quitar la nota de práctica solo en esa copia, sin convertir retrospectivamente el portafolio en un trabajo contratado.
4. Revisar .env, logs, capturas, respuestas del proveedor, tokens y datos privados. No transferir credenciales personales de Bryan.
5. Acordar LICENSE. Si reutilizas código MIT, conservar los avisos de copyright/licencia que correspondan; no reemplazar simplemente la autoría ajena. Agregar los derechos de las nuevas aportaciones según el acuerdo con el cliente.
6. Crear un repositorio nuevo con historial limpio desde los archivos revisados. Si la copia venía de un clon, verificar su ruta y retirar solo en ella los metadatos Git anteriores antes de git init. Revisar de nuevo el contenido antes de subirlo.
7. Ejecutar instalación, typecheck, build y tests; guardar el acta de demo y los límites de cobertura.

## GitHub

En el repositorio nuevo, el administrador puede ir a **Settings → Danger Zone → Transfer** y completar destino y confirmación. Verificar en pantalla los nombres exactos. El destino no debe tener otro repositorio del mismo nombre. Para transferir a otra cuenta personal, la invitación expira si no se acepta en un día. Actualizar después el remoto con git remote set-url origin <nueva-url>. [Guía oficial de GitHub](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository).

Antes de confirmar, acordar quién administrará acceso, facturación y actualizaciones. Transferir el código no transfiere automáticamente las cuentas de API-Football o el alojamiento.

## Railway y credenciales

La opción más directa es desplegar desde el inicio en una cuenta o workspace del cliente. Para transferir un proyecto existente, Railway exige suscripciones Hobby o Pro activas en origen y destino; Trial/Free no cumplen ese requisito. Revisar invitaciones, permisos y el botón de transferencia en pantalla. [Reglas oficiales](https://docs.railway.com/projects).

El cliente proporciona su clave de API-Football. Cambiar MCP_AUTH_TOKEN por uno nuevo que solo controle el cliente y recrear el conector con esa credencial. No incluir tokens en el ZIP, la guía, capturas o mensajes. Revisar logs anteriores si se utilizó el token en la URL.

## Lista de entrega

- [ ] Repositorio y licencia acordados, sin secretos ni notas internas innecesarias.
- [ ] URL HTTPS y /health comprobados; USE_MOCK=false para la prueba real.
- [ ] Conector de Claude probado con el token del cliente.
- [ ] Nueve funciones revisadas con su cobertura y límites anotados.
- [ ] Cuatro métodos reales de Argon implementados; ninguna prueba roja por NOT_IMPLEMENTED.
- [ ] Guías, comandos y costos externos explicados.
- [ ] Responsables de facturación, renovación y soporte definidos.
- [ ] Cliente puede ejecutar y mantener el proyecto siguiendo la documentación.

Una versión con ejemplos puede mostrarse en el portafolio como demostración simulada. Solo atribuir conexión en vivo y funcionalidades reales a la versión que se haya probado.
