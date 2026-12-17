---
name: MCP Football Demo
description: Una mesa de consulta de fútbol, desde la herramienta hasta el resultado MCP.
colors:
  canvas: "oklch(96.5% 0.012 158)"
  surface: "oklch(99% 0.006 158)"
  surface-alt: "oklch(93% 0.025 158)"
  ink: "oklch(26.5% 0.035 158)"
  muted: "oklch(44% 0.035 158)"
  line: "oklch(85% 0.025 158)"
  control: "oklch(56% 0.04 158)"
  shell: "oklch(32% 0.078 158)"
  shell-ink: "oklch(98% 0.012 158)"
  shell-muted: "oklch(83% 0.035 158)"
  shell-line: "oklch(62% 0.055 158)"
  shell-hover: "oklch(39% 0.075 158)"
  action: "oklch(86% 0.14 88)"
  action-hover: "oklch(80% 0.14 88)"
  action-ink: "oklch(26.5% 0.035 158)"
  home: "oklch(40% 0.09 158)"
  away: "oklch(74% 0.07 158)"
  home-text: "oklch(35% 0.075 158)"
  away-text: "oklch(42% 0.04 158)"
  error: "oklch(43% 0.14 28)"
  error-bg: "oklch(96% 0.018 28)"
  warn: "oklch(43% 0.07 80)"
  warn-bg: "oklch(95% 0.045 88)"
  live: "oklch(43% 0.14 28)"
  live-bg: "oklch(96% 0.018 28)"
  code-key: "oklch(39% 0.09 158)"
  code-string: "oklch(40% 0.07 65)"
  code-number: "oklch(39% 0.07 260)"
  code-literal: "oklch(41% 0.10 28)"
  focus: "oklch(37% 0.09 158)"
  select-bg: "oklch(85% 0.06 158)"
  select-ink: "oklch(24% 0.04 158)"
  canvas-dark: "oklch(19.5% 0.022 158)"
  surface-dark: "oklch(24.5% 0.025 158)"
  surface-alt-dark: "oklch(29% 0.035 158)"
  ink-dark: "oklch(93% 0.015 158)"
  muted-dark: "oklch(77% 0.025 158)"
  line-dark: "oklch(40% 0.035 158)"
  control-dark: "oklch(65% 0.04 158)"
  shell-dark: "oklch(27% 0.055 158)"
  shell-line-dark: "oklch(58% 0.055 158)"
  shell-hover-dark: "oklch(35% 0.06 158)"
  home-dark: "oklch(76% 0.075 158)"
  away-dark: "oklch(46% 0.07 158)"
  home-text-dark: "oklch(87% 0.055 158)"
  away-text-dark: "oklch(80% 0.035 158)"
  error-dark: "oklch(85% 0.08 28)"
  error-bg-dark: "oklch(30% 0.06 28)"
  warn-dark: "oklch(86% 0.10 88)"
  warn-bg-dark: "oklch(31% 0.04 88)"
  live-dark: "oklch(85% 0.08 28)"
  live-bg-dark: "oklch(30% 0.06 28)"
  code-key-dark: "oklch(84% 0.075 158)"
  code-string-dark: "oklch(84% 0.065 88)"
  code-number-dark: "oklch(84% 0.065 260)"
  code-literal-dark: "oklch(85% 0.08 28)"
  focus-dark: "oklch(84% 0.075 158)"
  select-bg-dark: "oklch(42% 0.075 158)"
  select-ink-dark: "oklch(97% 0.01 158)"
typography:
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 650
  title:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1.266rem"
    fontWeight: 700
  heading:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1.424rem"
    fontWeight: 750
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  score:
    fontFamily: "system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.04em"
  score-mobile:
    fontFamily: "system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.04em"
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
spacing:
  micro: "4px"
  tight: "8px"
  compact: "12px"
  standard: "16px"
  group: "20px"
  section: "24px"
  generous: "32px"
  workspace: "40px"
  close: "48px"
components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.action-hover}"
  navigation-selected:
    backgroundColor: "{colors.surface-alt}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
  match:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "24px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
  code:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "20px"
---

# MCP Football · Sistema visual de la demo

## Overview

**Referencia visual: la mesa de consulta del partido.** El armazón verde recuerda una pizarra de fútbol; el resultado usa el ritmo de una ficha de partido y una tabla de liga. La pantalla conserva los controles habituales de una herramienta de trabajo: navegación, parámetros, Ejecutar y tres formatos del mismo resultado.

La jerarquía depende del espacio y del peso de una sola familia. El marcador concentra el mayor tamaño. El recorrido conectado explica la relación entre Claude, el servidor y el proveedor sin convertirla en una fila de tarjetas.

## Colors

El césped profundo ocupa la cabecera y toda la navegación. El fondo claro está teñido de verde; el oscuro tiene un campo más profundo y superficies elevadas propias. Los tokens con sufijo `-dark` sustituyen a sus pares bajo la preferencia del sistema.

- **Armazón:** shell, shell-ink, shell-muted y shell-line sostienen identidad, orientación y controles de acceso.
- **Acción:** action se reserva para Ejecutar. Conectar utiliza los colores del armazón.
- **Lectura:** canvas, surface, surface-alt, ink y muted separan tarea, resultado y ayuda. Los bordes de controles usan control; line agrupa contenido sin simular controles.
- **Datos:** home y away distinguen local y visita por luminosidad, con nombres y cantidades visibles. home-text y away-text aseguran lectura en leyendas y escudos.
- **Estados:** live indica partido en curso; error y warn se acompañan de texto. El JSON asigna tonos propios a claves, cadenas, números y literales.

**Regla del acento útil:** el ámbar identifica la acción; no rellena decoración ni resúmenes. **Regla del dato legible:** el significado nunca depende solamente del color.

## Typography

Se usa system-ui por la CSP, con cuatro tamaños de trabajo fijados en frontmatter. Los títulos emplean peso alto y tracking contenido; los párrafos mantienen un máximo de lectura de 72ch, balance en encabezados y pretty en prosa. No se descargan fuentes.

El marcador utiliza el rol score, y score-mobile hasta 540px. Es el único número grande. Marcadores, minutos, barras, posiciones y tiempos usan cifras tabulares. Los resúmenes compactos conservan el tamaño del cuerpo. Monospace queda reservado al JSON, código e identificadores.

**Regla del marcador:** ningún total de temporada o resumen compite tipográficamente con el resultado del partido.

## Layout

La cabecera ocupa todo el ancho. El cuerpo tiene una navegación del 29%, con mínimo de 280px, y un espacio de trabajo flexible, limitado a 1504px en total. No hay contenedor de tarjeta alrededor del formulario ni del resultado: proximidad, márgenes y separadores organizan la tarea.

A 900px o menos pasa a una columna. El selector se pliega; después de conectar también se pliega el acceso. Elegir una herramienta lleva el foco al título y desplaza hasta ella, sin animar la navegación. Los detalles largos de la herramienta quedan disponibles en un desplegable nativo; la explicación de xG/H2H permanece visible cuando corresponde.

Los parámetros tienen dos columnas y una hasta 540px. Las alineaciones siguen el mismo cambio. Las tres pestañas usan columnas flexibles en móvil; a 320px sus etiquetas pueden ocupar dos líneas. Las tablas y los bloques de código desplazan su contenido dentro de su propia caja. Los resúmenes forman una franja compacta con separadores finos.

## Elevation & Depth

La separación es tonal y plana. Solo la ficha del partido recibe la sombra baja definida en CSS: desplazamiento vertical suave y poca opacidad. Las superficies oscuras se elevan por luminosidad, no por resplandores. El foco es un contorno visible separado del control; en el armazón usa un verde casi blanco y en el contenido el token focus del tema.

## Shapes

Los controles tienen esquinas apenas curvas; avisos y código usan el radio intermedio, y la ficha el mayor. Las pastillas de estado y ejemplos son cápsulas. El escudo de iniciales combina esquinas superiores pequeñas con una base curva: no representa ningún escudo o logo de un club. Los iconos propios comparten trazo de 1.75 unidades y no contienen estilos inline.

## Components

- **Navegación:** texto claro sobre verde, selección clara con peso mayor, hover de color y foco exterior. Los números laterales corresponden a funciones; el encabezado de la herramienta las nombra en palabras.
- **Acceso:** campo de contraseña, ojo con nombre accesible y estado pulsado, Conectar y aviso. Tras conectar el campo se oculta en el desplegable y vuelve a contraseña. Ninguna petición impresa expone el token.
- **Botones y ejemplos:** objetivos de al menos 44px; presión de 160ms con escala .97, o .98 en herramientas. Hover de color a 150ms únicamente con puntero fino. Los cambios de pestaña, herramienta, foco y tema son inmediatos.
- **Pipeline:** un conector continuo enlaza tres nodos. Consultando activa el servidor; solo la respuesta válida completa los tres nodos y muestra la fuente y el tiempo medido. No hay progreso por temporizador.
- **Consulta lenta:** tras 300ms aparece un esqueleto con la forma de una ficha. El resultado rápido no lo muestra. Ejecutar y los controles que cambiarían el contexto están deshabilitados mientras se consulta.
- **Resultado:** Vista, JSON que recibe Claude y Petición MCP implementan tablist, tabpanel, controles asociados, foco itinerante, flechas, Inicio y Fin. Copiar conserva la respuesta completa; el encabezado informa bytes y tokens aproximados.
- **Ficha:** marcador destacado, iniciales, estado textual, metadatos, resultados parciales, eventos y acciones. Los nombres largos envuelven. Las estadísticas no animan sus valores ni sus anchos.
- **Entrada de resultado:** transiciones de opacidad y translateY de 8px durante 250ms, con @starting-style y escalonado de 40ms en un máximo de cuatro bloques. La clase temporal se elimina al terminar y no reaparece al cambiar de pestaña. No bloquea interacción.
- **Movimiento reducido:** conserva fundidos y cambios de color, elimina desplazamientos y escalas, y fija el pulso en vivo. El pulso se pausa cuando la página o el resultado no están visibles.
- **Recuperación:** cada aviso distingue error, ausencia de resultados y primera visita, con una siguiente acción. La región de estado anuncia carga, finalización o error sin leer todo el JSON.

## Do's and Don'ts

- **Do:** usar los roles del tema y comprobar contrastes de texto, foco y controles; preservar el contorno claro en controles del armazón.
- **Do:** mantener el dato del servidor como texto y el token enmascarado en la petición.
- **Do:** permitir que nombres, mensajes y parámetros crezcan; usar scroll interno para tablas/JSON.
- **Do:** mantener el detalle completo disponible aunque la descripción inicial sea breve.
- **Don't:** añadir fuentes, dependencias, estilos inline, logos externos o HTML interpretado desde respuestas.
- **Don't:** convertir resúmenes en tarjetas con números grandes, anidar tarjetas o añadir un rótulo decorativo encima del título.
- **Don't:** animar barras, anchos, altos, márgenes ni todas las propiedades; no retrasar respuestas para escenificar trabajo.
- **Don't:** comunicar estado únicamente por color ni confundir datos ficticios con una consulta real al proveedor.
