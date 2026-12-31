# Roadmap

Ordenado por riesgo/valor: primero lo de menor riesgo. Cada feature se
trabaja con `/nueva-feature` y vive en `spec/features/NNN-*`.

| # | Feature | Descripción | Riesgo | Estado |
|---|---------|-------------|--------|--------|
| 001 | Saneamiento HTML | Dejar `html-validate` en verde: los errores heredados (21 tras el rework remoto de 2026-07: estilos inline → CSS, `&` sin escapar, `src=""` en sprites del juego, `<p>` dentro de `<label>`, `aria-label`/`aria-hidden` mal usados). Habilita el bucle autónomo: a partir de aquí, checks en verde = requisito de commit. | Bajo | Hecha |
| 002 | SEO + accesibilidad | Meta description, Open Graph/Twitter cards, favicon declarado, `alt` descriptivos en todas las imágenes, aria-labels en controles (hamburger, player), contraste verificado. El rework remoto de 2026-07 cubrió la base; la feature cerró contraste AA, banner OG y aria-labels bilingües. | Bajo | Hecha |
| 003 | Rendimiento | Optimizar imágenes pesadas (fotos_collage.png, PNGs de iconos → tamaños correctos/WebP), `loading="lazy"` bajo el fold, `font-display`. Sin bundlers: se optimizan los assets mismos. Resultado: 6.5 MB → 426 KB de imágenes referenciadas. | Medio | Hecha |
| 004 | Más proyectos/secciones | Nuevos proyectos en la galería (usar `/nuevo-proyecto`) y/o sección de experiencia laboral. Contenido lo aporta Brandon. | Medio | Pendiente |
| 005 | Formulario de contacto | Formulario funcional con servicio externo compatible con sitio estático (p. ej. Formspree). Riesgo: dependencia externa, spam, exposición del endpoint en repo público. | Alto | Pendiente |

## Mejora priorizada por Brandon

| # | Feature | Descripción | Riesgo | Estado |
|---|---------|-------------|--------|--------|
| 006 | Lectura simplificada | Reducir repeticiones y texto inicial; reunir formación y mostrar detalles bajo demanda. Ver spec/features/006-lectura-simplificada. Implementada y verificada localmente; pendiente revisión visual de Brandon/publicación. | Medio | Hecha |

## Estados

`Pendiente` → `En spec` → `En implementación` → `En verificación` → `Hecha`

## Notas

- 001 va primero a propósito: mientras los checks heredados fallen, el
  veredicto «verde» no distingue errores nuevos de viejos.
- Nuevas ideas entran aquí ANTES de implementarse (una fila + posición
  según riesgo/valor), no directo al código.

## Perfil actual

| # | Feature | Descripción | Riesgo | Estado |
|---|---------|-------------|--------|--------|
| 007 | Portada y trayectoria de NEXO BK | Presentar el rol actual, tres proyectos y la experiencia previa en Figou. Ver spec/features/007-portada-nexo-bk. | Medio | Hecha |
| 008 | Portafolio ejecutivo | Estructura bilingüe priorizada para clientes, aliados y prensa. Ver spec/features/008-portafolio-ejecutivo. | Medio | Hecha |
| 009 | Portada móvil y caso Figou | Compactar portada, reconocer trayectoria desde 2017 y priorizar caso Figou. Ver spec/features/009-portada-movil-figou. | Bajo | Hecha |
| 010 | Formación e historia personal | Mostrar las credenciales documentadas y narrar la trayectoria profesional. Ver spec/features/010-formacion-e-historia. | Bajo | Hecha |
| 011 | Formación universitaria y Poliana | Destacar la carrera e integrar la versión web de Poliana en la ficha existente. Ver spec/features/011-formacion-poliana. | Bajo | En verificación |
| 012 | Poliana móvil y métricas de Figou | Acercar las jugadas al tablero y contextualizar las métricas con la evidencia disponible. Ver spec/features/012-poliana-movil-figou. | Bajo | En verificación |
| 013 | Demo web de Monstermon | Publicar el juego de cartas en el portafolio con una partida individual reanudable. Ver spec/features/013-monstermon-demo. | Bajo | En verificación |
| 014 | Navegación superior y juegos | Ver spec/features/014-navegacion. | Medio | En verificación |
