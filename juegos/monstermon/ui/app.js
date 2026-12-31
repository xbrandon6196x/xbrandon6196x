// =============================================================================
//  APP — controlador de la interfaz (punto de entrada)
// =============================================================================
//  Conecta los clics del usuario con el MOTOR. Regla de oro: la UI nunca muta
//  `state` directamente; siempre pasa por funciones de gameEngine.js. Aquí solo
//  vive estado de PRESENTACIÓN (qué carta está seleccionada, modo descarte…).
// =============================================================================

import { efectivoBateador, efectivoPitcher } from "../engine/rules.js?v=estadio2";
import { coleccion, mazoRecomendado, clonar } from "../data/cards.js?v=estadio2";
import { cartasDisponibles, mazoTematico } from "../data/tienda.js?v=estadio2";
import { leerPartidaEnCurso, guardarPartidaEnCurso, borrarPartidaEnCurso, comprarProducto, leerPerfil, registrarPartida } from "../data/progreso.js?v=estadio2";
import { resumirJugada, resumirPartida } from "../data/estadisticas.js?v=estadio2";
import {
  adaptarManosGuardadas, iniciarPartida, prepararTurno, ejecutarTurno, descartarYRobar,
  partidaTerminada, tipoCartaJugador, ladoActivo, manoActiva, nombreLado,
  confirmarJugadaLocal,
} from "../engine/gameEngine.js?v=estadio2";
import {
  renderMarcador, renderDiamante, renderPista, renderMano, renderControles, renderHistorial, rotuloRol,
} from "./render.js?v=estadio2";
import { crearCarta, crearDorso, el, ROTULO_RESULTADO } from "./components.js?v=estadio2";
import { initAudio, reproducirTurno } from "./audio.js?v=estadio2";
import { mostrarPantalla, renderDeckBuilder, mazoValido, renderFin } from "./screens.js?v=estadio2";
import { animarBases, mostrarCartel, lanzarBola, ocultarCartel, tiempoContacto } from "./efectos.js?v=estadio2";
import { renderTienda, textoFichas } from "./tienda.js?v=estadio2";
import { initRecords } from "./records.js?v=estadio2";

// --- Estado de presentación (NO es el estado de juego) -----------------------
let state = null;                       // estado del motor (la "verdad")
let dificultad = "normal";
const seleccion = { cartaId: null, tacticaId: null };
let modoDescarte = false;
let faseResultado = false;              // true mientras se muestra el desenlace del turno
let reveladoTimer = null;
let revelando = false;
let faseAnterior = null;                // para detectar cambios de entrada (banner cinemático)
let cartasComprometidas = 0;
let guiaActiva = false;
let guiaCompleta = false;
let origenTienda;
const deckSeleccion = new Set(coleccion.map((c) => c.id)); // por defecto: colección completa

let perfil = { victorias: 0, fichas: 0, compras: [], disponible: false };
let compraPendiente = false;
let partidaId;
let jugadasPartida = [];
let registroPartida = null;
let partidaFinalizada = null;

// --- Referencias al DOM ------------------------------------------------------
const $ = (id) => document.getElementById(id);
let dom = {};

function cachearDom() {
  dom = {
    // marcador / juego
    carrerasJugador: $("carreras-jugador"), carrerasCasa: $("carreras-casa"),
    ladoJugador: $("lado-jugador"), ladoCasa: $("lado-casa"),
    turnoLocal: $("turno-local"),
    entrada: $("entrada"), fase: $("fase"), bateadorContador: $("bateador-contador"),
    roundDots: $("round-dots"), discardDots: $("discard-dots"),
    diamante: $("diamante"), pista: $("pista"),
    mesa: $("mesa"),
    mesaJugador: $("mesa-jugador"), mesaCasa: $("mesa-casa"),
    mesaBanner: $("mesa-banner"), mesaSub: $("mesa-sub"), movimientos: $("movimientos"),
    mano: $("mano"), historial: $("historial"),
    btnJugar: $("btn-jugar-carta"), btnDescartar: $("btn-descartar"), btnSiguiente: $("btn-siguiente"),
    // deck builder
    rejilla: $("deck-rejilla"), contador: $("deck-contador"),
    // fin
    finPanel: $("fin-panel"), finTitulo: $("fin-titulo"), finMarcador: $("fin-marcador"), finSub: $("fin-sub"),
    victorias: $("victorias"),
  };
}

function actualizarPerfil(actual) {
  perfil = actual;
  dom.victorias.textContent = `Victorias: ${perfil.victorias}`;
  $("fichas-inicio").textContent = `Fichas: ${perfil.fichas}`;
}

// =============================================================================
//  PANTALLA DE INICIO
// =============================================================================
function initInicio() {
  // Selector de dificultad (botones tipo radio).
  for (const btn of document.querySelectorAll("[data-dif]")) {
    btn.addEventListener("click", () => {
      dificultad = btn.dataset.dif;
      document.querySelectorAll("[data-dif]").forEach((b) =>
        b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
    });
  }
  $("btn-jugar-rapido").addEventListener("click", () => empezarPartida(mazoRecomendado()));
  $("btn-continuar-partida").addEventListener("click", continuarPartida);
  actualizarContinuar();
  $("btn-tutorial").addEventListener("click", () => empezarPartida(mazoRecomendado(), false, true));
  $("btn-omitir-guia").addEventListener("click", () => {
    guiaActiva = false;
    guardarAvance(faseResultado);
    pintarGuia();
    const destino = faseResultado ? dom.btnSiguiente : dom.mano.querySelector('[role="button"]');
    destino?.focus({ preventScroll: true });
  });
  $("btn-jugar-local").addEventListener("click", () => empezarPartida(mazoRecomendado(), true));
  $("btn-deck").addEventListener("click", () => abrirDeckBuilder());
  $("btn-tienda").addEventListener("click", abrirTienda);
  $("btn-fin-tienda").addEventListener("click", abrirTienda);
  $("btn-tienda-volver").addEventListener("click", () => {
    mostrarPantalla(origenTienda?.id === "btn-fin-tienda" ? "fin" : "inicio");
    origenTienda?.focus();
  });
  $("tienda-productos").addEventListener("click", mostrarPremioTienda);
  for (const boton of $("tienda-filtro").children) {
    boton.addEventListener("click", () => {
      for (const seccion of $("tienda-filtro").children) {
        seccion.setAttribute("aria-pressed", seccion === boton);
      }
      pintarTienda();
      $("tienda-productos").scrollTop = 0;
      $("tienda-productos").scrollLeft = 0;
      mostrarPremioTienda();
    });
  }
  leerPerfil().then(actualizarPerfil);
}

// =============================================================================
//  DECK BUILDER (opcional)
// =============================================================================
async function abrirDeckBuilder(producto) {
  if (producto) {
    deckSeleccion.clear();
    mazoTematico(producto).forEach(carta => deckSeleccion.add(carta.id));
  }
  aplicarFiltroDeck("");
  const comprasVisibles = perfil.compras.join(",");
  pintarDeck();
  mostrarPantalla("deck");
  const actualizado = await leerPerfil();
  const cambio = comprasVisibles !== actualizado.compras.join(",");
  actualizarPerfil(actualizado);
  if (cambio && $("pantalla-deck").classList.contains("pantalla--activa")) pintarDeck();
}
function pintarDeck() {
  renderDeckBuilder({ rejilla: dom.rejilla, contador: dom.contador }, cartasDisponibles(perfil.compras), deckSeleccion, revalidarDeck);
  aplicarFiltroDeck(document.querySelector('[data-tipo-filtro][aria-pressed="true"]').dataset.tipoFiltro);
  revalidarDeck();
}

function aplicarFiltroDeck(tipo) {
  for (const boton of document.querySelectorAll("[data-tipo-filtro]")) {
    boton.setAttribute("aria-pressed", boton.dataset.tipoFiltro === tipo);
  }
  for (const item of dom.rejilla.children) {
    item.hidden = Boolean(tipo && item.querySelector(".carta").dataset.tipo !== tipo);
  }
  dom.rejilla.scrollTop = 0;
}
function revalidarDeck() {
  $("btn-deck-jugar").disabled = !mazoValido(cartasDisponibles(perfil.compras), deckSeleccion);
}
function initDeck() {
  for (const boton of document.querySelectorAll("[data-tipo-filtro]")) {
    boton.addEventListener("click", () => aplicarFiltroDeck(boton.dataset.tipoFiltro));
  }
  $("btn-deck-completo").addEventListener("click", () => {
    cartasDisponibles(perfil.compras).forEach((c) => deckSeleccion.add(c.id));
    pintarDeck();
  });
  $("btn-deck-volver").addEventListener("click", () => mostrarPantalla("inicio"));
  $("btn-deck-jugar").addEventListener("click", () => {
    const disponibles = cartasDisponibles(perfil.compras);
    if (!mazoValido(disponibles, deckSeleccion)) return;
    const mazo = disponibles.filter((c) => deckSeleccion.has(c.id)).map(clonar);
    empezarPartida(mazo);
  });
}

// =============================================================================
//  TIENDA
// =============================================================================
function pintarTienda() {
  const seccion = $("tienda-filtro").querySelector('[aria-pressed="true"]').dataset.seccion;
  renderTienda({
    saldo: $("fichas-tienda"), productos: $("tienda-productos"), detalle: $("tienda-detalle"),
  }, perfil, comprar, abrirDeckBuilder, seccion);
}

function mostrarPremioTienda() {
  $("tienda-estado").textContent = perfil.disponible
    ? "Cada victoria contra La Casa te da una ficha."
    : "El navegador no permite guardar las compras.";
}

async function abrirTienda(evento) {
  origenTienda = evento.currentTarget;
  $("tienda-estado").textContent = "Cargando fichas…";
  mostrarPantalla("tienda");
  $("tienda-titulo").focus({ preventScroll: true });
  actualizarPerfil(await leerPerfil());
  pintarTienda();
  mostrarPremioTienda();
}

async function comprar(id) {
  if (compraPendiente) return;
  compraPendiente = true;
  try {
    const compra = await comprarProducto(id);
    actualizarPerfil(compra.perfil);
    $("tienda-estado").textContent = {
      comprado: "Compra guardada.",
      adquirido: "Ya tienes este producto.",
      saldo: "No tienes suficientes fichas.",
    }[compra.estado];
    const tiendaActiva = $("pantalla-tienda").classList.contains("pantalla--activa");
    pintarTienda();
    if (tiendaActiva) $("tienda-productos").querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  } catch {
    $("tienda-estado").textContent = "No se pudo guardar la compra. Inténtalo de nuevo.";
  } finally {
    compraPendiente = false;
  }
}

// =============================================================================
//  PARTIDA
// =============================================================================
function empezarPartida(mazoJugador, dosJugadores = false, guiada = false) {
  state = iniciarPartida({
    coleccionJugador: mazoJugador,
    coleccionCasa: mazoRecomendado(), // la Casa juega con el mazo rápido de 32
    dificultad,
    dosJugadores,
  });
  partidaId = dosJugadores ? null : (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
  jugadasPartida = [];
  registroPartida = null;
  guiaActiva = guiada;
  guiaCompleta = false;
  faseAnterior = null;
  pintarNombres();
  if (!dosJugadores) {
    mostrarPantalla("juego");
    if (!guiada) mostrarCartel("¡Play Ball!", { variante: "saque", duracion: 1200 });
  }
  nuevoTurno();
}

function pintarNombres() {
  const jugador = state.local ? nombreLado(state, "jugador") : "Tú";
  const rival = nombreLado(state, "casa");
  $("nombre-jugador").textContent = $("mesa-nombre-jugador").textContent = jugador;
  $("nombre-casa").textContent = $("mesa-nombre-casa").textContent = rival;
}

function actualizarContinuar() {
  $("btn-continuar-partida").hidden = !leerPartidaEnCurso();
}

function guardarAvance(siguienteTurno = false) {
  if (!state || state.local) return;
  guardarPartidaEnCurso({
    id: partidaId, estado: state, jugadas: jugadasPartida,
    guiaActiva, guiaCompleta, siguienteTurno,
  });
  actualizarContinuar();
}

function continuarPartida() {
  const guardada = leerPartidaEnCurso();
  if (!guardada) return actualizarContinuar();
  state = { ...guardada.estado, rng: Math.random };
  adaptarManosGuardadas(state);
  partidaId = guardada.id;
  jugadasPartida = guardada.jugadas;
  guiaActiva = guardada.guiaActiva;
  guiaCompleta = guardada.guiaCompleta;
  registroPartida = null;
  faseAnterior = state.fase;
  faseResultado = false;
  limpiarSeleccion();
  pintarNombres();
  mostrarPantalla("juego");
  if (partidaTerminada(state)) {
    registrarResultado();
    terminar();
  } else if (guardada.siguienteTurno) {
    nuevoTurno();
  } else {
    const jugada = state.jugadaIAPendiente;
    dibujarTurno(jugada ? (jugada.tactica ? 2 : 1) : 0);
  }
}

/** Prepara y dibuja un turno nuevo (o salta a la pantalla final). */
function nuevoTurno() {
  if (partidaTerminada(state)) return terminar();
  if (guiaCompleta) guiaActiva = false;
  const desdeSiguiente = document.activeElement === dom.btnSiguiente;
  const { cartasCasa } = prepararTurno(state);
  faseResultado = false;
  if (state.local) return entregarDispositivo(0);
  limpiarSeleccion();

  // Cartel cinemático al cambiar de mitad / abrir desempate.
  if (faseAnterior !== null && state.fase !== faseAnterior) {
    const c = cartelDeFase(state.fase);
    if (c) mostrarCartel(c.texto, { sub: c.sub, variante: c.variante });
  }
  faseAnterior = state.fase;

  dibujarTurno(cartasCasa);
  guardarAvance();
  if (desdeSiguiente) dom.mano.querySelector('[role="button"]')?.focus();
}

function dibujarTurno(cartasCasa) {
  limpiarMesa(cartasCasa);
  renderPista(cartasCasa, dom);
  pintarTodo();
  repartirMano();
  pintarGuia();
}

function repartirMano() {
  if (reduceMov()) return;
  for (const [i, carta] of [...dom.mano.children].entries()) {
    carta.style.animationDelay = `${i * 45}ms`;
    carta.classList.add("anim-deal");
  }
}

function pintarGuia(ronda = state) {
  $("guia-partida").hidden = !guiaActiva;
  if (!guiaActiva || !ronda) return;
  const paso = faseResultado
    ? ronda.fase === "bateo"
      ? "2 de 4 · Lee el resultado y el avance de los corredores. Pulsa Siguiente turno."
      : "4 de 4 · Un out deja a los corredores en su base. En un hit, el fildeo del pitcher reduce su avance."
    : ronda.fase === "bateo"
      ? seleccion.cartaId
        ? "1 de 4 · Si tienes una táctica de Swing o Velocidad, puedes añadirla. Confirma cuando estés listo."
        : "1 de 4 · Elige un bateador de tu mano. El Swing se compara con el Pitch de La Casa."
      : "3 de 4 · Ahora te toca pitchear. Elige un pitcher y, si quieres, añade una táctica de Pitch o Fildeo.";
  if ($("guia-paso").textContent !== paso) $("guia-paso").textContent = paso;
}

function limpiarSeleccion() {
  seleccion.cartaId = null;
  seleccion.tacticaId = null;
  modoDescarte = false;
}

function retirarCartasVisibles() {
  dom.mano.replaceChildren();
  dom.mano.scrollLeft = 0;
  dom.mesaJugador.replaceChildren();
  dom.mesaCasa.replaceChildren();
  dom.mesaSub.textContent = "";
  renderPista(0, dom);
}

function entregarDispositivo(cantidad) {
  cartasComprometidas = cantidad;
  cancelarRevelado();
  limpiarSeleccion();
  retirarCartasVisibles();
  dom.btnJugar.disabled = dom.btnDescartar.disabled = dom.btnSiguiente.disabled = true;
  const lado = ladoActivo(state);
  const nombre = nombreLado(state, lado);
  const tipo = tipoCartaJugador(state, lado);
  $("entrega-ronda").textContent = state.desempate
    ? "Desempate"
    : `${state.fase === "bateo" ? "1.ª" : "2.ª"} entrada · Turno ${state.bateadorActual} de ${state.maxBateadores}`;
  $("entrega-titulo").textContent = `Pasa el dispositivo a ${nombre}`;
  $("entrega-rol").textContent = rotuloRol(tipo);
  $("entrega-indicacion").textContent = tipo === "pitcher" ? "Elige tu lanzamiento primero." : "El pitcher ya confirmó su lanzamiento.";
  mostrarPantalla("entrega");
  $("entrega-titulo").focus();
}

function verManoLocal() {
  if (!state?.local || !$("pantalla-entrega").classList.contains("pantalla--activa")) return;
  mostrarPantalla("juego");
  limpiarMesa(cartasComprometidas);
  const rival = ladoActivo(state) === "jugador" ? "casa" : "jugador";
  renderPista(cartasComprometidas, dom, nombreLado(state, rival));
  pintarTodo();
  repartirMano();
  dom.mano.querySelector('[role="button"]')?.focus({ preventScroll: true });
}

/** Texto del cartel dramático según la nueva fase (o null si no toca anunciar). */
function cartelDeFase(fase) {
  switch (fase) {
    case "pitcheo":
      return { texto: "Segunda entrada", sub: "Tú lanzas y La Casa batea", variante: "entrada" };
    case "desempate_bateo":
      return { texto: "Desempate", sub: "Tú tienes el primer turno al bate", variante: "desempate" };
    case "desempate_pitcheo":
      return { texto: "Desempate", sub: "La Casa tiene su turno al bate", variante: "desempate" };
    default:
      return null;
  }
}

/** Repinta todo lo que depende del estado + selección. */
function pintarTodo() {
  renderMarcador(state, dom);
  renderDiamante(state, dom);
  renderMano(state, dom, ctxRender());
  renderControles(state, dom, ctxRender());
  renderHistorial(state, dom);
}

function ctxRender() {
  return {
    seleccion, modoDescarte, faseResultado, revelando,
    onSeleccionarCarta, onDescartarCarta,
  };
}

// --- Interacción con la mano -------------------------------------------------
function onSeleccionarCarta(carta) {
  if (faseResultado) return;
  if (carta.tipo === "tactica") {
    seleccion.tacticaId = seleccion.tacticaId === carta.id ? null : carta.id;
  } else if (carta.tipo === tipoCartaJugador(state, ladoActivo(state))) {
    seleccion.cartaId = seleccion.cartaId === carta.id ? null : carta.id;
  }
  mostrarSeleccion();
  renderMano(state, dom, ctxRender());
  renderControles(state, dom, ctxRender());
  pintarGuia();
}

function onDescartarCarta(carta) {
  if (!descartarYRobar(state, carta.id)) return;
  guardarAvance();
  modoDescarte = false;
  // Si la carta seleccionada fue descartada, limpia la selección.
  const mano = manoActiva(state);
  if (!mano.some((c) => c.id === seleccion.cartaId)) seleccion.cartaId = null;
  if (!mano.some((c) => c.id === seleccion.tacticaId)) seleccion.tacticaId = null;
  mostrarSeleccion();
  renderMarcador(state, dom);
  renderMano(state, dom, ctxRender());
  renderControles(state, dom, ctxRender());
}

// --- Botones de acción -------------------------------------------------------
function actualizarNavegacion() {
  const mano = dom.mano;
  const maximo = mano.scrollWidth - mano.clientWidth;
  const navegacion = $("mano-navegacion");
  navegacion.hidden = !mano.clientWidth || maximo <= 1;
  if (navegacion.hidden) return;
  const limites = mano.getBoundingClientRect();
  const cartas = [...mano.children];
  const visibles = cartas.filter(carta => {
    const rect = carta.getBoundingClientRect();
    const centro = rect.left + rect.width / 2;
    return centro >= limites.left && centro <= limites.right;
  });
  const inicio = cartas.indexOf(visibles[0]) + 1;
  $("mano-rango").textContent = `Cartas ${inicio}–${inicio + visibles.length - 1} de ${mano.children.length}`;
  $("mano-anterior").disabled = mano.scrollLeft <= 1;
  $("mano-siguiente").disabled = mano.scrollLeft >= maximo - 1;
}

function initControles() {
  dom.mano.addEventListener("scroll", actualizarNavegacion, { passive: true });
  new ResizeObserver(actualizarNavegacion).observe(dom.mano);
  new MutationObserver(actualizarNavegacion).observe(dom.mano, { childList: true });
  for (const [id, direccion] of [["mano-anterior", -1], ["mano-siguiente", 1]]) {
    $(id).addEventListener("click", () => {
      dom.mano.scrollBy({ left: direccion * dom.mano.clientWidth * .8, behavior: reduceMov() ? "instant" : "smooth" });
      actualizarNavegacion();
    });
  }
  dom.btnJugar.addEventListener("click", onJugar);
  dom.btnDescartar.addEventListener("click", () => {
    if (faseResultado) return;
    modoDescarte = !modoDescarte;
    mostrarSeleccion();
    renderMano(state, dom, ctxRender());
    renderControles(state, dom, ctxRender());
  });
  dom.btnSiguiente.addEventListener("click", nuevoTurno);
  $("btn-menu").addEventListener("click", salirPartida);
  $("btn-entrega-menu").addEventListener("click", salirPartida);
  $("btn-ver-mano").addEventListener("click", verManoLocal);

  // Atajos de teclado estilo referencia: F = jugar/siguiente, R = descartar.
  document.addEventListener("keydown", (e) => {
    if (!document.getElementById("pantalla-juego").classList.contains("pantalla--activa")) return;
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (k === "f") {
      if (!dom.btnSiguiente.hidden && !dom.btnSiguiente.disabled) { e.preventDefault(); nuevoTurno(); }
      else if (!dom.btnJugar.disabled) { e.preventDefault(); onJugar(); }
    } else if (k === "r") {
      if (!dom.btnDescartar.disabled) { e.preventDefault(); dom.btnDescartar.click(); }
    }
  });
}

function salirPartida() {
  const regreso = state?.local ? "btn-jugar-local" : guiaActiva ? "btn-tutorial" : "btn-jugar-rapido";
  cancelarRevelado();
  ocultarCartel();
  retirarCartasVisibles();
  state = null;
  mostrarPantalla("inicio");
  $(regreso).focus();
}

function onJugar() {
  if (!state || !seleccion.cartaId || modoDescarte || faseResultado) return;
  const { fase, bateadorActual, maxBateadores, descartesRestantes } = state;
  const { cartaId, tacticaId } = seleccion;
  const basesPrevias = state.bases;
  let res;
  if (state.local) {
    const confirmacion = confirmarJugadaLocal(state, cartaId, tacticaId);
    if (!confirmacion) return;
    if (!confirmacion.resultado) {
      entregarDispositivo(confirmacion.cartasPendientes);
      return;
    }
    res = confirmacion.resultado;
  } else {
    res = ejecutarTurno(state, cartaId, tacticaId);
  }
  if (!res) return;
  if (!state.local) {
    jugadasPartida.push(resumirJugada(res));
    if (guiaActiva && fase === "pitcheo") guiaCompleta = true;
    guardarAvance(true);
    if (partidaTerminada(state)) registrarResultado();
  }
  faseResultado = true;
  revelando = true;
  dom.mesaSub.textContent = "Se revela la jugada…";
  renderMano(state, dom, ctxRender());
  renderControles(state, dom, ctxRender());
  renderPista(0, dom);
  ocultarCartel();
  revelarMesa(res, basesPrevias, () => {
    const ronda = partidaTerminada(state)
      ? state
      : { ...state, fase, bateadorActual, maxBateadores, descartesRestantes };
    renderMarcador(ronda, dom, true);
    renderDiamante({ bases: res.nuevasBases }, dom);
    if (res.carreras && !reduceMov()) {
      const marcador = res.jugadorBateaAhora ? dom.carrerasJugador : dom.carrerasCasa;
      marcador.animate?.([
        { transform: "scale(1.35)", backgroundColor: "#813624" },
        { transform: "scale(1)", backgroundColor: "#080806" },
      ], { duration: 450 });
    }
    renderHistorial(state, dom);
    revelando = false;
    if (guiaActiva && fase === "pitcheo") guiaCompleta = true;
    pintarGuia({ fase });
    renderControles(state, dom, ctxRender());
    dom.btnSiguiente.focus({ preventScroll: true });
  });
}

// --- Mesa central: revelado del enfrentamiento -------------------------------
function cancelarRevelado() {
  clearTimeout(reveladoTimer);
  reveladoTimer = null;
  revelando = false;
  dom.mesa.querySelectorAll(".bola, .impacto").forEach(nodo => nodo.remove());
  dom.diamante.classList.remove("en-carrera");
  dom.diamante.querySelectorAll(":scope > .ficha-corredor").forEach(nodo => nodo.remove());
  dom.mesa.classList.remove("mesa--lanzamiento");
}

function zonaJugador(lado) {
  return lado === "jugador" ? dom.mesaJugador : dom.mesaCasa;
}

function limpiarMesa(cartasCasa) {
  cancelarRevelado();
  dom.mesaJugador.replaceChildren();
  dom.mesaCasa.replaceChildren();
  const rival = ladoActivo(state) === "jugador" ? "casa" : "jugador";
  const zonaRival = zonaJugador(rival);
  if (cartasCasa > 0) zonaRival.append(crearDorso(`Carta de ${nombreLado(state, rival)}`));
  if (cartasCasa === 2) {
    const tactica = crearDorso();
    tactica.classList.add("carta--dorso-tactica");
    tactica.setAttribute("aria-hidden", "true");
    zonaRival.append(tactica);
  }
  dom.mesaBanner.textContent = "";
  dom.mesaBanner.className = "mesa__banner";
  dom.movimientos.hidden = true;
  dom.movimientos.replaceChildren();
  mostrarSeleccion();
}

function mostrarSeleccion() {
  const lado = ladoActivo(state);
  const zona = zonaJugador(lado);
  const mano = manoActiva(state);
  const carta = mano.find(c => c.id === seleccion.cartaId);
  const tactica = mano.find(c => c.id === seleccion.tacticaId);
  if (modoDescarte) {
    dom.mesaSub.textContent = "Elige una carta de tu mano para descartarla.";
    zona.replaceChildren();
  } else if (carta) {
    const nombre = tactica ? `${carta.nombre} con ${tactica.nombre}` : carta.nombre;
    const batea = carta.tipo === "bateador";
    const valores = batea ? efectivoBateador(carta, tactica) : efectivoPitcher(carta, tactica);
    const resumen = batea
      ? `Swing ${valores.swing} · Velocidad ${valores.velocidad}`
      : `Pitch ${valores.pitch} · Fildeo ${valores.fildeo}`;
    dom.mesaSub.textContent = `${nombre} · ${resumen}`;
    zona.replaceChildren(envolverConTactica(carta, tactica, "carta--en-espera"));
  } else {
    const tipo = tipoCartaJugador(state, lado) === "bateador" ? "un bateador" : "un pitcher";
    dom.mesaSub.textContent = tactica
      ? `${tactica.nombre} (+${tactica.valor} ${tactica.efecto}) · Elige ${tipo}.`
      : `Elige ${tipo}. La táctica es opcional.`;
    zona.replaceChildren();
  }
}

function revelarMesa(res, basesPrevias, alRevelar) {
  const cartaJugador = res.jugadorBateaAhora ? res.bateadorCard : res.pitcherCard;
  const cartaCasa = res.jugadorBateaAhora ? res.pitcherCard : res.bateadorCard;
  const tacJugador = res.jugadorBateaAhora ? res.tacticaBat : res.tacticaPit;
  const tacCasa = res.jugadorBateaAhora ? res.tacticaPit : res.tacticaBat;

  const etiqueta = ROTULO_RESULTADO[res.resultado];
  dom.mesaJugador.replaceChildren(envolverConTactica(cartaJugador, tacJugador, "anim-flip"));
  dom.mesaCasa.replaceChildren(envolverConTactica(cartaCasa, tacCasa, "anim-flip"));
  const mostrarBanner = () => {
    reveladoTimer = null;
    dom.mesa.classList.remove("mesa--lanzamiento");
    dom.mesaBanner.textContent = res.resultado === "jonron" ? `¡${etiqueta}!` : etiqueta;
    dom.mesaBanner.className = `mesa__banner mesa__banner--${res.resultado} visible`;
    const volado = res.volado ? "Empate decidido por volado" : "";
    const carreras = res.carreras ? `+${res.carreras} ${res.carreras === 1 ? "carrera" : "carreras"}` : "";
    const duelo = el("span", { class: "duelo" }, [
      el("span", { text: `${res.bateadorCard.nombre} · Swing ${res.swingFinal}` }),
      el("span", { class: "duelo__vs", text: "VS" }),
      el("span", { text: `${res.pitcherCard.nombre} · Pitch ${res.pitchFinal}` }),
    ]);
    dom.mesaSub.replaceChildren(duelo);
    const detalleDuelo = [volado, carreras].filter(Boolean).join(" · ");
    if (detalleDuelo) dom.mesaSub.append(el("strong", { class: "duelo__resultado", text: detalleDuelo }));
    const detalle = res.resultado === "jonron"
      ? ["Anotan el bateador y todos los corredores en base."]
      : res.detalle;
    dom.movimientos.replaceChildren(...detalle.map(texto => el("li", { text: texto })));
    dom.movimientos.hidden = detalle.length === 0;
    reproducirTurno(res.resultado, res.volado);
    const espera = reduceMov() || !dom.mesa.animate ? 0 : animarBases(dom.diamante, basesPrevias, res);
    if (espera) {
      reveladoTimer = setTimeout(() => {
        dom.diamante.classList.remove("en-carrera");
        alRevelar();
      }, espera);
    } else alRevelar();
  };
  if (reduceMov() || !dom.mesa.animate) mostrarBanner();
  else {
    dom.mesa.classList.add("mesa--lanzamiento");
    lanzarBola(dom.mesa, res.resultado);
    reveladoTimer = setTimeout(mostrarBanner, tiempoContacto);
  }
}

/** ¿El usuario prefiere movimiento reducido? */
function reduceMov() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Agrupa una carta con la etiqueta de su táctica (si la hubo). */
function envolverConTactica(carta, tactica, clase) {
  const cartaEl = crearCarta(carta);
  cartaEl.classList.add(clase);
  const hijos = [cartaEl];
  if (tactica) {
    const imagen = tactica.sprite
      ? el("img", { src: tactica.sprite, alt: "", decoding: "async", onerror: evento => evento.currentTarget.remove() })
      : null;
    const efecto = tactica.efecto === "velocidad" ? "Vel." : tactica.efecto;
    hijos.push(el("div", { class: "mesa__tactica" }, [
      imagen,
      el("span", { text: tactica.nombre }),
      el("strong", { text: `+${tactica.valor} ${efecto}` }),
    ]));
  }
  return el("div", { class: "mesa__slot" }, hijos);
}

// --- Fin de partida ----------------------------------------------------------
async function terminar() {
  if (partidaFinalizada === state) return;
  const partida = state;
  partidaFinalizada = partida;
  dom.btnSiguiente.disabled = true;
  renderHistorial(state, dom);

  const gana = partida.ganador === "jugador";
  const [mensaje] = await Promise.all([
    registroPartida,
    mostrarCartel(partida.local ? `Gana ${nombreLado(partida, partida.ganador)}` : (gana ? "¡Ganador!" : "La Casa Gana"), {
      sub: `${partida.carrerasJugador} — ${partida.carrerasCasa}`,
      variante: gana || partida.local ? "ganador" : "derrota",
      duracion: 1700,
    }),
  ]);
  if (state !== partida || !$("pantalla-juego").classList.contains("pantalla--activa")) return;
  renderFin(partida, dom);
  $("fin-recompensa").textContent = mensaje ?? "";
  mostrarPantalla("fin");
}

function initFin() {
  $("btn-otra").addEventListener("click", () => {
    if (state?.local) empezarPartida(mazoRecomendado(), true);
    else mostrarPantalla("inicio");
  });
  $("btn-fin-menu").addEventListener("click", () => mostrarPantalla("inicio"));
}

// =============================================================================
//  ARRANQUE
// =============================================================================
function init() {
  cachearDom();
  document.querySelector(".portada-arte").replaceChildren(
    ...["pit_02", "bat_13", "bat_17"].map(id => crearCarta(coleccion.find(c => c.id === id)))
  );
  initAudio();
  initRecords();
  initInicio();
  initDeck();
  initControles();
  initFin();
  for (const id of ["btn-jugar-rapido", "btn-jugar-local", "btn-tutorial"]) {
    $(id).disabled = false;
  }
  mostrarPantalla("inicio");
}

document.addEventListener("DOMContentLoaded", init);

function registrarResultado() {
  const id = partidaId;
  registroPartida = registrarPartida(resumirPartida(state, id, jugadasPartida)).then(resultado => {
    actualizarPerfil(resultado.perfil);
    borrarPartidaEnCurso(id);
    actualizarContinuar();
    return resultado.ficha ? "+1 ficha por la victoria" : "";
  }).catch(() => "No se pudo guardar el resultado de esta partida.");
}
