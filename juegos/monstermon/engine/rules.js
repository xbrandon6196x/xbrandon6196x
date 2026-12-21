// =============================================================================
//  MOTOR DE REGLAS — funciones PURAS (sin DOM, sin estado global)
// =============================================================================
//  Todo aquí es determinista y reproducible. El ÚNICO elemento aleatorio es el
//  "volado de moneda" en empate, y se inyecta como parámetro `rng` para poder
//  probarlo sin azar. La UI NUNCA llama a estas funciones para mutar el DOM:
//  solo el motor (gameEngine) las usa para transformar el estado.
//
//  DECISIONES DE DISEÑO DOCUMENTADAS (ver prompt PARTS, "Reglas deterministas"):
//   - Se implementa VELOCIDAD POR CORREDOR INDIVIDUAL (fidelidad al original):
//     cada corredor avanza máx(1, su_velocidad − fildeo) bases.
//   - Se OMITEN deliberadamente el "out por bloqueo de base" y el "rebase" de un
//     corredor lento por uno rápido. En su lugar: regla limpia "sin rebases",
//     el corredor se detiene UNA BASE DETRÁS del de adelante, sin out.
// =============================================================================

/** Crea un set de bases vacío. Cada base guarda el OBJETO corredor, no un booleano. */
export function basesVacias() {
  return { primera: null, segunda: null, tercera: null };
}

/** Cuenta corredores actualmente en base (0–3). */
export function contarCorredores(bases) {
  let n = 0;
  if (bases.primera) n++;
  if (bases.segunda) n++;
  if (bases.tercera) n++;
  return n;
}

/** ¿En esta fase batea el jugador humano? (true) o lanza (false). */
export function jugadorBatea(fase) {
  return fase === "bateo" || fase === "desempate_bateo";
}

/**
 * ¿Es aplicable esta táctica en la fase indicada?
 *  - Al BATEAR  ("bateo")   → solo tácticas de "swing" o "velocidad".
 *  - Al LANZAR  ("pitcheo") → solo tácticas de "pitch" o "fildeo".
 */
export function tacticaAplicable(tactica, faseTipo) {
  if (!tactica || tactica.tipo !== "tactica") return false;
  if (faseTipo === "bateo") return tactica.efecto === "swing" || tactica.efecto === "velocidad";
  if (faseTipo === "pitcheo") return tactica.efecto === "pitch" || tactica.efecto === "fildeo";
  return false;
}

/**
 * Stats EFECTIVOS de un bateador tras aplicar (opcionalmente) una táctica.
 * La táctica es PUNTUAL: solo afecta este enfrentamiento. El boost de velocidad
 * NO se guarda en el corredor (al llegar a base recupera su velocidad base).
 */
export function efectivoBateador(bateador, tactica) {
  let swing = bateador.swing;
  let velocidad = bateador.velocidad;
  if (tactica) {
    if (tactica.efecto === "swing") swing += tactica.valor;
    else if (tactica.efecto === "velocidad") velocidad += tactica.valor;
    // tácticas de pitch/fildeo NO aplican al batear → se ignoran.
  }
  return { swing, velocidad };
}

/** Stats EFECTIVOS de un pitcher tras aplicar (opcionalmente) una táctica. */
export function efectivoPitcher(pitcher, tactica) {
  let pitch = pitcher.pitch;
  let fildeo = pitcher.fildeo;
  if (tactica) {
    if (tactica.efecto === "pitch") pitch += tactica.valor;
    else if (tactica.efecto === "fildeo") fildeo += tactica.valor;
    // tácticas de swing/velocidad NO aplican al lanzar → se ignoran.
  }
  return { pitch, fildeo };
}

/**
 * Resuelve el enfrentamiento Swing vs Pitch (ya con tácticas aplicadas).
 *  - dif ≥ 3            → "jonron"
 *  - swing > pitch      → "hit"
 *  - swing < pitch      → "out"
 *  - swing == pitch     → volado de moneda 50/50 (hit u out)
 * @param {function} rng  Generador [0,1). Inyectable para pruebas deterministas.
 */
export function resolverEnfrentamiento(swingFinal, pitchFinal, rng = Math.random) {
  const dif = swingFinal - pitchFinal;
  if (dif >= 3) return { resultado: "jonron", dif, volado: false };
  if (dif > 0) return { resultado: "hit", dif, volado: false };
  if (dif < 0) return { resultado: "out", dif, volado: false };
  // Empate exacto: único punto aleatorio del juego.
  return { resultado: rng() < 0.5 ? "hit" : "out", dif, volado: true };
}

// posición numérica de cada base: home=0 (bateador), 1ª=1, 2ª=2, 3ª=3, anotar=4
const POS_A_BASE = { 1: "primera", 2: "segunda", 3: "tercera" };

/**
 * Avance de corredores en un HIT NORMAL (no jonrón). Determinista.
 *  1. Avance del bateador = máx(1, velocidad_bateador − fildeo).
 *  2. Cada corredor en base avanza máx(1, su_velocidad − fildeo).
 *  3. Se resuelve de la base más adelantada a la más retrasada (3ª→2ª→1ª→bat).
 *  4. SIN REBASES: si el avance alcanzaría/sobrepasaría a un corredor de adelante,
 *     se detiene UNA BASE DETRÁS de él (sin out).
 *  5. Quien llega o sobrepasa home anota carrera.
 *
 * El corredor se guarda en base como su CARTA original (velocidad base), de modo
 * que la táctica de velocidad no persista a turnos futuros.
 *
 * @param bases        set de bases actual (no se muta)
 * @param bateadorCard carta del bateador (se almacena si queda en base)
 * @param velBateador  velocidad EFECTIVA del bateador este turno (con táctica)
 * @param fildeo       fildeo EFECTIVO del pitcher rival este turno
 */
export function avanzarCorredores(bases, bateadorCard, velBateador, fildeo) {
  const nuevas = basesVacias();
  const detalle = [];
  let carreras = 0;
  // `frontera` = posición del corredor de adelante que SIGUE en base (bloquea).
  // Infinity = nadie en base por delante bloquea (sí se puede anotar en home).
  let frontera = Infinity;

  const orden = [
    { base: "tercera", pos: 3 },
    { base: "segunda", pos: 2 },
    { base: "primera", pos: 1 },
  ];

  for (const slot of orden) {
    const corredor = bases[slot.base];
    if (!corredor) continue;
    const avance = Math.max(1, corredor.velocidad - fildeo);
    let destino = slot.pos + avance;
    if (destino >= frontera) destino = frontera - 1; // sin rebases
    if (destino >= 4) {
      carreras++;
      detalle.push(`${corredor.nombre} anota desde ${slot.base}.`);
      // anota y deja la senda: no bloquea a los de atrás (frontera intacta).
    } else {
      nuevas[POS_A_BASE[destino]] = corredor;
      frontera = destino;
      detalle.push(`${corredor.nombre}: ${slot.base} → ${POS_A_BASE[destino]}.`);
    }
  }

  // El bateador parte de home (pos 0).
  const avanceBat = Math.max(1, velBateador - fildeo);
  let destinoBat = avanceBat;
  if (destinoBat >= frontera) destinoBat = frontera - 1; // sin rebases
  if (destinoBat >= 4) {
    carreras++;
    detalle.push(`${bateadorCard.nombre} (bateador) anota.`);
  } else {
    nuevas[POS_A_BASE[destinoBat]] = bateadorCard;
    detalle.push(`${bateadorCard.nombre} llega a ${POS_A_BASE[destinoBat]}.`);
  }

  return { carreras, nuevasBases: nuevas, avanceBateador: avanceBat, detalle };
}

/**
 * Resuelve un TURNO completo: aplica tácticas, decide el resultado y mueve a
 * los corredores. Función pura: recibe cartas y bases, devuelve el desenlace.
 *
 * @returns {{
 *   resultado: 'hit'|'out'|'jonron', dif:number, volado:boolean,
 *   carreras:number, nuevasBases:object,
 *   swingFinal:number, pitchFinal:number, velEfectiva:number, fildeoEfectivo:number,
 *   avanceBateador:number, detalle:string[]
 * }}
 */
export function resolverTurno(bateadorCard, tacticaBat, pitcherCard, tacticaPit, bases, rng = Math.random) {
  const eb = efectivoBateador(bateadorCard, tacticaBat);
  const ep = efectivoPitcher(pitcherCard, tacticaPit);
  const { resultado, dif, volado } = resolverEnfrentamiento(eb.swing, ep.pitch, rng);

  let carreras = 0;
  let nuevasBases = { ...bases };
  let avanceBateador = 0;
  let detalle = [];

  if (resultado === "jonron") {
    carreras = contarCorredores(bases) + 1; // bateador + todos los corredores
    nuevasBases = basesVacias();
    detalle.push("¡JONRÓN! Anotan el bateador y todos los corredores.");
  } else if (resultado === "hit") {
    const r = avanzarCorredores(bases, bateadorCard, eb.velocidad, ep.fildeo);
    carreras = r.carreras;
    nuevasBases = r.nuevasBases;
    avanceBateador = r.avanceBateador;
    detalle = r.detalle;
  } else {
    detalle.push("Out. El bateador se retira sin avanzar a nadie.");
  }

  return {
    resultado, dif, volado, carreras, nuevasBases,
    swingFinal: eb.swing, pitchFinal: ep.pitch,
    velEfectiva: eb.velocidad, fildeoEfectivo: ep.fildeo,
    avanceBateador, detalle,
  };
}
