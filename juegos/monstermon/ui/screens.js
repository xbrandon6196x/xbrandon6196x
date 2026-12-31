// =============================================================================
//  PANTALLAS — navegación e interfaz de Deck Builder y fin de partida
// =============================================================================

import { botonAmpliar, crearCarta, el } from "./components.js?v=estadio1";
import { nombreLado } from "../engine/gameEngine.js?v=estadio1";

/** Muestra una pantalla por su nombre y oculta las demás. */
export function mostrarPantalla(nombre) {
  for (const p of document.querySelectorAll(".pantalla")) {
    p.classList.toggle("pantalla--activa", p.id === `pantalla-${nombre}`);
  }
}

/**
 * Dibuja el Deck Builder (opcional): toda la colección con interruptores.
 * El mazo es válido si tiene al menos 1 bateador y 1 pitcher (las tácticas son
 * opcionales). Devuelve el contador para que app.js valide al pulsar "Jugar".
 *
 * @param dom        { rejilla, contador }
 * @param coleccion  array de cartas
 * @param seleccion  Set de ids seleccionados (se muta al togglear)
 * @param onCambio   callback() tras cada cambio (para revalidar)
 */
export function renderDeckBuilder(dom, coleccion, seleccion, onCambio) {
  dom.rejilla.replaceChildren();
  for (const carta of coleccion) {
    const tarjeta = crearCarta(carta, {
      mini: true, seleccionable: true, seleccionada: seleccion.has(carta.id),
      onClick: () => {
        const incluir = !seleccion.has(carta.id);
        if (incluir) seleccion.add(carta.id);
        else seleccion.delete(carta.id);
        tarjeta.classList.toggle("carta--seleccionada", incluir);
        tarjeta.setAttribute("aria-pressed", String(incluir));
        actualizarContador(dom, coleccion, seleccion);
        onCambio();
      },
    });
    const wrap = el("div", { class: "deck__item" }, [tarjeta, botonAmpliar(carta)]);
    dom.rejilla.appendChild(wrap);
  }
  actualizarContador(dom, coleccion, seleccion);
}

function actualizarContador(dom, coleccion, seleccion) {
  const sel = coleccion.filter((c) => seleccion.has(c.id));
  const bat = sel.filter((c) => c.tipo === "bateador").length;
  const pit = sel.filter((c) => c.tipo === "pitcher").length;
  const tac = sel.filter((c) => c.tipo === "tactica").length;
  dom.contador.textContent = `Mazo: ${sel.length} cartas — ${bat} bateadores, ${pit} pitchers, ${tac} tácticas`;
  dom.contador.classList.toggle("invalido", bat < 1 || pit < 1);
}

/** ¿El mazo elegido es jugable? (al menos un bateador y un pitcher). */
export function mazoValido(coleccion, seleccion) {
  const sel = coleccion.filter((c) => seleccion.has(c.id));
  return sel.some((c) => c.tipo === "bateador") && sel.some((c) => c.tipo === "pitcher");
}

/** Pinta la pantalla final con el resultado. */
export function renderFin(state, dom) {
  const gana = state.ganador === "jugador";
  dom.finTitulo.textContent = state.local
    ? `Gana ${nombreLado(state, state.ganador)}`
    : (gana ? "¡Victoria!" : "La Casa gana");
  dom.finMarcador.textContent = `${state.carrerasJugador} — ${state.carrerasCasa}`;
  dom.finSub.textContent = state.local
    ? "Jugador 1 — Jugador 2"
    : (gana ? "Tu novena se corona en el diamante decó." : "La Casa se lleva el partido… habrá revancha.");
  dom.finPanel.classList.toggle("fin--victoria", Boolean(gana || state.local));
  dom.finPanel.classList.toggle("fin--derrota", !gana && !state.local);
}
