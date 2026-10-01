# Plan — Lectura simplificada

## Enfoque

Editar y reagrupar contenido repetido con una jerarquía breve. Reutilizar fotografía,
marca verde, métricas y enlaces. Usar details/summary nativos (teclado y sin JS).
Conservar el sistema data-es/en y las variables actuales de tema.

**Alternativa descartada:** meter todas las secciones actuales en acordeones;
mantendría la redundancia y dificultaría decidir qué leer.

## Archivos afectados

| Archivo | Cambio |
|---------|--------|
| index.html | Resumen ES/EN, orden, navegación y detalles |
| styles.css | Espacios y componentes con variables existentes; breakpoint 900 px |
| JS/main.js | Retirar showPanel; revelar anclas dentro de details |
| AGENTS.md | Copia de las reglas CLAUDE.md para Codex, según bootstrap |
| spec/constitution/roadmap.md | Feature 006 |
| spec/features/006-lectura-simplificada/* | Spec, plan, tareas y evidencia |
| docs/README.md y docs/sesiones/* | Continuidad y cierre |

## Datos / estado nuevos

Sin nuevas claves persistentes; theme/lang no cambian. Estado de apertura nativo
de details, no persistente. Conservar hero, stats, projects, experience, skills,
certifications, contact, achievements, education, about y lab. Retirar value,
impact, pitch, specializations, opportunities, panel-* y btn-* de About tras buscar
sus usos. Actualizar anclas internas y versión de CSS/JS.

## Impacto y riesgos

- HTML: siete secciones principales; información secundaria accesible bajo demanda.
- CSS: ambos temas y móvil; comprobar que el inglés no desborde.
- JS: quitar paneles obsoletos y abrir destinos de anclas; juego e i18n se conservan.
- Evitar perder información útil: historial y enlaces disponibles en detalles.
- Pruebas: validadores existentes, idiomas/temas, teclado, móvil, contador de palabras,
  contacto/CV, menú, música y juego. Verificador de solo lectura en fase Verify.
- Publicación: cambios locales sin commit/push.

Contenido, estilos y JS dependen entre sí; implementación directa y verificación
independiente como exige el flujo documentado.
