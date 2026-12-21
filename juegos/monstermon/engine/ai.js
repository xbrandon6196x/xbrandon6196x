// =============================================================================
//  INTELIGENCIA ARTIFICIAL — "La Casa"
// =============================================================================
//  Decide qué juega la Casa CADA turno, según su rol y la dificultad. No muta
//  el estado: devuelve { carta, tactica } y el motor lo resuelve. La Casa juega
//  a ciegas respecto a la carta del jugador (igual que el jugador respecto a la
//  Casa); el "número de cartas que jugará" se muestra como pista estratégica.
//
//  Rol de la Casa según la fase:
//   - El jugador BATEA  → la Casa LANZA  (juega un pitcher  + táctica pitch/fildeo).
//   - El jugador LANZA  → la Casa BATEA  (juega un bateador + táctica swing/veloc).
// =============================================================================

import { efectivoBateador, efectivoPitcher, tacticaAplicable, jugadorBatea } from "./rules.js";

/**
 * Elige la jugada de la Casa para el turno actual.
 * @returns {{carta:object, tactica:object|null} | null}  null si no tiene carta válida.
 */
export function elegirJugadaIA(state, rng = Math.random) {
  const lanzaLaCasa = jugadorBatea(state.fase); // si el jugador batea, la Casa lanza
  const tipoCarta = lanzaLaCasa ? "pitcher" : "bateador";
  const faseIA = lanzaLaCasa ? "pitcheo" : "bateo"; // aplicabilidad de tácticas para la Casa
  const mano = state.manoCasa;

  const cartas = mano.filter((c) => c.tipo === tipoCarta);
  const tacticas = mano.filter((c) => tacticaAplicable(c, faseIA));
  if (cartas.length === 0) return null; // el motor garantiza que esto no ocurra

  // Puntúa una jugada (carta + táctica opcional) según el rol de la Casa.
  const valor = (carta, tactica) => {
    if (tipoCarta === "pitcher") {
      const e = efectivoPitcher(carta, tactica);
      return e.pitch * 2 + e.fildeo; // priorizamos pitch, fildeo desempata
    }
    const e = efectivoBateador(carta, tactica);
    return e.swing * 2 + e.velocidad; // priorizamos swing, velocidad desempata
  };

  // --- FÁCIL: juega al azar; usa táctica solo ~30% de las veces, sin optimizar.
  if (state.dificultad === "facil") {
    const carta = cartas[Math.floor(rng() * cartas.length)];
    let tactica = null;
    if (tacticas.length && rng() < 0.3) {
      tactica = tacticas[Math.floor(rng() * tacticas.length)];
    }
    return { carta, tactica };
  }

  // --- NORMAL: mejor carta base; añade táctica solo si mejora el resultado.
  if (state.dificultad === "normal") {
    let mejor = cartas[0];
    for (const c of cartas) if (valor(c, null) > valor(mejor, null)) mejor = c;
    let tactica = null;
    let mejorValor = valor(mejor, null);
    for (const t of tacticas) {
      const v = valor(mejor, t);
      if (v > mejorValor) { mejorValor = v; tactica = t; }
    }
    return { carta: mejor, tactica };
  }

  // --- DIFÍCIL: evalúa TODAS las combinaciones carta+táctica y maximiza.
  let mejorCombo = { carta: cartas[0], tactica: null, v: -Infinity };
  for (const c of cartas) {
    const vBase = valor(c, null);
    if (vBase > mejorCombo.v) mejorCombo = { carta: c, tactica: null, v: vBase };
    for (const t of tacticas) {
      const vt = valor(c, t);
      if (vt > mejorCombo.v) mejorCombo = { carta: c, tactica: t, v: vt };
    }
  }
  return { carta: mejorCombo.carta, tactica: mejorCombo.tactica };
}
