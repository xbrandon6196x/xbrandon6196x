# Spec — Lectura simplificada

## Qué y por qué

Un visitante entiende el perfil con una presentación breve, resultados, proyectos
y experiencia reciente. Puede abrir el resto cuando le interese. Brandon pidió
reducir la saturación de texto siguiendo el flujo existente. La misión establece
que un reclutador evalúe el perfil en menos de dos minutos. Feature 006 del roadmap.

## Alcance

**Incluye:** resumir portada a dos acciones (proyectos/CV); consolidar propuesta de
valor, impacto, pitch, especialidades y oportunidades; dos proyectos destacados;
un rol reciente; tres grupos de habilidades; formación, reconocimiento y certificados
reunidos; detalles nativos para trayectoria anterior, laboratorio, caso Figou,
certificados adicionales y perfil personal. Reemplazar PDF incrustado por enlaces.
Mantener idiomas, temas, música y juego. Documentar spec, plan, tareas, verificación
independiente y bitácora. Añadir AGENTS.md con las reglas existentes del bootstrap.

**NO incluye:** inventar credenciales/métricas, nuevas dependencias de producción,
frameworks, formulario, cambiar el PDF, commit, push o publicación.

## Criterios de aceptación

- [x] C1. html-validate pasa sin errores con las reglas existentes.
- [x] C2. linkinator verifica recursos locales sin enlaces rotos.
- [x] C3. Textos editados completos ES/EN; ningún hijo HTML dentro de .i18n.
- [x] C4. Claro/oscuro legibles; sin desbordamiento a 320, 390, 900 y 1440 px.
- [x] C5. Al menos 50% menos palabras inicialmente visibles en el contenido principal
  en español frente a la copia previa. Medir texto renderizado con detalles cerrados,
  excluyendo navegación, modal y reproductor.
- [x] C6. Siete secciones principales como máximo (incluida franja de métricas), dos
  acciones en portada, dos proyectos principales y un rol reciente desplegado.
- [x] C7. Los cinco grupos de detalles se abren/cierran con teclado y ratón.
- [x] C8. Se mantienen destinos de CV, contacto, certificados y proyectos. Sin PDF
  incrustado. Conservar corrección previa del enlace al repositorio del portafolio.
- [x] C9. Menú móvil, persistencia de idioma/tema, reproductor y juego operativos.
- [x] C10. Verificador independiente revisa diff/criterios; cierre registrado.

## Preguntas abiertas

Ninguna bloqueante. El pedido explícito autoriza la simplificación local. Se presenta
una propuesta funcional completa para revisión visual; publicar requiere instrucción
posterior.
