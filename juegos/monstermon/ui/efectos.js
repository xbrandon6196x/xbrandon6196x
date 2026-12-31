import { crearFicha } from "./components.js?v=estadio2";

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

// Los centros se miden sobre el tablero ya escalado, incluso dentro del portafolio.
function centro(elemento, marco) {
  const rect = elemento.getBoundingClientRect();
  return {
    left: `${100 * (rect.left + rect.width / 2 - marco.left) / marco.width}%`,
    top: `${100 * (rect.top + rect.height / 2 - marco.top) / marco.height}%`,
  };
}

export const tiempoContacto = 610;

export function lanzarBola(mesa, resultado) {
  const marco = mesa.getBoundingClientRect();
  const bateador = mesa.querySelector(".carta--bateador");
  const pitcher = mesa.querySelector(".carta--pitcher");
  const inicio = centro(pitcher, marco);
  const contacto = centro(bateador, marco);
  const bola = document.createElement("div");
  bola.className = "bola";
  bola.setAttribute("aria-hidden", "true");
  mesa.append(bola);
  const out = resultado === "out";
  const largo = resultado === "jonron";
  const derecha = bateador.getBoundingClientRect().left > pitcher.getBoundingClientRect().left;
  const salida = out ? contacto : {
    left: derecha ? "12%" : "88%",
    top: largo ? "3%" : "38%",
  };
  const duracion = largo ? 520 : 300;
  const fraccion = 380 / (380 + duracion);
  const giro = (grados, escala) => `translate(-50%, -50%) rotate(${grados}deg) scale(${escala})`;
  bola.animate([
    { ...inicio, transform: giro(0, .5), offset: 0 },
    { left: "50%", top: "41%", transform: giro(240, .85), offset: fraccion * .54 },
    { ...contacto, transform: giro(450, 1), offset: fraccion },
    { ...salida, transform: giro(900, largo ? 1.6 : .3), opacity: 0 },
  ], { delay: tiempoContacto - 380, duration: 380 + duracion, fill: "both" }).onfinish = () => bola.remove();
  bateador.animate([
    { transform: "rotate(0)" },
    { transform: "rotate(-12deg) translateY(-6%)" },
    { transform: "rotate(5deg)" },
    { transform: "rotate(0)" },
  ], { delay: tiempoContacto - 100, duration: 290 });
  if (!out) {
    const impacto = document.createElement("span");
    impacto.className = "impacto";
    Object.assign(impacto.style, contacto);
    mesa.append(impacto);
    impacto.animate([
      { transform: "translate(-50%, -50%) scale(.1)", opacity: 0 },
      { opacity: 1, offset: .22 },
      { transform: "translate(-50%, -50%) scale(1.3)", opacity: 0 },
    ], { delay: tiempoContacto, duration: 320, fill: "both" }).onfinish = () => impacto.remove();
  }
}

// El motor conserva el orden de los corredores. Las bases finales ocupadas
// corresponden a los primeros de la lista desde home, los restantes anotaron.
export function animarBases(diamante, anteriores, res) {
  if (res.resultado === "out") return 0;
  const bases = ["home", "primera", "segunda", "tercera"];
  const marco = diamante.getBoundingClientRect();
  const puntos = bases.map(base => centro(diamante.querySelector(".base--" + base), marco));
  puntos.push(puntos[0]);
  const destinos = bases.filter(base => res.nuevasBases[base]);
  let duracion = 0;
  for (const [origen, base] of bases.entries()) {
    const carta = origen === 0 ? res.bateadorCard : anteriores[base];
    if (!carta) continue;
    const destino = destinos.length ? bases.indexOf(destinos.shift()) : 4;
    const ficha = crearFicha(carta);
    diamante.append(ficha);
    const tramo = puntos.slice(origen, destino + 1);
    const tiempo = (destino - origen) * 155;
    ficha.animate(tramo, { duration: tiempo, fill: "forwards" });
    duracion = Math.max(duracion, tiempo);
  }
  diamante.classList.add("en-carrera");
  return duracion;
}
