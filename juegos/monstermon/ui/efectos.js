// =============================================================================
//  EFECTOS — capa cinemática (puro decorado, no toca el estado de juego)
// =============================================================================
//  Carteles dramáticos a pantalla completa ("PLAY BALL!", "NUEVA ENTRADA",
//  "GANADOR"…) y la pelota que viaja entre cartas. Es todo cosmético: si algo
//  falla, el juego sigue funcionando igual.
// =============================================================================

const reduceMov = () =>
  window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let cartelTimer = null;
let resolverCartel = null;

export function ocultarCartel() {
  clearTimeout(cartelTimer);
  cartelTimer = null;
  document.getElementById("cartel")?.classList.remove("cartel--visible");
  resolverCartel?.();
  resolverCartel = null;
}

/**
 * Muestra un cartel cinemático a pantalla completa.
 * @param texto  texto grande (se mostrará en mayúsculas por CSS)
 * @param opts   { sub, variante, duracion }
 *   - sub      : línea pequeña bajo el texto (opcional)
 *   - variante : "" | "saque" | "entrada" | "desempate" | "ganador" | "derrota"
 *   - duracion : ms que permanece visible (por defecto 1300)
 * @returns Promise que se resuelve cuando el cartel termina de ocultarse.
 */
export function mostrarCartel(texto, opts = {}) {
  const { sub = "", variante = "", duracion = 1300 } = opts;
  const cartel = document.getElementById("cartel");
  const elTexto = document.getElementById("cartel-texto");
  const elSub = document.getElementById("cartel-sub");
  if (!cartel || !elTexto) return Promise.resolve();

  ocultarCartel();
  if (reduceMov()) return Promise.resolve();

  elTexto.textContent = texto;
  elSub.textContent = sub;
  elSub.style.display = sub ? "" : "none";

  cartel.className = "cartel"; // reinicia para poder relanzar la animación
  // Forzamos reflujo para reiniciar la animación CSS aunque el texto se repita.
  void cartel.offsetWidth;
  cartel.classList.add("cartel--visible");
  if (variante) cartel.classList.add(`cartel--${variante}`);

  return new Promise((resolve) => {
    resolverCartel = resolve;
    cartelTimer = setTimeout(() => {
      cartel.classList.add("cartel--saliendo");
      cartelTimer = setTimeout(() => {
        cartel.className = "cartel";
        ocultarCartel();
      }, 280);
    }, duracion);
  });
}

/**
 * Lanza una pelota de béisbol que cruza la zona de enfrentamiento.
 * @param contenedor  nodo donde insertar la bola (la mesa central)
 * @param haciaArriba si true va de abajo→arriba (tú lanzas), si no arriba→abajo
 */
export function lanzarBola(contenedor, haciaArriba = false) {
  if (!contenedor || reduceMov()) return;
  const bola = document.createElement("div");
  bola.className = "bola" + (haciaArriba ? " bola--sube" : " bola--baja");
  bola.setAttribute("aria-hidden", "true");
  contenedor.appendChild(bola);
  setTimeout(() => bola.remove(), 570);
}
