// =============================================================================
//  RENDER — pinta el estado del juego en el DOM
// =============================================================================
//  Solo LEE el estado y lo dibuja. No muta el motor: recibe callbacks para
//  reenviar las interacciones del usuario a app.js (que llama al motor).
// =============================================================================

import { crearCarta, crearDiamante, ROTULO_RESULTADO } from "./components.js?v=estadio1";
import { jugadorBatea, tacticaAplicable } from "../engine/rules.js?v=estadio1";
import {
  tipoCartaJugador, faseTacticaJugador, ladoActivo, manoActiva, descartesActivos, nombreLado,
} from "../engine/gameEngine.js?v=estadio1";

export function rotuloRol(tipo) {
  return tipo === "pitcher" ? "PITCHER" : "BATEADOR";
}

/** Refresca el marcador (Tú / La Casa) y la fase. */
export function renderMarcador(state, dom, rondaResuelta = false) {
  dom.carrerasJugador.textContent = state.carrerasJugador;
  dom.carrerasCasa.textContent = state.carrerasCasa;
  const lado = ladoActivo(state);
  const terminada = state.fase === "fin";
  const mostrarRol = !terminada && !(state.local && rondaResuelta);
  dom.turnoLocal.hidden = !state.local || !mostrarRol;
  if (state.local && mostrarRol) {
    dom.turnoLocal.textContent = nombreLado(state, lado);
  }
  dom.fase.classList.toggle("rol-turno", mostrarRol);
  dom.fase.textContent = mostrarRol
    ? rotuloRol(tipoCartaJugador(state, lado))
    : terminada ? "Partida terminada" : "Turno resuelto";
  dom.entrada.textContent = {
    bateo: "1.ª entrada", pitcheo: "2.ª entrada",
    desempate_bateo: "Desempate", desempate_pitcheo: "Desempate", fin: "Final",
  }[state.fase];
  dom.bateadorContador.textContent = `Turno ${Math.min(state.bateadorActual, state.maxBateadores)} de ${state.maxBateadores}`;
  const ladoDestacado = state.local && mostrarRol
    ? lado
    : jugadorBatea(state.fase) ? "jugador" : "casa";
  dom.ladoJugador.classList.toggle("marcador__lado--activo", !terminada && ladoDestacado === "jugador");
  dom.ladoCasa.classList.toggle("marcador__lado--activo", !terminada && ladoDestacado === "casa");
  // Filas de puntos estilo scoreboard: bateadores jugados de la mitad y descartes.
  pintarDots(dom.roundDots, state.maxBateadores, state.bateadorActual - (rondaResuelta ? 0 : 1));
  dom.discardDots.parentElement.hidden = Boolean(state.local && rondaResuelta);
  pintarDots(dom.discardDots, 2, descartesActivos(state));
}

/** Pinta `total` puntos, los primeros `llenos` marcados como gastados/activos. */
function pintarDots(cont, total, llenos) {
  if (!cont) return;
  cont.replaceChildren();
  for (let i = 0; i < total; i++) {
    const d = document.createElement("span");
    d.className = "dot" + (i < llenos ? " dot--on" : "");
    cont.appendChild(d);
  }
}

/** Redibuja el diamante de bases. */
export function renderDiamante(state, dom) {
  dom.diamante.replaceChildren(crearDiamante(state.bases));
}

/** Pista: cuántas cartas jugará La Casa este turno (1 = sin táctica, 2 = con táctica). */
export function renderPista(cartasCasa, dom, rival = "La Casa") {
  if (!cartasCasa) { dom.pista.textContent = ""; return; }
  dom.pista.textContent = `${rival} jugará ${cartasCasa} ${cartasCasa === 1 ? "carta" : "cartas"} ${cartasCasa === 2 ? "(usará una táctica)" : "(sin táctica)"}.`;
}

/**
 * Redibuja la mano del jugador. `ctx` lleva la selección actual, el modo de
 * descarte y los callbacks de interacción.
 */
export function renderMano(state, dom, ctx) {
  const lado = ladoActivo(state);
  const tipoJugador = tipoCartaJugador(state, lado);
  const faseTac = faseTacticaJugador(state, lado);
  const cartaConFoco = dom.mano.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  const desplazamiento = dom.mano.scrollLeft;
  dom.mano.replaceChildren();
  dom.mano.hidden = ctx.faseResultado;
  dom.mano.classList.toggle("mano--descarte", ctx.modoDescarte);
  if (ctx.faseResultado) return;
  const nombreMano = state.local ? `Mano de ${nombreLado(state, lado)}` : "Tu mano";
  dom.mano.setAttribute("aria-label", `${nombreMano} · ${rotuloRol(tipoJugador)}`);

  for (const carta of manoActiva(state)) {
    const esCartaJugador = carta.tipo === tipoJugador;
    const esTacticaValida = carta.tipo === "tactica" && tacticaAplicable(carta, faseTac);

    let seleccionable, seleccionada, deshabilitada, onClick;
    if (ctx.modoDescarte) {
      // En modo descarte cualquier carta es clicable para descartarla.
      seleccionable = true;
      deshabilitada = false;
      seleccionada = false;
      onClick = () => ctx.onDescartarCarta(carta);
    } else {
      seleccionable = esCartaJugador || esTacticaValida;
      deshabilitada = !seleccionable;
      seleccionada = (esCartaJugador && ctx.seleccion.cartaId === carta.id) ||
                     (esTacticaValida && ctx.seleccion.tacticaId === carta.id);
      onClick = () => ctx.onSeleccionarCarta(carta);
    }
    const elemento = crearCarta(carta, { seleccionable, seleccionada, deshabilitada, onClick });
    dom.mano.appendChild(elemento);
    if (cartaConFoco === carta.id && seleccionable) elemento.focus({ preventScroll: true });
  }
  dom.mano.scrollLeft = desplazamiento;
}

/** Actualiza textos/estado de los botones de acción. */
export function renderControles(state, dom, ctx) {
  const haySeleccion = !!ctx.seleccion.cartaId;
  const descartes = descartesActivos(state);
  dom.btnDescartar.parentElement.hidden = ctx.faseResultado;
  dom.btnDescartar.setAttribute("aria-pressed", String(ctx.modoDescarte));
  dom.btnJugar.hidden = ctx.faseResultado || ctx.modoDescarte;
  dom.btnJugar.parentElement.hidden = ctx.modoDescarte;
  dom.btnJugar.textContent = tipoCartaJugador(state, ladoActivo(state)) === "bateador" ? "Confirmar bateo" : "Confirmar pitcheo";
  dom.btnJugar.disabled = !haySeleccion || ctx.modoDescarte || ctx.faseResultado;
  dom.btnDescartar.disabled = descartes <= 0 || ctx.faseResultado;
  dom.btnDescartar.textContent = ctx.modoDescarte
    ? "Cancelar"
    : `Descartar (${descartes})`;
  dom.btnSiguiente.hidden = !ctx.faseResultado;
  dom.btnSiguiente.disabled = !ctx.faseResultado || ctx.revelando;
  const nuevaEntrada = state.bateadorActual === 1 && !state.desempate;
  dom.btnSiguiente.textContent = state.fase === "fin" ? "Ver resultado"
    : nuevaEntrada ? "Segunda entrada" : state.desempate ? "Seguir al desempate" : "Siguiente turno";
}

/** Vuelca el historial completo de jugadas (turnos y notas). */
export function renderHistorial(state, dom) {
  dom.historial.replaceChildren();
  for (const h of state.historial) {
    if (h.tipo === "nota") {
      dom.historial.appendChild(crearLinea(`· ${h.texto}`, "historial__nota"));
      continue;
    }
    const texto = `#${h.turno} ${h.quienBatea}: ${h.bateador} (Swing ${h.swingFinal}` +
      (h.tacticaBateo !== "—" ? ` +${h.tacticaBateo}` : "") +
      `) vs ${h.pitcher} (Pitch ${h.pitchFinal}` +
      (h.tacticaPitcheo !== "—" ? ` +${h.tacticaPitcheo}` : "") +
      `) → ${ROTULO_RESULTADO[h.resultado]}` +
      (h.carreras ? `, +${h.carreras}` : "") + ` · Marcador ${h.marcador}`;
    dom.historial.appendChild(crearLinea(texto, `historial__turno historial--${h.resultado}`));
  }
  dom.historial.scrollTop = dom.historial.scrollHeight;
}

function crearLinea(texto, clase) {
  const li = document.createElement("li");
  li.className = clase;
  li.textContent = texto;
  return li;
}
