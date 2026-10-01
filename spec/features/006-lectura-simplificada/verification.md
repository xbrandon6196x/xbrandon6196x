# Verificación — Lectura simplificada

Fecha: 2026-09-17. Cambios locales, sin publicación.

## Comprobaciones ejecutadas

| Criterio | Resultado | Evidencia |
|----------|-----------|-----------|
| C1 | Pasa | `npx --yes html-validate index.html`, salida 0 sin errores, también sobre el repo original |
| C2 | Pasa | linkinator contra `http://localhost:55137/`, 25 URLs locales con HTTP 200 |
| C3 | Pasa | Cambio ES→EN→ES; todos los .i18n tienen ambos atributos y carecen de hijos HTML. Texto coincide con idioma activo (themeLabel es dinámico por diseño) |
| C4 | Pasa | Sin elementos del contenido desbordados a 320, 390, 900, 901 y 1440 px con todos los detalles abiertos en EN. Capturas revisadas: móvil ES/claro, EN/oscuro y escritorio ambos temas |
| C5 | Pasa | 2,023 → 313 palabras visibles inicialmente; reducción aproximada del 85% |
| C6 | Pasa | 7 secciones principales, 2 enlaces en hero-actions, 2 tarjetas principales, un rol actual |
| C7 | Pasa | Los cinco details abren con Enter, cierran con Espacio y abren/cierran con clic; 20 comprobaciones verdaderas |
| C8 | Pasa | PDFs, imágenes, JS/CSS y audio HTTP 200; anclas internas existentes; CV con apertura/descarga sin object; repo del portafolio corregido |
| C9 | Pasa | Menú móvil abre/cierra y cierra al navegar; ES/EN y tema persisten tras recarga; música ▶→⏸→▶; juego abre, permite escoger Hipodoge y jugar una ronda, Escape cierra y devuelve foco |
| C10 | Pasa | Verificador independiente de solo lectura: revisión sin hallazgos; bitácora 003 y tareas/roadmap sincronizados |

`node --check JS/main.js` y `git diff --check` también pasan.
No se observaron errores ni advertencias de consola en el navegador.

## Revisión independiente

El agente verificador revisó el diff real, las reglas y las specs; volvió a ejecutar
html-validate y linkinator (25/25 HTTP 200), comparó por SHA256 los tres archivos
de la vista previa con el repo y confirmó que AGENTS.md coincide con CLAUDE.md.
Inspeccionó 116 elementos .i18n, estructura, IDs, anclas, enlaces, CSS y JS.
Veredicto final: **APROBADO**, C1–C10 cumplidos. Sin hallazgos funcionales ni regresiones.
La evidencia visual y de interacción de C4/C5/C7/C9 corresponde al coordinador;
el verificador revisó ese registro. Cierre: docs/sesiones/003-2026-09-17-lectura-simplificada-codex.md.

## Método del recuento

Mismo navegador a 1440 px, español, desplegables cerrados. Se leyó `innerText` de
`.page-content` y se restaron los textos renderizados del reproductor y footer;
se contaron tokens separados por espacios. La navegación y el modal están fuera
del contenedor. La copia previa corresponde al inicio de esta tarea, incluyendo
la corrección del enlace del turno anterior. Los símbolos y números se cuentan
igual en ambas versiones; la reducción se comunica como aproximada.

## Comprobación de enlaces

La orden documentada `npx --yes linkinator index.html --skip
"^https?://(?!localhost)" --format csv` devolvió solo una cabecera con la versión
actual, sin recorrer recursos. No se tomó como evidencia de éxito. Se ejecutó
además `npx --yes linkinator http://localhost:55137/ --skip
"^https?://(?!localhost)" --format csv`, con el mismo filtro y 25 resultados 200.
Los hashes de index.html, styles.css y JS/main.js en la vista previa coinciden
con los archivos guardados en la carpeta original.

## Contraste y navegación

Enlaces/etiqueta del proyecto: verde de tema oscuro `rgb(0,198,1)` sobre
`rgb(30,30,30)`, contraste calculado 7.21:1. En claro se usan las variables
existentes de verde AA. `#lab` abre su desplegable al navegar al fragmento.
Las anclas principales apuntan a secciones visibles y válidas.

## Límite de alcance

Los destinos externos se conservaron; el validador se limita a recursos locales
según la configuración del proyecto. El juego conserva su idioma español,
limitación ya documentada en la skill i18n-bilingue. No se alteró el PDF del CV.
