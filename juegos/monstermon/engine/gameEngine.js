// =============================================================================
//  MOTOR DE PARTIDA — orquestación (estado + flujo)
// =============================================================================
//  Es el ÚNICO lugar que muta el estado de juego. La UI llama a estas funciones;
//  nunca toca `gameState` directamente. Las reglas de cálculo viven en rules.js
//  (puras); aquí está el "pegamento": mazos, manos, fases, turnos y desempate.
//
//  ESTRUCTURA DE UNA PARTIDA:
//   1. Fase "bateo":   el jugador batea 5 turnos  (Casa lanza). Anota el jugador.
//   2. Fase "pitcheo": la Casa batea 5 turnos      (jugador lanza). Anota la Casa.
//   3. Gana quien tenga más carreras. Si empatan → DESEMPATE por muerte súbita
//      (1 turno cada uno) hasta que alguien quede arriba.
//
//  DECISIÓN DOCUMENTADA: el prompt permite "mitad extra" o "muerte súbita de 1
//  turno cada uno". Elegimos MUERTE SÚBITA (1 vs 1) por ser más limpia y corta.
// =============================================================================

import { basesVacias, resolverTurno, tacticaAplicable } from "./rules.js";
import { elegirJugadaIA } from "./ai.js";

const TAM_MANO = 5;
const BATEADORES_POR_MITAD = 5;
const DESCARTES_POR_FASE = 2;

// --- Utilidades de mazo ------------------------------------------------------

/** Baraja una copia del array con Fisher-Yates usando `rng` (determinista en tests). */
export function barajar(cartas, rng = Math.random) {
  const a = cartas.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Si el mazo está vacío, recicla el descarte barajado como nuevo mazo. */
function reciclarSiHaceFalta(state, lado, rng) {
  const mazo = lado === "jugador" ? "mazoJugador" : "mazoCasa";
  const descarte = lado === "jugador" ? "descarteJugador" : "descarteCasa";
  if (state[mazo].length === 0 && state[descarte].length > 0) {
    state[mazo] = barajar(state[descarte], rng);
    state[descarte] = [];
    registrar(state, `Se recicla el descarte de ${state.local ? nombreLado(state, lado) : lado} como nuevo mazo.`);
  }
}

/** Roba una carta del mazo a la mano (reciclando descarte si es necesario). */
function robarCarta(state, lado, rng) {
  reciclarSiHaceFalta(state, lado, rng);
  const mazo = lado === "jugador" ? "mazoJugador" : "mazoCasa";
  const mano = lado === "jugador" ? "manoJugador" : "manoCasa";
  if (state[mazo].length === 0) return false; // ni mazo ni descarte: nada que robar
  state[mano].push(state[mazo].shift());
  return true;
}

/** Rellena la mano hasta TAM_MANO (5). */
function rellenarMano(state, lado, rng) {
  const mano = lado === "jugador" ? "manoJugador" : "manoCasa";
  while (state[mano].length < TAM_MANO) {
    if (!robarCarta(state, lado, rng)) break; // sin cartas disponibles
  }
}

/**
 * Garantiza que la mano contenga al menos una carta del tipo necesario para el
 * turno (evita bloqueos: una mano de puras tácticas no podría jugar). Si falta,
 * descarta una táctica y roba, hasta encontrarla o agotar las cartas.
 * Esto preserva la jugabilidad respetando que el contenido sigue siendo aleatorio.
 */
function asegurarTipoEnMano(state, lado, tipoCarta, rng) {
  const mano = lado === "jugador" ? "manoJugador" : "manoCasa";
  const descarte = lado === "jugador" ? "descarteJugador" : "descarteCasa";
  let intentos = 0;
  while (!state[mano].some((c) => c.tipo === tipoCarta) && intentos < 50) {
    // Preferimos descartar una táctica; si no hay, cualquier carta del tipo
    // equivocado, para garantizar que aparezca la carta de jugador necesaria.
    let idx = state[mano].findIndex((c) => c.tipo === "tactica");
    if (idx === -1) idx = state[mano].findIndex((c) => c.tipo !== tipoCarta);
    if (idx === -1) break; // nada que cambiar
    state[descarte].push(state[mano].splice(idx, 1)[0]);
    if (!robarCarta(state, lado, rng)) break;
    intentos++;
  }
}

// --- Inicio de partida -------------------------------------------------------

/**
 * Crea el estado inicial de una partida.
 * @param coleccionJugador array de cartas (clones) del mazo del jugador
 * @param coleccionCasa    array de cartas (clones) del mazo de la Casa
 * @param dificultad       "facil" | "normal" | "dificil"
 * @param dosJugadores     activa dos manos humanas en el mismo dispositivo
 * @param rng              generador aleatorio (inyectable para pruebas)
 */
export function iniciarPartida({ coleccionJugador, coleccionCasa, dificultad = "normal", dosJugadores = false, rng = Math.random }) {
  const state = {
    fase: "bateo",                 // "bateo" | "pitcheo" | "desempate_bateo" | "desempate_pitcheo" | "fin"
    bateadorActual: 1,
    maxBateadores: BATEADORES_POR_MITAD,
    carrerasJugador: 0,
    carrerasCasa: 0,
    bases: basesVacias(),
    manoJugador: [], mazoJugador: barajar(coleccionJugador, rng), descarteJugador: [],
    manoCasa: [],   mazoCasa: barajar(coleccionCasa, rng),       descarteCasa: [],
    dificultad,
    descartesRestantes: DESCARTES_POR_FASE,
    desempate: false,
    ganador: null,
    historial: [],
    jugadaIAPendiente: null,       // jugada precomputada de la Casa para el turno actual
    local: dosJugadores ? { lado: null, pendiente: null, descartes: DESCARTES_POR_FASE } : null,
    rng,
  };
  rellenarMano(state, "jugador", rng);
  rellenarMano(state, "casa", rng);
  registrar(state, dosJugadores ? "Comienza la partida. Jugador 1 batea primero." : "Comienza la partida. El jugador batea primero.");
  return state;
}

// --- Helpers de fase ---------------------------------------------------------

function esFaseBateoJugador(fase) {
  return fase === "bateo" || fase === "desempate_bateo";
}

/** Tipo de táctica aplicable para el jugador en la fase actual ("bateo"|"pitcheo"). */
export function faseTacticaJugador(state, lado = "jugador") {
  const ladoBateador = esFaseBateoJugador(state.fase) ? "jugador" : "casa";
  return lado === ladoBateador ? "bateo" : "pitcheo";
}

/** Tipo de carta de jugador que el humano debe jugar este turno. */
export function tipoCartaJugador(state, lado = "jugador") {
  return faseTacticaJugador(state, lado) === "bateo" ? "bateador" : "pitcher";
}

export function nombreLado(state, lado) {
  if (state.local) return lado === "jugador" ? "Jugador 1" : "Jugador 2";
  return lado === "jugador" ? "Jugador" : "La Casa";
}

export function ladoActivo(state) {
  return state.local?.lado ?? "jugador";
}

function manoDelLado(state, lado) {
  return lado === "jugador" ? state.manoJugador : state.manoCasa;
}

export function manoActiva(state) {
  return manoDelLado(state, ladoActivo(state));
}

export function descartesActivos(state) {
  return ladoActivo(state) === "jugador" ? state.descartesRestantes : state.local.descartes;
}

// --- Preparación de turno (calcula la jugada de la Casa para la pista) --------

/**
 * Prepara el turno: garantiza cartas jugables en ambas manos y precomputa la
 * jugada de la Casa. Devuelve cuántas cartas jugará la Casa (1 = sin táctica,
 * 2 = con táctica) para mostrarlo ANTES de que el jugador confirme.
 */
export function prepararTurno(state) {
  if (state.fase === "fin" || state.local?.pendiente) return { cartasCasa: 0 };
  const rng = state.rng;
  // Garantiza que el humano tenga su carta de jugador y la Casa la suya.
  asegurarTipoEnMano(state, "jugador", tipoCartaJugador(state), rng);
  asegurarTipoEnMano(state, "casa", tipoCartaJugador(state, "casa"), rng);

  if (state.local) {
    // En el modo local el lanzador compromete su jugada antes que el bateador.
    state.local.lado = esFaseBateoJugador(state.fase) ? "casa" : "jugador";
    return { cartasCasa: 0 };
  }

  state.jugadaIAPendiente = elegirJugadaIA(state, rng);
  const cartasCasa = state.jugadaIAPendiente
    ? (state.jugadaIAPendiente.tactica ? 2 : 1)
    : 0;
  return { cartasCasa };
}

// --- Descarte voluntario -----------------------------------------------------

/**
 * Descarta una carta de la mano del jugador y roba otra. Permitido hasta 2 veces
 * por fase (bateo y pitcheo cuentan por separado).
 * @returns {boolean} true si se realizó el descarte.
 */
export function descartarYRobar(state, cartaId) {
  if (state.fase === "fin" || (state.local && !state.local.lado) || descartesActivos(state) <= 0) return false;
  const lado = ladoActivo(state);
  if (!manoDelLado(state, lado).some(c => c.id === cartaId)) return false;
  moverADescarte(state, lado, cartaId);
  robarCarta(state, lado, state.rng);
  if (lado === "jugador") state.descartesRestantes--;
  else state.local.descartes--;
  asegurarTipoEnMano(state, lado, tipoCartaJugador(state, lado), state.rng);
  return true;
}

// --- Ejecución de un turno ---------------------------------------------------

/**
 * Ejecuta el turno con la carta (y táctica opcional) elegidas por el jugador,
 * contra la jugada precomputada de la Casa. Devuelve un resumen para la UI.
 * @param cartaId   id de la carta de jugador (bateador o pitcher según fase)
 * @param tacticaId id de la táctica opcional (o null)
 */
export function ejecutarTurno(state, cartaId, tacticaId) {
  if (state.fase === "fin" || state.local) return null;
  if (!state.jugadaIAPendiente) prepararTurno(state);
  const jugada = validarJugada(state, "jugador", cartaId, tacticaId);
  if (!jugada || !state.jugadaIAPendiente) return null;
  return resolverJugadas(state, jugada, state.jugadaIAPendiente);
}

function validarJugada(state, lado, cartaId, tacticaId) {
  const mano = manoDelLado(state, lado);
  const carta = mano.find(c => c.id === cartaId);
  if (!carta || carta.tipo !== tipoCartaJugador(state, lado)) return null;
  const tactica = mano.find(c => c.id === tacticaId);
  return { carta, tactica: tacticaAplicable(tactica, faseTacticaJugador(state, lado)) ? tactica : null };
}

/** Guarda la elección del lanzador o resuelve una vez que ambos confirmaron. */
export function confirmarJugadaLocal(state, cartaId, tacticaId) {
  if (!state.local?.lado || state.fase === "fin") return null;
  const lado = ladoActivo(state);
  const jugada = validarJugada(state, lado, cartaId, tacticaId);
  if (!jugada) return null;
  const pendiente = state.local.pendiente;
  if (!pendiente) {
    state.local.pendiente = jugada;
    state.local.lado = lado === "jugador" ? "casa" : "jugador";
    return { cartasPendientes: jugada.tactica ? 2 : 1, resultado: null };
  }
  const resultado = lado === "jugador"
    ? resolverJugadas(state, jugada, pendiente)
    : resolverJugadas(state, pendiente, jugada);
  state.local.pendiente = null;
  state.local.lado = null;
  return { cartasPendientes: 0, resultado };
}

function resolverJugadas(state, jugadaJugador, jugadaCasa) {
  const rng = state.rng;
  const jugadorBateaAhora = esFaseBateoJugador(state.fase);
  const { carta: cartaJugador, tactica: tacticaJugador } = jugadaJugador;
  const { carta: cartaCasa, tactica: tacticaCasa } = jugadaCasa;

  // --- Asigna roles bateador/pitcher según quién batea ---
  let bateadorCard, tacticaBat, pitcherCard, tacticaPit;
  if (jugadorBateaAhora) {
    bateadorCard = cartaJugador; tacticaBat = tacticaJugador;
    pitcherCard = cartaCasa;     tacticaPit = tacticaCasa;
  } else {
    bateadorCard = cartaCasa;    tacticaBat = tacticaCasa;
    pitcherCard = cartaJugador;  tacticaPit = tacticaJugador;
  }

  const res = resolverTurno(bateadorCard, tacticaBat, pitcherCard, tacticaPit, state.bases, rng);

  // --- Aplica carreras al lado que está bateando ---
  if (jugadorBateaAhora) state.carrerasJugador += res.carreras;
  else state.carrerasCasa += res.carreras;
  state.bases = res.nuevasBases;

  // --- Mueve las cartas jugadas al descarte de cada lado y rellena manos ---
  moverADescarte(state, "jugador", cartaJugador.id);
  if (tacticaJugador) moverADescarte(state, "jugador", tacticaJugador.id);
  moverADescarte(state, "casa", cartaCasa.id);
  if (tacticaCasa) moverADescarte(state, "casa", tacticaCasa.id);
  rellenarMano(state, "jugador", rng);
  rellenarMano(state, "casa", rng);

  // --- Registra el turno en el historial ---
  const entrada = construirEntradaHistorial(state, {
    jugadorBateaAhora, bateadorCard, tacticaBat, pitcherCard, tacticaPit, res,
  });
  state.historial.push(entrada);

  // --- Avanza el contador de bateadores / cambia de fase ---
  state.bateadorActual++;
  let cambioDeFase = false;
  if (state.bateadorActual > state.maxBateadores) {
    avanzarFase(state);
    cambioDeFase = true;
  }
  state.jugadaIAPendiente = null;

  return { ...res, jugadorBateaAhora, bateadorCard, pitcherCard, tacticaBat, tacticaPit, cambioDeFase, entrada };
}

function moverADescarte(state, lado, cartaId) {
  const mano = lado === "jugador" ? "manoJugador" : "manoCasa";
  const descarte = lado === "jugador" ? "descarteJugador" : "descarteCasa";
  const idx = state[mano].findIndex((c) => c.id === cartaId);
  if (idx !== -1) state[descarte].push(state[mano].splice(idx, 1)[0]);
}

// --- Transiciones de fase ----------------------------------------------------

function avanzarFase(state) {
  if (state.fase === "bateo") {
    // El jugador terminó de batear → ahora lanza (la Casa batea).
    state.fase = "pitcheo";
    nuevaMitad(state, BATEADORES_POR_MITAD);
    registrar(state, state.local ? "Cambio de entrada. Jugador 2 batea." : "Fin del bateo del jugador. Ahora el jugador se va al montículo.");
  } else if (state.fase === "pitcheo") {
    decidirFinOEmpate(state);
  } else if (state.fase === "desempate_bateo") {
    state.fase = "desempate_pitcheo";
    nuevaMitad(state, 1);
    registrar(state, state.local ? "Desempate: Jugador 2 responde al bate." : "Desempate: la Casa responde al bate.");
  } else if (state.fase === "desempate_pitcheo") {
    decidirFinOEmpate(state);
  }
}

/** Configura el comienzo de una nueva mitad (bases limpias, contadores a cero). */
function nuevaMitad(state, maxBateadores) {
  state.bateadorActual = 1;
  state.maxBateadores = maxBateadores;
  state.bases = basesVacias();
  state.descartesRestantes = DESCARTES_POR_FASE;
  if (state.local) state.local.descartes = DESCARTES_POR_FASE;
}

/** Si hay diferencia de carreras, termina; si hay empate, abre/repite desempate. */
function decidirFinOEmpate(state) {
  if (state.carrerasJugador !== state.carrerasCasa) {
    state.fase = "fin";
    state.ganador = state.carrerasJugador > state.carrerasCasa ? "jugador" : "casa";
    const ganador = state.ganador === "jugador" && !state.local ? "el Jugador" : nombreLado(state, state.ganador);
    registrar(state, `Fin de la partida. Gana ${ganador}.`);
  } else {
    state.fase = "desempate_bateo";
    state.desempate = true;
    nuevaMitad(state, 1);
    registrar(state, state.local ? "¡Empate! Muerte súbita: batea Jugador 1." : "¡Empate! Muerte súbita: batea el jugador.");
  }
}

// --- Fin de partida ----------------------------------------------------------

export function partidaTerminada(state) {
  return state.fase === "fin";
}

// --- Historial ---------------------------------------------------------------

function registrar(state, texto) {
  state.historial.push({ tipo: "nota", texto });
}

function construirEntradaHistorial(state, ctx) {
  const { jugadorBateaAhora, bateadorCard, tacticaBat, pitcherCard, tacticaPit, res } = ctx;
  const num = state.historial.filter((h) => h.tipo === "turno").length + 1;
  return {
    tipo: "turno",
    turno: num,
    quienBatea: nombreLado(state, jugadorBateaAhora ? "jugador" : "casa"),
    bateador: bateadorCard.nombre,
    tacticaBateo: tacticaBat ? tacticaBat.nombre : "—",
    pitcher: pitcherCard.nombre,
    tacticaPitcheo: tacticaPit ? tacticaPit.nombre : "—",
    swingFinal: res.swingFinal,
    pitchFinal: res.pitchFinal,
    resultado: res.resultado,
    carreras: res.carreras,
    marcador: `${state.carrerasJugador}-${state.carrerasCasa}`,
  };
}
