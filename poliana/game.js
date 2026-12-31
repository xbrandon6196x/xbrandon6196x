/* ============================================================================
   POLEANA — Juego de mesa mexicano
   --------------------------------------------------------------------------
   Arquitectura:
     1) MODELO (estado puro): toda la lógica de reglas. No toca el DOM.
     2) VISTA (capa de render): dibuja el estado en SVG y captura eventos.
     3) CONTROLADOR: pega ambos, maneja turnos humanos y la IA.

   ========================================================================== */

'use strict';

/* ============================================================================
   1) MODELO — estado puro
   ========================================================================== */

const COLORS = ['rojo', 'verde', 'azul', 'amarillo'];
const NOMBRE_COLOR = { rojo: 'Rojo', verde: 'Verde', azul: 'Azul', amarillo: 'Amarillo' };
const HEX = { rojo: '#e63946', verde: '#2a9d3f', azul: '#1d6fb8', amarillo: '#f2a900' };

// Tablero CUADRADO de Poleana: pista de 48 casillas (12 por lado) y pasillo
// final de 5 casillas por color (recorrido total 48 + 5 = 53 pasos).
// Cada lado pertenece a un color y su salida está al inicio de ese lado.
const SALIDA   = { rojo: 0, verde: 12, azul: 24, amarillo: 36 };
const SEGURAS  = [0, 6, 12, 18, 24, 30, 36, 42];   // salidas + estrella por lado
const POLICIAS = [9, 21, 33, 45];                  // retroceden 5
const PISTA = 48;        // casillas de la pista común (0..47), 12 por lado
const PASILLO = 5;       // casillas del pasillo final por color
const PASILLO_INI = 48;  // primera casilla del pasillo final (relativa)
const META_REL = PISTA + PASILLO;  // 53: posición relativa de la META

/** Crea un estado de juego nuevo. opts = { mode, players:[{color,isAI}] } */
function createGame(opts) {
  const rules = Object.hasOwn(REGLAS_MX, opts.rules) ? opts.rules : null;
  const lista = opts.players.map(p => ({
    color: p.color,
    isAI: !!p.isAI,
    aiDifficulty: p.aiDifficulty || 'medio',   // facil | medio | dificil
    aiProfile: p.aiProfile || 'balanceado',    // balanceado | agresivo | defensivo | rush
    tokens: Array.from({ length: rules ? REGLAS_MX[rules].fichas : 4 }, (_, i) => ({
      id: p.color + '-' + i,
      color: p.color,
      // estado: 'home' (en casa), 'track' (pista), 'corridor' (pasillo), 'meta'
      state: 'home',
      relPos: -1 // posición relativa a su salida: 0..47 pista, 48..52 pasillo, 53 meta
    }))
  }));

  return {
    mode: opts.mode,           // 'hotseat' | 'ai'
    rules,
    players: rules ? lista.sort((a, b) => LADOS_MX.indexOf(a.color) - LADOS_MX.indexOf(b.color)) : lista,
    bonus: 0,
    usedPolice: false,
    playedRoll: false,
    releasedThisTurn: [],
    currentIdx: 0,
    dice: [0, 0],
    pendingDice: [],           // valores de dados aún por usar este lanzamiento
    rollDouble6: false,        // el lanzamiento actual fue doble 6 (saca por dado)
    doublesCount: 0,           // dobles consecutivos en la cadena de turno
    rolledDoubleThisRoll: false,
    capturedThisRoll: false,
    singleMovedTokens: [],     // fichas que ya gastaron UN dado suelto este lanzamiento
    lastMovedTokenId: null,    // para la penalización de tres dobles
    phase: 'roll',             // 'roll' | 'move' | 'gameover'
    winner: null,
    log: []
  };
}

const current = g => g.players[g.currentIdx];
const allMeta = p => p.tokens.every(t => t.state === 'meta');

function byId(g, id) {
  for (const p of g.players) for (const t of p.tokens) if (t.id === id) return t;
  return null;
}

function logMsg(g, msg) {
  g.log.unshift(msg);
  if (g.log.length > 60) g.log.pop();
}

/* ---- Consultas de ocupación de casillas (solo pista común) ---- */

const trackCellOf = (t, g) => t.state === 'track' ?
  (g?.rules ? perimetroMX(t.color, t.relPos) : (SALIDA[t.color] + t.relPos) % PISTA) : -1;

/** Fichas rivales (otro color) que están en una casilla de pista dada. */
function rivalesEnCasilla(g, cell, color) {
  const out = [];
  for (const p of g.players) {
    if (p.color === color) continue;
    for (const t of p.tokens) if (t.state === 'track' && trackCellOf(t) === cell) out.push(t);
  }
  return out;
}

/** ¿Hay un TOPE rival en la casilla? (2+ fichas de un mismo color distinto al mío) */
function topeRivalEn(g, cell, color) {
  for (const p of g.players) {
    if (p.color === color) continue;
    let n = 0;
    for (const t of p.tokens) if (t.state === 'track' && trackCellOf(t) === cell) n++;
    if (n >= 2) return true;
  }
  return false;
}

/**
 * Calcula el destino de mover `tok` exactamente `steps` casillas.
 * Devuelve { valid, state, relTarget, captures, police } o { valid:false }.
 */
function computeDestination(g, tok, steps) {
  const color = tok.color;
  const salida = SALIDA[color];
  const start = tok.relPos;
  const target = start + steps;

  // Conteo EXACTO: no se puede pasar de la META.
  if (target > META_REL) return { valid: false };

  // Bloqueo por topes rivales en el tramo recorrido sobre la pista común.
  // (El pasillo final es exclusivo: no hay topes ni capturas ahí.)
  for (let r = start + 1; r <= Math.min(target, PISTA - 1); r++) {
    const cell = (salida + r) % PISTA;
    if (topeRivalEn(g, cell, color)) return { valid: false }; // no se puede rebasar/caer
  }

  let state, captures = [], police = false;

  if (target <= PISTA - 1) {
    state = 'track';
    const cell = (salida + target) % PISTA;
    const rivals = rivalesEnCasilla(g, cell, color);
    if (rivals.length > 0 && !SEGURAS.includes(cell)) {
      // Casilla no segura ocupada por rival => captura (el tope ya se filtró arriba).
      captures = rivals;
    }
    // En zona segura conviven colores distintos (excepción a "siempre se golpea").
    if (POLICIAS.includes(cell)) police = true;
  } else if (target <= META_REL - 1) {
    state = 'corridor';  // pasillo final, inmune
  } else {
    state = 'meta';
  }

  return { valid: true, state, relTarget: target, captures, police };
}

/**
 * Genera TODAS las jugadas legales para el jugador en turno con los dados
 * pendientes. Cada jugada es { kind, tokenId, dice, combine?, dest? }.
 *
 * Prioridad documentada de acciones (el HUMANO decide libre; la IA la usa):
 *   golpear policía evitado > golpear rival > sacar ficha de casa > avanzar.
 */
function generateMoves(g) {
  if (g.rules) return g.phase === 'move' ? jugadasMX(g) : [];
  const p = current(g);
  const d = g.pendingDice;
  const moves = [];

  const enCasa = p.tokens.filter(t => t.state === 'home');
  const enPista = p.tokens.filter(t => t.state === 'track' || t.state === 'corridor');

  // --- Sacar de casa ---
  if (enCasa.length > 0) {
    // Suma 6 (5+1, 4+2, 3+3): consume AMBOS dados, coloca en la salida.
    if (d.length === 2 && d[0] + d[1] === 6) {
      moves.push({ kind: 'takeout', tokenId: enCasa[0].id, dice: [d[0], d[1]] });
    }
    // Doble 6: cada 6 puede sacar una ficha por separado.
    if (g.rollDouble6 && d.includes(6)) {
      moves.push({ kind: 'takeout', tokenId: enCasa[0].id, dice: [6] });
    }
  }

  // --- Avanzar fichas en pista/pasillo ---
  const valores = d.length === 2 ? [d[0], d[1]] : [d[0]];
  for (const tok of enPista) {
    // Repartir = un dado por ficha DISTINTA: una ficha que ya gastó un dado
    // suelto no puede gastar otro (para eso existe "sumar ambos en una ficha").
    if (!g.singleMovedTokens.includes(tok.id)) {
      const vistos = new Set();
      for (const v of valores) {               // un solo dado a esta ficha
        if (vistos.has(v)) continue;
        vistos.add(v);
        const dest = computeDestination(g, tok, v);
        if (dest.valid) moves.push({ kind: 'advance', tokenId: tok.id, dice: [v], combine: false, dest });
      }
    }
    if (d.length === 2) {                       // ambos dados (suma) a esta ficha
      const dest = computeDestination(g, tok, d[0] + d[1]);
      if (dest.valid) moves.push({ kind: 'advance', tokenId: tok.id, dice: [d[0], d[1]], combine: true, dest });
    }
  }

  return moves;
}

/** Quita de `pending` una ocurrencia de cada valor en `dice`. */
function consumeDice(pending, dice) {
  for (const v of dice.slice()) {
    const i = pending.indexOf(v);
    if (i >= 0) pending.splice(i, 1);
  }
}

function sendHome(tok) {
  tok.state = 'home';
  tok.relPos = -1;
  delete tok.safeStep;
}

/** Aplica una jugada legal al estado. Muta `g`. */
function applyMove(g, move) {
  if (g.rules) { jugarMX(g, move); return; }
  const p = current(g);
  const tok = byId(g, move.tokenId);

  if (move.kind === 'takeout') {
    tok.state = 'track';
    tok.relPos = 0; // salida (siempre segura, sin captura)
    consumeDice(g.pendingDice, move.dice);
    g.lastMovedTokenId = tok.id;
    logMsg(g, `${NOMBRE_COLOR[p.color]} saca una ficha a la salida.`);
    return;
  }

  // advance: recalculamos el destino con el estado vigente.
  const steps = move.dice.reduce((a, b) => a + b, 0);
  const dest = computeDestination(g, tok, steps);
  if (!dest.valid) return; // salvaguarda; no debería ocurrir

  // Captura en la casilla de llegada.
  for (const cap of dest.captures) {
    sendHome(cap);
    g.capturedThisRoll = true;
    logMsg(g, `¡${NOMBRE_COLOR[p.color]} golpea a ${NOMBRE_COLOR[cap.color]}! Regresa a casa.`);
  }

  tok.state = dest.state;
  tok.relPos = dest.relTarget;
  consumeDice(g.pendingDice, move.dice);
  g.lastMovedTokenId = tok.id;
  if (!move.combine) g.singleMovedTokens.push(tok.id); // marcó su dado suelto

  if (dest.state === 'meta') {
    logMsg(g, `${NOMBRE_COLOR[p.color]} mete una ficha a la META. 🏁`);
  } else if (dest.state === 'corridor') {
    logMsg(g, `${NOMBRE_COLOR[p.color]} entra a su pasillo final.`);
  } else {
    logMsg(g, `${NOMBRE_COLOR[p.color]} avanza ${steps}.`);
  }

  // Casilla de policía: retrocede 5 (puede golpear al caer hacia atrás).
  if (dest.police) {
    const back = dest.relTarget - 5; // siempre >= 0 con las salidas canónicas
    tok.relPos = back;
    tok.state = 'track';
    const cell = (SALIDA[tok.color] + back) % PISTA;
    if (!SEGURAS.includes(cell)) {
      for (const cap of rivalesEnCasilla(g, cell, tok.color)) {
        sendHome(cap);
        g.capturedThisRoll = true;
        logMsg(g, `¡Al retroceder, ${NOMBRE_COLOR[p.color]} golpea a ${NOMBRE_COLOR[cap.color]}!`);
      }
    }
    logMsg(g, `🚓 ¡Policía! ${NOMBRE_COLOR[p.color]} retrocede 5.`);
  }

  // ¿Victoria?
  if (allMeta(p)) {
    g.phase = 'gameover';
    g.winner = p.color;
    logMsg(g, `🎉 ¡${NOMBRE_COLOR[p.color]} mete sus 4 fichas y GANA!`);
  }
}

/** Lanza los dos dados. Maneja la penalización de tres dobles. */
function rollDice(g) {
  const d1 = dado(), d2 = dado();
  g.dice = [d1, d2];
  const isDouble = d1 === d2;
  g.rolledDoubleThisRoll = isDouble;
  g.capturedThisRoll = false;
  g.doublesCount = isDouble ? g.doublesCount + 1 : 0;

  logMsg(g, `${NOMBRE_COLOR[current(g).color]} lanza ${d1} y ${d2}${isDouble ? ' (¡doble!)' : ''}.`);

  if (g.rules === 'policias' && g.doublesCount >= 3) {
    for (const id of g.releasedThisTurn) {
      const t = byId(g, id);
      if (t.state !== 'meta') sendHome(t);
    }
    logMsg(g, 'Tres dobles. Las fichas sacadas en este turno regresan a la celda.');
    advanceToNext(g);
    return { penalty: true };
  }
  if (!g.rules && g.doublesCount >= 3) {
    logMsg(g, `¡Tres dobles seguidos! La última ficha movida regresa a casa.`);
    const last = g.lastMovedTokenId ? byId(g, g.lastMovedTokenId) : null;
    if (last) sendHome(last);
    advanceToNext(g);
    return { penalty: true };
  }

  g.bonus = 0;
  g.usedPolice = false;
  g.playedRoll = false;
  g.pendingDice = [d1, d2];
  g.rollDouble6 = d1 === 6 && d2 === 6;
  g.singleMovedTokens = [];
  g.phase = 'move';
  return { penalty: false };
}

/** Cierra el lanzamiento: decide turno extra (doble/golpe) o pasa al siguiente. */
function endOfRoll(g) {
  if (g.phase === 'gameover') return;
  const extra = g.rules ? g.rolledDoubleThisRoll :
    (g.rolledDoubleThisRoll && g.doublesCount < 3) || g.capturedThisRoll;
  g.bonus = 0;
  if (extra) {
    g.phase = 'roll';
    g.pendingDice = [];
    logMsg(g, `Turno extra para ${NOMBRE_COLOR[current(g).color]}.`);
  } else {
    advanceToNext(g);
  }
}

/** Pasa el turno al siguiente jugador que aún no termine. */
function advanceToNext(g) {
  g.doublesCount = 0;
  g.releasedThisTurn = [];
  g.bonus = 0;
  g.lastMovedTokenId = null;
  g.pendingDice = [];
  g.rolledDoubleThisRoll = false;
  g.capturedThisRoll = false;
  let n = g.currentIdx;
  do { n = (n + 1) % g.players.length; } while (allMeta(g.players[n]) && n !== g.currentIdx);
  g.currentIdx = n;
  g.phase = 'roll';
}

/* ---- Tablero y modalidades de las guías mexicanas ---- */

const LADOS_MX = ['amarillo', 'rojo', 'verde', 'azul'];
const LADO_MX = 15; // 16 casillas visibles por lado, con esquinas compartidas
const PISTA_MX = LADO_MX * LADOS_MX.length;
const SALIDA_MX = Object.fromEntries(LADOS_MX.map((color, i) => [color, i * LADO_MX + 6]));
const ESQUINA_PROPIA = PISTA_MX - 6;
const PASILLO_MX = 7;
const REGLAS_MX = {
  familiar: { nombre: 'Cuatro fichas', fichas: 4, meta: ESQUINA_PROPIA + PASILLO_MX },
  policias: { nombre: 'Cinco fichas con policías', fichas: 5, meta: ESQUINA_PROPIA + PASILLO_MX + 1 }
};
const perimetroMX = (color, rel) => (SALIDA_MX[color] + rel) % PISTA_MX;
const activos = p => p.tokens.filter(t => t.state !== 'home' && t.state !== 'meta');
const fichaSegura = (g, t) => g.rules ? t.state !== 'track' : esSeguraRel(t.color, t.relPos);
const indice360 = (pos, longitud) => ((pos % longitud) + longitud) % longitud;
const huellaMX = t => t.state === 'track' ? 'p' + perimetroMX(t.color, t.relPos) :
  t.state === 'safe' ? 's' + perimetroMX(t.color, t.relPos) + '-' + t.safeStep :
  t.state === 'corridor' ? 'f' + t.color + '-' + t.relPos : null;

function sortearInicio(g) {
  let candidatos = g.players.slice();
  while (candidatos.length > 1) {
    const tiradas = candidatos.map(p => ({ p, total: dado() + dado() }));
    logMsg(g, 'Sorteo · ' + tiradas.map(({ p, total }) => NOMBRE_COLOR[p.color] + ' ' + total).join(' · '));
    const mayor = Math.max(...tiradas.map(t => t.total));
    candidatos = tiradas.filter(t => t.total === mayor).map(t => t.p);
  }
  g.currentIdx = g.players.indexOf(candidatos[0]);
  logMsg(g, 'Empieza ' + NOMBRE_COLOR[current(g).color] + '.');
}

function dado() { return 1 + Math.floor(Math.random() * 6); }

function ocupacionMX(g) {
  const ocupadas = new Map();
  for (const p of g.players) for (const t of activos(p)) {
    const key = huellaMX(t);
    if (!ocupadas.has(key)) ocupadas.set(key, []);
    ocupadas.get(key).push(t);
  }
  return ocupadas;
}

function siguienteMX(t, inmunidad, meta) {
  if (t.state === 'safe') {
    return t.safeStep < 7 ? { ...t, safeStep: t.safeStep + 1 } :
      { ...t, state: 'track', relPos: t.relPos + 5, safeStep: 0 };
  }
  if (inmunidad) return { ...t, state: 'safe', safeStep: 1 };
  const relPos = t.relPos + 1;
  const state = relPos === meta ? 'meta' : relPos > ESQUINA_PROPIA ? 'corridor' : 'track';
  return { ...t, relPos, state };
}

function destinosMX(g, tok, steps, ocupadas, cantidad = 1) {
  const meta = REGLAS_MX[g.rules].meta;
  const found = [];
  function recorrer(pos, pendiente, ruta, camino) {
    const opciones = pos.state === 'track' && pos.relPos < ESQUINA_PROPIA &&
      perimetroMX(pos.color, pos.relPos) % LADO_MX === 5 ? [false, true] : [false];
    for (const inmunidad of opciones) {
      const next = siguienteMX(pos, inmunidad, meta);
      if (next.state === 'meta' && pendiente > 1) continue;
      // Con cuatro fichas, alcanzar el 7 también exige tener ese espacio libre.
      const key = next.state === 'meta' && g.rules === 'familiar' ?
        huellaMX({ ...next, state: 'corridor' }) : huellaMX(next);
      const fichas = ocupadas.get(key) || [];
      const rivales = fichas.filter(t => t.color !== tok.color);
      const via = inmunidad ? 'Inmunidad' :
        opciones.length > 1 ? 'Perímetro' : ruta;
      const bloquea = (key?.[0] !== 'p' && fichas.length > 0) || fichas.length >= 2 ||
        (pendiente === 1 && cantidad === 2 && fichas.length > 0);
      if (bloquea) {
        // La segunda guía permite gastar el dado y detenerse antes de un tope.
        // En el pasillo la llegada sigue siendo por cuenta exacta.
        if (g.rules === 'policias' && camino.length && key[0] !== 'f' &&
            cantidad === 1 && !(pos.state === 'track' && (ocupadas.get(huellaMX(pos)) || [])
              .some(t => t.color !== tok.color))) {
          found.push({ pos, captures: [], ruta: via, camino, corto: true });
        }
        continue;
      }
      const nuevoCamino = camino.concat(key);
      if (pendiente === 1) {
        found.push({ pos: next, captures: rivales, ruta: via, camino: nuevoCamino });
      } else {
        recorrer(next, pendiente - 1, via, nuevoCamino);
      }
    }
  }
  recorrer(tok, steps, '', []);
  return found;
}

function fichasPoliciaMX(g, dados, ocupadas) {
  const origen = SALIDA_MX[current(g).color] + 3;
  const moves = [];
  for (const consumo of dados) {
    const distancia = consumo.reduce((a, b) => a + b, 0);
    for (const sentido of [-1, 1]) {
      const tramo = Array.from({ length: distancia }, (_, i) =>
        ocupadas.get('p' + indice360(origen + (i + 1) * sentido, PISTA_MX)) || []);
      const objetivo = tramo[distancia - 1][0];
      if (!objetivo || objetivo.color === current(g).color || tramo.some(c => c.length >= 2)) continue;
      moves.push({ kind: 'police', tokenId: objetivo.id, dice: consumo, dest: { captures: [objetivo] } });
    }
  }
  return moves;
}

function jugadasMX(g) {
  const p = current(g);
  const d = g.pendingDice;
  const dados = [...new Set(d)].map(v => [v]);
  if (d.length === 2) dados.push(d.slice());
  const ocupadas = ocupacionMX(g);
  const conPolicias = g.rules === 'policias';
  const especiales = conPolicias && !g.usedPolice ? fichasPoliciaMX(g, dados, ocupadas) : [];
  const moves = [];
  const casa = p.tokens.filter(t => t.state === 'home');

  function sacar(relPos, consumo, ficha = casa[0], segunda, policia) {
    if (!ficha) return;
    const fichas = ocupadas.get('p' + perimetroMX(p.color, relPos)) || [];
    if (fichas.length >= 2 || (segunda && fichas.some(t => t.color === p.color))) return;
    const captures = fichas.filter(t => t.color !== p.color);
    moves.push({ kind: 'takeout', tokenId: ficha.id, segunda: segunda?.id, dice: consumo,
      policia, dest: { captures, pos: { state: 'track', relPos } } });
  }

  if (d.length === 2 && d[0] + d[1] === 6) sacar(0, d);
  if (d.length === 2 && d.includes(6) && d.includes(3)) sacar(3, d);
  if (g.rollDouble6 && d.includes(6)) {
    if (conPolicias) sacar(0, [6]);
    else if (d.length === 2) {
      if (casa.length >= 2) sacar(0, d, casa[0], casa[1]);
      sacar(6, d);
    }
  }

  const t = casa[0];
  if (t && d.length === 2 && d.includes(6) && d.includes(3)) {
    const enSalida = especiales.find(m => m.dice.length === 1 && m.dice[0] === 3 &&
      trackCellOf(m.dest.captures[0], g) === SALIDA_MX[p.color]);
    if (enSalida) {
      moves.push({ kind: 'takeout', tokenId: t.id, dice: d, policia: true,
        dest: { captures: enSalida.dest.captures, pos: { state: 'track', relPos: 0 } } });
    }
  }

  const bono = Array.from({ length: g.bonus }, (_, i) => i + 1);
  for (const tok of activos(p)) {
    const opciones = g.singleMovedTokens.includes(tok.id) ? [] : dados;
    for (const consumo of opciones) {
      const steps = consumo.reduce((a, b) => a + b, 0);
      for (const dest of destinosMX(g, tok, steps, ocupadas)) {
        moves.push({ kind: 'advance', tokenId: tok.id, dice: consumo, dest });
      }
    }
    for (const steps of bono) {
      for (const dest of destinosMX(g, tok, steps, ocupadas)) {
        // El bono solo captura cuando se aterriza en la casilla exacta.
        if (!dest.corto) moves.push({ kind: 'advance', tokenId: tok.id, dice: [], bonus: steps, dest });
      }
    }
    const pareja = ocupadas.get(huellaMX(tok));
    if (tok.state === 'track' && pareja.length === 2 && pareja[0] === tok &&
        d.length === 2 && d[0] === d[1] &&
        !pareja.some(t => g.singleMovedTokens.includes(t.id))) {
      for (const dest of destinosMX(g, tok, d[0], ocupadas, 2)) {
        if (dest.pos.state !== 'track') continue;
        moves.push({ kind: 'advance', tokenId: tok.id, segunda: pareja[1].id, dice: d, dest });
      }
    }
  }

  return especiales.concat(moves.filter(m =>
    m.kind !== 'advance' || m.bonus || !m.dest.captures.some(t =>
      especiales.some(e => e.tokenId === t.id)
    )
  ));
}

function jugarMX(g, move) {
  const p = current(g);
  for (const rival of move.dest.captures) sendHome(byId(g, rival.id));
  const policia = move.kind === 'police' || move.policia;
  if (policia) g.usedPolice = true;
  if (move.bonus) g.bonus -= move.bonus;
  consumeDice(g.pendingDice, move.dice);
  g.playedRoll = true;
  const nombre = NOMBRE_COLOR[p.color];
  if (move.dest.captures.length) {
    const victima = NOMBRE_COLOR[move.dest.captures[0].color];
    logMsg(g, policia ? `La policía de ${nombre} manda a ${victima} a la celda.` :
      `${nombre} captura a ${victima}${g.rules === 'policias' ? ' y gana 20 pasos' : ''}.`);
    if (!policia && g.rules === 'policias') g.bonus += 20;
  }
  if (move.kind === 'police') return;

  const piezas = [byId(g, move.tokenId)];
  if (move.segunda) piezas.push(byId(g, move.segunda));
  const { state, relPos, safeStep = 0 } = move.dest.pos;
  for (const tok of piezas) {
    if (move.kind === 'takeout') g.releasedThisTurn.push(tok.id);
    Object.assign(tok, { state, relPos, safeStep });
    if (move.kind === 'advance' && move.dice.length === 1) g.singleMovedTokens.push(tok.id);
  }
  if (move.kind === 'takeout') logMsg(g, `${nombre} saca ${piezas.length === 1 ? 'una ficha' : 'dos fichas'}.`);
  else if (state === 'meta') {
    logMsg(g, `${nombre} llega a la meta${g.rules === 'policias' ? ' y gana 10 pasos' : ''}.`);
    if (g.rules === 'policias') g.bonus += 10;
  } else if (move.dest.ruta) {
    logMsg(g, `${nombre} avanza por ${move.dest.ruta.toLowerCase()}.`);
  } else if (!move.dest.captures.length) {
    const pasos = move.dest.camino.length;
    logMsg(g, `${nombre} avanza ${pasos} ${pasos === 1 ? 'casilla' : 'casillas'}.`);
  }

  if (allMeta(p)) {
    g.phase = 'gameover';
    g.winner = p.color;
    logMsg(g, `¡${nombre} gana!`);
  }
}

/* ---- Heurística de la IA ---- */

function esSeguraRel(color, rel) {
  if (rel >= PASILLO_INI) return true; // pasillo y meta son inmunes
  return SEGURAS.includes((SALIDA[color] + rel) % PISTA);
}

/** ¿La ficha está en peligro? (rival a 1..6 por detrás, casilla no segura) */
function enPeligro(g, tok) {
  if (tok.state !== 'track') return false;
  const cell = trackCellOf(tok, g);
  if (!g.rules && SEGURAS.includes(cell)) return false;
  if (g.rules && g.players.find(p => p.color === tok.color).tokens
    .some(t => t !== tok && huellaMX(t) === huellaMX(tok))) return false;
  for (const p of g.players) {
    if (p.color === tok.color) continue;
    for (const r of p.tokens) {
      if (r.state !== 'track') continue;
      const largo = g.rules ? PISTA_MX : PISTA;
      const dist = (cell - trackCellOf(r, g) + largo) % largo;
      if (dist >= 1 && dist <= 6) return true;
    }
  }
  return false;
}

/* ---- IA con dificultad y personalidades (inspirado en juegopoleana.com) ----
   La IA simula cada jugada legal sobre una COPIA del estado y evalúa el tablero
   resultante con pesos que dependen de:
     - DIFICULTAD: facil | medio | dificil  (magnitud de los pesos)
     - PERSONALIDAD: balanceado | agresivo | defensivo | rush (multiplicadores)
*/
const AI_BASE = {
  facil:   { capture: 200,  exitBase: 600, advance: 2, safeZone: 50,  nearGoal: 30,  avoidCapture: 20,  formTower: 5,   spreadPieces: 5  },
  medio:   { capture: 800,  exitBase: 500, advance: 3, safeZone: 100, nearGoal: 80,  avoidCapture: 100, formTower: 40,  spreadPieces: 20 },
  dificil: { capture: 1400, exitBase: 380, advance: 5, safeZone: 180, nearGoal: 200, avoidCapture: 260, formTower: 130, spreadPieces: 60 }
};
const AI_PERSON = {
  balanceado: { capture: 1,   exitBase: 1,   advance: 1,   safeZone: 1,  nearGoal: 1,   avoidCapture: 1,  formTower: 1,  spreadPieces: 1   },
  agresivo:   { capture: 1.8, exitBase: 1.2, advance: 1.5, safeZone: .5, nearGoal: 1.2, avoidCapture: .6, formTower: .4, spreadPieces: .7  },
  defensivo:  { capture: .6,  exitBase: .8,  advance: .8,  safeZone: 2,  nearGoal: 1,   avoidCapture: 2,  formTower: 2,  spreadPieces: 1   },
  rush:       { capture: .5,  exitBase: 2,   advance: 2,   safeZone: .3, nearGoal: 2.5, avoidCapture: .4, formTower: .2, spreadPieces: 1.5 }
};
const AI_NOMBRE = { facil: 'Fácil', medio: 'Media', dificil: 'Difícil',
  balanceado: 'Balanceada', agresivo: 'Agresiva', defensivo: 'Defensiva', rush: 'Rush' };

function effectiveWeights(diff, prof) {
  const b = AI_BASE[diff] || AI_BASE.medio;
  const m = AI_PERSON[prof] || AI_PERSON.balanceado;
  const w = {};
  for (const k in b) w[k] = b[k] * (m[k] != null ? m[k] : 1);
  return w;
}

const cloneState = g => JSON.parse(JSON.stringify(g));

/** Evalúa el tablero desde la perspectiva de `color` con pesos `W`. */
function evalState(g, color, W) {
  let adv = 0, near = 0, meta = 0, safe = 0, spread = 0, enemy = 0, danger = 0;
  const me = g.players.find(p => p.color === color);
  for (const p of g.players) for (const t of p.tokens) {
    if (t.state === 'home') continue;
    if (p.color === color) {
      spread++; adv += t.relPos + (t.safeStep || 0) * 5 / 8;
      if (t.state === 'meta') meta++;
      else if (t.state === 'corridor') near += t.relPos;
      if (fichaSegura(g, t)) safe++;
      else if (t.state === 'track' && enPeligro(g, t)) danger++;
    } else {
      enemy += t.relPos; // progreso rival: conviene frenarlo
    }
  }
  // Topes propios (2+ fichas en una misma casilla de pista).
  let tope = 0; const cuenta = {};
  for (const t of me.tokens) if (t.state === 'track') {
    const c = trackCellOf(t, g); cuenta[c] = (cuenta[c] || 0) + 1;
  }
  for (const c in cuenta) if (cuenta[c] >= 2) tope++;

  return W.advance * adv + W.nearGoal * near + 4000 * meta + W.safeZone * safe
       + W.formTower * tope + W.spreadPieces * spread - W.avoidCapture * danger - enemy * 0.4;
}

/** Puntúa una jugada simulándola sobre una copia del estado. */
function scoreMove(g, move, color, W) {
  let s = 0;
  if (move.kind === 'takeout') s += W.exitBase * (move.segunda ? 2 : 1);
  if (move.dest && move.dest.captures && move.dest.captures.length)
    s += move.dest.captures.reduce((a, c) => a + W.capture * (1 + c.relPos / 20), 0);
  const clone = cloneState(g);
  applyMove(clone, move);
  return s + evalState(clone, color, W);
}

/** Elige la mejor jugada para la IA en turno (con imprecisión en 'facil'). */
function aiChooseMove(g) {
  const me = current(g);
  const W = effectiveWeights(me.aiDifficulty, me.aiProfile);
  const scored = generateMoves(g).map(m => ({ m, s: scoreMove(g, m, me.color, W) }));
  scored.sort((a, b) => b.s - a.s);
  if (me.aiDifficulty === 'facil' && scored.length > 1) {
    const top = scored.slice(0, Math.min(3, scored.length)); // a veces falla la óptima
    return top[Math.floor(Math.random() * top.length)].m;
  }
  return scored[0]?.m;
}


/* ============================================================================
   2) VISTA — geometría y render en SVG
   ========================================================================== */

const SVGNS = 'http://www.w3.org/2000/svg';
const CENTER = { x: 300, y: 300 };

/* ----------------------------------------------------------------------------
   SPRITES (pixel-art) — OPCIONAL. Pon `enabled: true` y una imagen por color
   (ruta relativa o data URI). Si está deshabilitado o falta un color, se dibuja
   la ficha-círculo por defecto. La lógica del juego NO cambia.
   Ejemplo:
     const SPRITES = { enabled: true, size: 28,
       rojo: './sprites/rojo.png', verde: './sprites/verde.png',
       azul: './sprites/azul.png', amarillo: './sprites/amarillo.png' };
---------------------------------------------------------------------------- */
const SPRITES = {
  enabled: false,
  size: 28,
  rojo: null, verde: null, azul: null, amarillo: null
};

/* ----------------------------------------------------------------------------
   GEOMETRÍA DEL TABLERO FÍSICO (foto poliana.png): fondo negro, BANDA DOBLE de
   casillas blancas numeradas que giran en las esquinas (tramos 1..14), BLOQUES
   de color a media-banda como casas, y folleto central "POLIANA" con 2 dados.
   La LÓGICA (48 casillas + pasillos) NO cambia: las 48 casillas de juego se
   mapean a la HILERA EXTERIOR; la hilera interior es decorativa salvo el bloque
   de color de cada lado, que aloja las 4 fichas en casa.
   Distribución de colores (igual que la foto): ROJO=derecha, VERDE=abajo,
   AZUL=izquierda, AMARILLO=arriba.
---------------------------------------------------------------------------- */
// Genera un anillo cuadrado de 48 posiciones (12 por lado): `off` = distancia al
// borde; [a0,a1] = recorrido de las 12 casillas a lo largo de cada lado.
// Orden por color (fijado por la lógica): ROJO der, VERDE abajo, AZUL izq, AMARILLO arriba.
function ringPositions(off, a0, a1) {
  const far = 600 - off, ln = i => a0 + (a1 - a0) * i / 11, pos = [];
  for (let i = 0; i < 12; i++) pos.push({ x: far,        y: ln(i) });      // ROJO     -> DERECHA  (arriba->abajo)
  for (let i = 0; i < 12; i++) pos.push({ x: ln(11 - i), y: far });        // VERDE    -> ABAJO    (der->izq)
  for (let i = 0; i < 12; i++) pos.push({ x: off,        y: ln(11 - i) }); // AZUL     -> IZQUIERDA(abajo->arriba)
  for (let i = 0; i < 12; i++) pos.push({ x: ln(i),      y: off });        // AMARILLO -> ARRIBA   (izq->der)
  return pos;
}
// MOSAICO CONTIGUO (decisión 2026-07-15, spec 001): las casillas de cada
// hilera van pegadas, como las teselas del tablero físico. Cada lado del
// marco exterior = 2 medias esquinas + 12 casillas + 2 medias esquinas:
// 600 = 2·MARGEN + 14·S_OUT. La hilera interior toca a la exterior y cierra
// su propio marco: 600 = 2·OFF_INN + 13·S_INN.
const MARGEN  = 20;
const S_OUT   = (600 - 2 * MARGEN) / 14;            // 40 — casilla exterior
const OFF_OUT = MARGEN + S_OUT / 2;                 // 40 — centro hilera exterior
const S_INN   = (600 - 2 * OFF_OUT - S_OUT) / 14;   // ~34.3 — casilla interior
const OFF_INN = OFF_OUT + (S_OUT + S_INN) / 2;      // ~77.1 — centro hilera interior
const OFF_IN3 = OFF_INN + S_INN;                    // ~111.4 — 3.ª hilera (casas/pasillos)
const RUN_OUT = [OFF_OUT + S_OUT, 600 - OFF_OUT - S_OUT];
const RUN_INN = [OFF_INN + S_INN, 600 - OFF_INN - S_INN];

const cellPos   = ringPositions(OFF_OUT, RUN_OUT[0], RUN_OUT[1]); // 48 casillas de JUEGO (hilera exterior)
const innerRing = ringPositions(OFF_INN, RUN_INN[0], RUN_INN[1]); // 48 casillas decorativas (hilera interior)
const ring3     = ringPositions(OFF_IN3, RUN_INN[0], RUN_INN[1]); // 3.ª hilera virtual: solo casas y pasillos

const ownerColor = i => COLORS[Math.floor(i / 12)];
// Numeración ORDENADA y ascendente por lado: exterior 1..12, interior 3..14
// (así se ven tramos limpios que llegan a 14, como en la foto). SUPUESTO: la
// lógica usa 48 casillas; los números son solo rótulos visuales.
const numOuter = i => (i % 12) + 1;
const numInner = j => (j % 12) + 3;

// Casas y pasillos INTEGRADOS a la banda (spec 001): la casa 2×2 de cada
// color ocupa las casillas 5–6 de su lado en la hilera interior + la 3.ª
// hilera (interrumpe la banda como en la foto); el pasillo final son las
// casillas 0–4 de la 3.ª hilera EN EL SENTIDO DE LA MARCHA, desembocando en
// la casa (ringPositions genera cada lado ya en orden de recorrido).
const homeSlot = {}, corridorPos = {}, homeCells = {};
COLORS.forEach((c, side) => {
  const b = side * 12;
  homeCells[c]   = [innerRing[b + 5], innerRing[b + 6], ring3[b + 5], ring3[b + 6]];
  homeSlot[c]    = homeCells[c];
  corridorPos[c] = ring3.slice(b, b + 5);
});

// Folleto central "POLIANA" (con los 2 dados) y "estacionamiento" de META por color.
const CARD = { x: 222, y: 222, w: 156 };
const metaSlot = {};
metaSlot.amarillo = [248, 278, 308, 338].map(x => ({ x, y: 240 })); // arriba
metaSlot.verde    = [248, 278, 308, 338].map(x => ({ x, y: 360 })); // abajo
metaSlot.rojo     = [248, 278, 308, 338].map(y => ({ x: 360, y })); // derecha
metaSlot.azul     = [248, 278, 308, 338].map(y => ({ x: 240, y })); // izquierda

function svgEl(tag, attrs) {
  const el = document.createElementNS(SVGNS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}

const board = document.getElementById('board');
let tokenEls = {};   // id -> <g>
let diceFaces = [];  // [<g>, <g>]
let efectosTablero;
const reducirMovimiento = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)');

/** Dibuja el tablero estático (casillas, pasillos, casas, hueco, dados). */
const TILE_MX = 35;
const TABLERO_MX = 600;
const VUELTA_MX = [9, 10, 11, 12, 13, 14, 0, 1, 2, 3, 4, 5, 6, 7, 8];
const INMUNIDAD_MX = [[5, 14], [5, 13], [6, 13], [7.5, 13], [9, 13], [10, 13], [10, 14]];
const ZIGZAG_MX = [[1, 14], [1, 13], [2, 14], [2, 13], [2, 12], [3, 13], [3, 12]];

function puntoMX(side, x, y) {
  const margen = (TABLERO_MX - TILE_MX * 15) / 2;
  const a = margen + x * TILE_MX, b = margen + y * TILE_MX;
  return [{ x: a, y: b }, { x: b, y: TABLERO_MX - a }, { x: TABLERO_MX - a, y: TABLERO_MX - b },
    { x: TABLERO_MX - b, y: a }][side];
}

function posicionMX(t) {
  const side = LADOS_MX.indexOf(t.color);
  if (t.state === 'home') return puntoMX(side, 6.1 + idxOf(t) * .81, 14.05);
  if (t.state === 'meta') return puntoMX(side, 3.95 + (idxOf(t) % 2) * .62, 12.25 - Math.floor(idxOf(t) / 2) * .62);
  if (t.state === 'corridor') return puntoMX(side, ...ZIGZAG_MX[t.relPos - ESQUINA_PROPIA - 1]);
  const celda = perimetroMX(t.color, t.relPos);
  const lado = Math.floor(celda / LADO_MX);
  return t.state === 'safe' ? puntoMX(lado, ...INMUNIDAD_MX[t.safeStep - 1]) :
    puntoMX(lado, celda % LADO_MX, 15);
}

function dibujarMX(g) {
  function texto(pos, label, attrs) {
    const el = svgEl('text', {
      x: pos.x, y: pos.y, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      'font-family': 'Arial, sans-serif', 'font-weight': 'bold', ...attrs
    });
    el.textContent = label;
    board.appendChild(el);
  }
  function rect(pos, width, height, attrs) {
    board.appendChild(svgEl('rect', {
      x: pos.x - width / 2, y: pos.y - height / 2, width, height, ...attrs
    }));
  }
  function linea(puntos, stroke, width, dash) {
    board.appendChild(svgEl('polyline', { points: puntos.map(p => [p.x, p.y].join(',')).join(' '),
      stroke, 'stroke-width': width, 'stroke-dasharray': dash, fill: 'none', 'stroke-linejoin': 'round' }));
  }

  board.appendChild(svgEl('rect', { x: 0, y: 0, width: 600, height: 600, fill: '#101c1a', rx: 16 }));
  rect(CENTER, 581, 581, { fill: '#172522', rx: 10, stroke: '#a17743', 'stroke-width': 2 });
  rect(CENTER, 566, 566, { fill: 'none', rx: 7, stroke: '#536858', 'stroke-width': 1 });

  // El disco decorativo y el hueco central comparten centro para dejar libres las rutas.
  board.appendChild(svgEl('circle', { cx: 300, cy: 300, r: 148, fill: '#1b2923', stroke: '#a68454', 'stroke-width': 2 }));
  board.appendChild(svgEl('image', {
    href: 'assets/relieve-solar.jpg', x: 153, y: 153, width: 294, height: 294, class: 'relieve-tablero'
  }));
  board.appendChild(svgEl('circle', { cx: 300, cy: 300, r: 60, fill: '#111f1e', opacity: .94,
    stroke: '#b68b53', 'stroke-width': 1.25 }));
  texto({ x: 300, y: 274 }, 'POLIANA', {
    fill: '#f6ddb1', 'font-family': 'Georgia, serif', 'font-size': 17, 'letter-spacing': 2.6
  });

  const fills = { amarillo: '#ebbe63', rojo: '#db8070', verde: '#9cb294', azul: '#84b7c6' };
  LADOS_MX.forEach((color, side) => {
    const pt = (x, y) => puntoMX(side, x, y);
    const hue = fills[color], impar = side % 2;
    const tile = (pos, num, fill, width = TILE_MX) => {
      rect(pos, impar ? TILE_MX : width, impar ? width : TILE_MX, {
        fill, rx: 2.8, stroke: '#182722', 'stroke-width': 1.8
      });
      texto(pos, num, { fill: '#17231e', 'font-size': 17 });
    };

    const finalSeguro = pt(10, 15);
    linea([pt(5, 15), ...INMUNIDAD_MX.map(xy => pt(...xy)), finalSeguro], hue, 3, 'none');
    linea([pt(0, 15), ...ZIGZAG_MX.map(xy => pt(...xy))], hue, 3, 'none');
    VUELTA_MX.forEach((num, i) => {
      const pos = pt(i, 15);
      tile(pos, num || '•', hue);
      if (num === 3 && g.rules === 'policias') {
        rect(pos, 28, 28, { fill: 'none', stroke: '#432615', 'stroke-width': 1.7, rx: 4 });
      }
      if (i === 0) rect(pos, 28, 28, { fill: 'none', stroke: '#fff3d8', 'stroke-width': 1.4, rx: 4 });
    });
    INMUNIDAD_MX.forEach(([x, y], i) => tile(pt(x, y), i + 1, '#ead9ac', i === 3 ? TILE_MX * 2 : TILE_MX));
    ZIGZAG_MX.forEach(([x, y], i) => tile(pt(x, y), i + 1, hue));

    const base = pt(7.71, 14.05);
    rect(base, impar ? 30 : 130, impar ? 130 : 30, { fill: '#181510', stroke: hue, 'stroke-width': 1.8, rx: 12 });
    const count = REGLAS_MX[g.rules].fichas;
    for (let i = 0; i < count; i++) {
      for (const state of ['home', 'meta']) {
        const pos = posicionMX({ id: color + '-' + i, color, state });
        board.appendChild(svgEl('circle', { cx: pos.x, cy: pos.y, r: state === 'home' ? 8 : 7,
          fill: 'none', stroke: hue, 'stroke-width': 1, opacity: .75 }));
      }
    }
  });

  for (let k = 0; k < 2; k++) {
    const wrap = svgEl('g', { transform: `translate(${k === 0 ? 259 : 305},299)` });
    const face = svgEl('g', { class: k ? 'dado-cara dado-retorno' : 'dado-cara' });
    face.appendChild(svgEl('rect', { width: 40, height: 40, rx: 7, fill: '#f6dfb2', stroke: '#8a6035', 'stroke-width': 2 }));
    wrap.appendChild(face);
    board.appendChild(wrap);
    diceFaces.push(face);
  }
}

// Grecas escalonadas con recorridos cortos. Los efectos duran lo mismo
// para la IA y para las jugadas humanas y nunca interceptan clics.
function emitirEfecto(tipo, pos = CENTER) {
  if (reducirMovimiento?.matches) return;
  const cont = svgEl('g', { transform: `translate(${pos.x},${pos.y})` });
  const animacion = svgEl('g', { class: `efecto efecto-${tipo}` });
  const solar = ['tirada', 'doble', 'victoria'].includes(tipo);
  const radios = solar ? [119, 141] : [10, 18];
  radios.forEach(r => animacion.appendChild(svgEl('circle', { cx: 0, cy: 0, r, class: 'onda' })));

  for (let i = 0; i < (solar ? 8 : 4); i++) {
    const radio = solar ? 127 : 15;
    const rayo = svgEl('g', { transform: `rotate(${i * (solar ? 45 : 90)}) translate(0,${-radio})` });
    rayo.appendChild(svgEl('path', {
      d: 'M-10 5h4V1h4v-5h4v5h4v4h4M0 6l3 3-3 3-3-3z',
      class: 'rayo-escalonado'
    }));
    animacion.appendChild(rayo);
  }
  animacion.addEventListener('animationend', event => {
    if (event.target === animacion) cont.remove();
  });
  cont.appendChild(animacion);
  efectosTablero.appendChild(cont);
}

function animarJugadaMX(move, origen, veniaEnRefugio) {
  const t = byId(G, move.tokenId);
  const policial = move.kind === 'police' || move.policia;
  if (move.dest.captures.length) {
    emitirEfecto('captura', policial ? origen : posicionMX(t));
    flash(policial ? 'Captura policial' : '¡Captura!');
  } else if (t.state === 'meta') {
    emitirEfecto('meta', posicionMX(t));
    flash('¡Ficha en meta!');
  } else if (t.state === 'safe' && !veniaEnRefugio) {
    emitirEfecto('refugio', posicionMX(t));
  } else if (move.kind === 'takeout') {
    emitirEfecto('salida', posicionMX(t));
  }
}

function buildBoard(g) {
  board.innerHTML = '';
  tokenEls = {};
  diceFaces = [];

  if (g.rules) dibujarMX(g);
  else dibujarAnterior();

  efectosTablero = svgEl('g', { class: 'efectos-tablero', 'aria-hidden': 'true' });
  board.appendChild(efectosTablero);
  g.players.forEach(p => p.tokens.forEach(t => {
    const grp = svgEl('g', { class: 'token', 'data-id': t.id });
    const r = g.rules ? 9 : 11;
    grp.appendChild(svgEl('circle', { class: 'aro', cx: 0, cy: 0, r: r + 3, fill: 'none', stroke: '#fff5d6', 'stroke-width': 2 }));
    if (SPRITES.enabled && SPRITES[t.color]) {
      const s = SPRITES.size;
      grp.appendChild(svgEl('image', {
        href: SPRITES[t.color], x: -s / 2, y: -s / 2, width: s, height: s,
        style: 'image-rendering:pixelated'
      }));
    } else {
      grp.appendChild(svgEl('circle', { cx: 0, cy: 1.5, r: r + 1, fill: '#151d19' }));
      grp.appendChild(svgEl('circle', { cx: 0, cy: 0, r, fill: HEX[t.color], stroke: '#f4e0b5', 'stroke-width': 1.2 }));
      grp.appendChild(svgEl('circle', { cx: 0, cy: 0, r: r - 3, fill: 'none', stroke: '#151d19', 'stroke-width': 1, opacity: .55 }));
      grp.appendChild(svgEl('circle', { cx: -2, cy: -3, r: 2, fill: 'rgba(255,255,255,.64)' }));
    }
    grp.addEventListener('click', () => onTokenClick(t.id));
    board.appendChild(grp);
    tokenEls[t.id] = grp;
  }));
}

function dibujarAnterior() {
  // Oscurece un color hex (f<1) para el costado 2.5D de las teselas.
  const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
    return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
  };
  const LIP = 4; // grosor del "costado" inferior de cada tesela

  // Tesela 2.5D: costado oscuro + cara encima (mosaico contiguo, sin huecos).
  const drawTile = (pos, size, fill, lipFill, stroke, sw) => {
    board.appendChild(svgEl('rect', {
      x: pos.x - size / 2, y: pos.y - size / 2 + size - LIP, width: size, height: LIP,
      fill: lipFill || shade(fill, 0.62)
    }));
    board.appendChild(svgEl('rect', {
      x: pos.x - size / 2, y: pos.y - size / 2, width: size, height: size - LIP,
      fill, stroke: stroke || '#00000033', 'stroke-width': sw || 1
    }));
  };
  const drawNum = (pos, txt, color, fs) => {
    const t = svgEl('text', {
      x: pos.x, y: pos.y + fs * 0.35 - LIP / 2, 'text-anchor': 'middle', 'font-size': fs,
      'font-weight': 'bold', 'font-family': 'Arial Black, Arial, sans-serif', fill: color
    });
    t.textContent = txt; board.appendChild(t);
  };
  // Icono de policía (spec 001): cono de tránsito en vez de la letra "P".
  const drawCone = pos => {
    const g = svgEl('g', { transform: `translate(${pos.x + 11},${pos.y - 11})` });
    g.appendChild(svgEl('rect', { x: -6, y: 4, width: 12, height: 2.6, rx: 1, fill: '#b35a00' }));
    g.appendChild(svgEl('polygon', { points: '-4.4,4 4.4,4 0.9,-6 -0.9,-6', fill: '#e07b00' }));
    g.appendChild(svgEl('rect', { x: -3.1, y: -1.6, width: 6.2, height: 2.4, fill: '#fff' }));
    board.appendChild(g);
  };
  const BLANCO = '#f7f6f0';

  // --- Fondo negro mate ---
  board.appendChild(svgEl('rect', { x: 0, y: 0, width: 600, height: 600, fill: '#0b0b0d' }));

  // --- Esquinas: la banda gira en "L" (números 13 y 14), pegadas a las hileras ---
  const F = 600 - OFF_OUT, Fi = 600 - OFF_INN;
  [{ x: F, y: OFF_OUT }, { x: F, y: F }, { x: OFF_OUT, y: F }, { x: OFF_OUT, y: OFF_OUT }].forEach(p => {
    drawTile(p, S_OUT, BLANCO); drawNum(p, '13', '#111', 14);
  });
  [{ x: Fi, y: OFF_INN }, { x: Fi, y: Fi }, { x: OFF_INN, y: Fi }, { x: OFF_INN, y: OFF_INN }].forEach(p => {
    drawTile(p, S_INN, BLANCO); drawNum(p, '14', '#111', 12);
  });

  // --- Hilera INTERIOR (decorativa, blanca, numerada 3..14) ---
  for (let j = 0; j < PISTA; j++) {
    drawTile(innerRing[j], S_INN, BLANCO);
    drawNum(innerRing[j], numInner(j), '#111', 12);
  }

  // --- Hilera EXTERIOR: 48 casillas de JUEGO (blancas, numeradas 1..12) ---
  for (let i = 0; i < PISTA; i++) {
    const pos = cellPos[i];
    const col = ownerColor(i);
    const esSalida = SALIDA[col] === i;
    const esPolicia = POLICIAS.includes(i);
    const esSegura = SEGURAS.includes(i) && !esSalida;

    drawTile(pos, S_OUT, '#ffffff', null, esSalida ? HEX[col] : '#00000033', esSalida ? 3 : 1);
    drawNum(pos, numOuter(i), '#111', 14);
    if (esPolicia) drawCone(pos);
    else if (esSegura) drawNum({ x: pos.x + 11, y: pos.y - 9 }, '★', '#caa23a', 10);
    else if (esSalida) board.appendChild(svgEl('circle', { cx: pos.x + 11, cy: pos.y - 11, r: 3.4, fill: HEX[col] }));
  }

  // --- Pasillos finales: 5 casillas tamaño pista, integradas a la banda ---
  COLORS.forEach(c => corridorPos[c].forEach((pos, k) => {
    drawTile(pos, S_INN, HEX[c]);
    drawNum(pos, k + 1, 'rgba(255,255,255,.85)', 11);
  }));

  // --- CASAS: bloque 2×2 que interrumpe la banda (como en la foto) ---
  COLORS.forEach(c => {
    homeCells[c].forEach(s => drawTile(s, S_INN, HEX[c], null, shade(HEX[c], 0.55), 1.5));
    const xs = homeCells[c].map(p => p.x), ys = homeCells[c].map(p => p.y);
    board.appendChild(svgEl('rect', {
      x: Math.min(...xs) - S_INN / 2 - 1, y: Math.min(...ys) - S_INN / 2 - 1,
      width: Math.max(...xs) - Math.min(...xs) + S_INN + 2,
      height: Math.max(...ys) - Math.min(...ys) + S_INN + 2,
      fill: 'none', stroke: shade(HEX[c], 0.5), 'stroke-width': 2.5, rx: 3
    }));
  });

  // --- Folleto central "POLIANA" con marco de 4 colores + 2 dados ---
  const cd = CARD, t = 8;
  board.appendChild(svgEl('rect', { x: cd.x, y: cd.y, width: cd.w, height: cd.w, rx: 8, fill: '#fdfcf4', stroke: '#000', 'stroke-width': 1.5 }));
  board.appendChild(svgEl('rect', { x: cd.x, y: cd.y, width: cd.w, height: t, fill: HEX.amarillo }));         // borde superior
  board.appendChild(svgEl('rect', { x: cd.x, y: cd.y + cd.w - t, width: cd.w, height: t, fill: HEX.verde })); // inferior
  board.appendChild(svgEl('rect', { x: cd.x, y: cd.y, width: t, height: cd.w, fill: HEX.azul }));             // izquierdo
  board.appendChild(svgEl('rect', { x: cd.x + cd.w - t, y: cd.y, width: t, height: cd.w, fill: HEX.rojo }));  // derecho
  drawNum({ x: 300, y: 264 }, 'POLIANA', '#c0392b', 22);
  board.appendChild(svgEl('rect', { x: 256, y: 278, width: 88, height: 2.5, fill: '#cfcfcf' }));
  for (let k = 0; k < 2; k++) {
    // Grupo externo = posición fija; el interno (.dado-cara) es el que gira,
    // para que la animación CSS no pise el translate.
    const wrap = svgEl('g', { transform: `translate(${k === 0 ? 263 : 301},300)` });
    const f = svgEl('g', { class: 'dado-cara' });
    f.appendChild(svgEl('rect', { x: 0, y: 0, width: 36, height: 36, rx: 7, fill: '#fff', stroke: '#2b2118', 'stroke-width': 2 }));
    wrap.appendChild(f);
    board.appendChild(wrap);
    diceFaces.push(f);
  }

  // --- Marcadores de META (estacionamiento de fichas terminadas) ---
  COLORS.forEach(c => metaSlot[c].forEach(s => board.appendChild(svgEl('circle', {
    cx: s.x, cy: s.y, r: 6, fill: 'none', stroke: HEX[c], 'stroke-width': 2, opacity: .75
  }))));
}

function idxOf(t) { return parseInt(t.id.split('-')[1], 10); }

/** Reposiciona todas las fichas (CSS anima el desplazamiento). */
function updateTokens(g) {
  // Agrupar fichas que comparten casilla para separarlas visualmente.
  const groups = {};
  g.players.forEach(p => p.tokens.forEach(t => {
    let k = null;
    if (g.rules) k = huellaMX(t);
    else if (t.state === 'track') k = 'c' + trackCellOf(t);
    else if (t.state === 'corridor') k = 'k' + t.color + t.relPos;
    if (k) (groups[k] = groups[k] || []).push(t);
  }));
  const pat = [[0, 0], [-6, -6], [6, -6], [-6, 6]];
  const place = (base, t, key) => {
    const grp = groups[key];
    if (!grp || grp.length <= 1) return base;
    const o = pat[grp.indexOf(t) % 4];
    return { x: base.x + o[0], y: base.y + o[1] };
  };

  g.players.forEach(p => p.tokens.forEach(t => {
    let pos;
    if (g.rules) pos = place(posicionMX(t), t, huellaMX(t));
    else if (t.state === 'home') pos = homeSlot[t.color][idxOf(t)];
    else if (t.state === 'meta') pos = metaSlot[t.color][idxOf(t)];
    else if (t.state === 'track') pos = place(cellPos[trackCellOf(t)], t, 'c' + trackCellOf(t));
    else pos = place(corridorPos[t.color][t.relPos - PASILLO_INI], t, 'k' + t.color + t.relPos);
    tokenEls[t.id].setAttribute('transform', `translate(${pos.x},${pos.y})`);
  }));
}

const PIPS = {
  1: [[20, 20]],
  2: [[12, 12], [28, 28]],
  3: [[12, 12], [20, 20], [28, 28]],
  4: [[12, 12], [28, 12], [12, 28], [28, 28]],
  5: [[12, 12], [28, 12], [20, 20], [12, 28], [28, 28]],
  6: [[12, 12], [28, 12], [12, 20], [28, 20], [12, 28], [28, 28]]
};

function drawDie(faceEl, value) {
  // Quita pips anteriores (deja el rect base).
  [...faceEl.querySelectorAll('.pip')].forEach(p => p.remove());
  if (value < 1) return;
  const margen = faceEl.firstElementChild?.getAttribute('width') === '40' ? 0 : 2;
  for (const [px, py] of PIPS[value]) {
    faceEl.appendChild(svgEl('circle', { class: 'pip', cx: px - margen, cy: py - margen, r: 3.1, fill: '#30271c' }));
  }
}

// Animación de tiro (spec 001): caras aleatorias intermedias durante el giro
// y el valor real al caer. Es puro efecto visual: g.dice ya trae el resultado.
let diceTimers = [];
function updateDice(g, rolling) {
  if (rolling && !reducirMovimiento?.matches) {
    diceTimers.forEach(clearTimeout); diceTimers = [];
    diceFaces.forEach(f => f.classList.add('rodando'));
    [90, 200, 320].forEach(ms => diceTimers.push(setTimeout(() =>
      diceFaces.forEach(f => drawDie(f, 1 + Math.floor(Math.random() * 6))), ms)));
    diceTimers.push(setTimeout(() => {
      diceFaces.forEach((f, k) => { drawDie(f, g.dice[k]); f.classList.remove('rodando'); });
      updateDice._hasta = 0;
    }, 470));
    updateDice._hasta = Date.now() + 470;
  } else if (Date.now() >= (updateDice._hasta || 0)) {
    // No pisar una animación en curso (updateAll llega justo tras el tiro).
    diceFaces.forEach((f, k) => drawDie(f, g.dice[k]));
  }
  document.getElementById('dado-a').textContent = g.dice[0] || '–';
  document.getElementById('dado-b').textContent = g.dice[1] || '–';
}


/* ============================================================================
   3) CONTROLADOR — turnos, interacción humana e IA
   ========================================================================== */

let G = null;                                   // estado de juego actual
const view = { sel: { mode: 'single', dieIndex: 0 }, tokenId: null, bonus: null };
const SAVE_KEY = 'poleana_save_v4';
const SAVE_KEY_LEGACY = 'poleana_save_v3';
let turnoTimer = null;

function saveKey(g) { return g.rules ? SAVE_KEY : SAVE_KEY_LEGACY; }
function saveGame() { try { localStorage.setItem(saveKey(G), JSON.stringify(G)); } catch (e) {} }
function clearSave(g) { try { localStorage.removeItem(saveKey(g)); } catch (e) {} }
function loadSaved(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }

function programar(fn, ms) {
  clearTimeout(turnoTimer);
  const partida = G;
  turnoTimer = setTimeout(() => { if (G === partida) fn(); }, ms);
}

/* ---- Arranque ---- */
function startGame(opts) {
  G = createGame(opts);
  logMsg(G, '¡Comienza la partida! Suma 6 para sacar fichas.');
  if (G.rules) sortearInicio(G);
  saveGame();
  iniciarVista();
}
function resumeGame(state) { G = state; iniciarVista(); }

function iniciarVista() {
  diceTimers.forEach(clearTimeout);
  diceTimers = [];
  updateDice._hasta = 0;
  document.getElementById('pantalla-inicio').classList.add('oculto');
  document.getElementById('pantalla-juego').classList.remove('oculto');
  document.getElementById('overlay-ganador').classList.add('oculto');
  clearTimeout(turnoTimer);
  view.tokenId = null;
  view.bonus = null;
  view.sel = { mode: 'single', dieIndex: 0 };
  document.getElementById('variante-activa').textContent = G.rules ? REGLAS_MX[G.rules].nombre : 'Tablero anterior';
  buildBoard(G);
  updateAll();
  step();
}

/* ---- Refresco de la vista ---- */
function updateAll(rolling = false) {
  updateTokens(G);
  updateDice(G, rolling);
  updatePanel();
  updateHighlights();
  updateControls();
}

function updatePanel() {
  const c = current(G);
  const turno = document.querySelector('#turno-actual span');
  const etiquetaIA = c.isAI ? ` 🤖 ${AI_NOMBRE[c.aiDifficulty]} · ${AI_NOMBRE[c.aiProfile]}` : '';
  turno.textContent = NOMBRE_COLOR[c.color] + etiquetaIA;
  turno.style.background = HEX[c.color];
  turno.style.color = c.color === 'amarillo' ? '#241a10' : '#fff';

  const cont = document.getElementById('marcador-meta');
  cont.innerHTML = '';
  G.players.forEach(p => {
    const n = p.tokens.filter(t => t.state === 'meta').length;
    const fila = document.createElement('div');
    fila.className = 'fila-meta';
    fila.innerHTML =
      `<span class="punto" style="background:${HEX[p.color]}"></span>` +
      `<div class="barra"><i style="width:${(n / p.tokens.length) * 100}%;background:${HEX[p.color]}"></i></div>` +
      `<b>${n}/${p.tokens.length}</b>`;
    cont.appendChild(fila);
  });

  const log = document.getElementById('log');
  log.innerHTML = '';
  G.log.forEach(m => { const li = document.createElement('li'); li.textContent = m; log.appendChild(li); });
}

function updateControls() {
  const c = current(G);
  document.getElementById('btn-lanzar-flot').disabled = document.getElementById('btn-lanzar').disabled = !(G.phase === 'roll' && !c.isAI && !G.winner);

  // Chips de dados (solo turno humano en fase de mover).
  const zona = document.getElementById('zona-dados-chips');
  const acciones = document.getElementById('acciones-mx');
  zona.replaceChildren();
  acciones.replaceChildren();
  if (G.rules) {
    actualizarAccionesMX(G, !c.isAI);
  } else if (G.phase === 'move' && !c.isAI) {
    G.pendingDice.forEach((v, i) => {
      const b = document.createElement('button');
      b.className = 'chip-dado' + (view.sel.mode === 'single' && view.sel.dieIndex === i ? ' sel' : '');
      b.textContent = '🎲 ' + v;
      b.onclick = () => { view.sel = { mode: 'single', dieIndex: i }; updateHighlights(); updateControls(); };
      zona.appendChild(b);
    });
    if (G.pendingDice.length === 2) {
      const b = document.createElement('button');
      b.className = 'chip-dado combinar' + (view.sel.mode === 'combine' ? ' sel' : '');
      b.textContent = 'Sumar (' + (G.pendingDice[0] + G.pendingDice[1]) + ')';
      b.onclick = () => { view.sel = { mode: 'combine' }; updateHighlights(); updateControls(); };
      zona.appendChild(b);
    }
  }
  document.getElementById('jugadas').hidden = !zona.childElementCount && !acciones.childElementCount;
}

/** Resalta las fichas que el humano puede mover con la selección actual. */
function updateHighlights() {
  const movibles = new Set();
  const c = current(G);
  if (G.phase === 'move' && !c.isAI && !G.winner) {
    const moves = generateMoves(G);
    for (const m of moves) {
      if (G.rules) {
        if (m.kind !== 'police') movibles.add(m.tokenId);
        continue;
      }
      if (m.kind === 'takeout') {
        c.tokens.filter(t => t.state === 'home').forEach(t => movibles.add(t.id));
      } else if (view.sel.mode === 'combine') {
        if (m.combine) movibles.add(m.tokenId);
      } else {
        const v = G.pendingDice[view.sel.dieIndex];
        if (!m.combine && m.dice[0] === v) movibles.add(m.tokenId);
      }
    }
  }
  for (const id in tokenEls) {
    tokenEls[id].classList.toggle('movable', movibles.has(id));
    tokenEls[id].classList.toggle('elegida', G.rules && id === view.tokenId);
  }
}

function flash(msg) {
  const el = document.getElementById('mensaje-flash');
  el.textContent = msg;
  clearTimeout(flash._t);
  flash._t = setTimeout(() => { el.textContent = ''; }, 1600);
}

function actualizarAccionesMX(g, humanas) {
  const zona = document.getElementById('zona-dados-chips');
  const acciones = document.getElementById('acciones-mx');
  if (g.phase !== 'move' || !humanas) return;

  function boton(destino, etiqueta, alClick, clase = 'chip-dado') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = clase;
    b.textContent = etiqueta;
    b.onclick = alClick;
    destino.appendChild(b);
    return b;
  }

  const moves = generateMoves(g);
  if (g.bonus) {
    const texto = document.createElement('span');
    texto.className = 'saldo-bono';
    texto.textContent = `Bono · ${g.bonus} pasos disponibles`;
    zona.appendChild(texto);
  }

  const ids = [...new Set(moves.filter(m => m.kind !== 'police').map(m => m.tokenId))];
  if (!ids.includes(view.tokenId)) view.tokenId = null;
  for (const id of ids) {
    const t = byId(g, id);
    const label = t.state === 'home' ? 'Sacar de la celda' : `Ficha ${idxOf(t) + 1}`;
    const b = boton(zona, label, evento => {
      onTokenClick(id);
      if (evento.detail === 0) acciones.querySelector('select, [data-jugada-ficha]')?.focus();
    }, 'chip-dado' + (id === view.tokenId ? ' sel' : ''));
    b.setAttribute('aria-pressed', String(id === view.tokenId));
  }
  for (const move of moves.filter(m => m.kind === 'police')) {
    const t = byId(g, move.tokenId);
    boton(acciones, `Policía · ${NOMBRE_COLOR[t.color]} en ${nombreCasillaMX(t)} · ${move.dice.join('+')}`,
      () => realizarJugada(move), 'opcion-mx');
  }

  if (!view.tokenId && ids.length) {
    const ayuda = document.createElement('span');
    ayuda.className = 'ayuda-jugada';
    ayuda.textContent = 'Elige una ficha para ver sus jugadas.';
    acciones.appendChild(ayuda);
  }
  const opciones = moves.filter(m => m.kind !== 'police' && m.tokenId === view.tokenId);
  // Un bono grande puede ofrecer muchos destinos. Se elige la cantidad antes de la ruta.
  const bonos = opciones.filter(m => m.bonus);
  if (bonos.length) {
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Pasos de bono');
    const valores = [...new Set(bonos.map(m => m.bonus))];
    if (!valores.includes(view.bonus)) view.bonus = valores.at(-1);
    valores.forEach(n => select.add(new Option(`${n} ${n === 1 ? 'paso' : 'pasos'} de bono`, n)));
    select.value = view.bonus;
    select.onchange = () => {
      view.bonus = Number(select.value);
      updateControls();
      acciones.querySelector('select')?.focus({ preventScroll: true });
    };
    acciones.appendChild(select);
  }
  for (const move of opciones.filter(m => !m.bonus || m.bonus === view.bonus)) {
    const dest = { ...byId(g, move.tokenId), ...move.dest.pos };
    const label = [move.bonus ? 'Bono ' + move.bonus : move.dice.join('+'), nombreCasillaMX(dest)];
    if (move.dest.ruta) label.push(move.dest.ruta);
    if (move.segunda) label.push('torre');
    if (move.dest.corto) label.push('hasta el tope');
    if (move.dest.captures.length) label.push(move.policia ? 'captura policial' : 'captura');
    const opcion = boton(acciones, label.join(' · '), () => realizarJugada(move), 'opcion-mx');
    opcion.dataset.jugadaFicha = '';
  }

  if (g.rules === 'policias' && g.playedRoll && moves.length) {
    boton(acciones, 'Terminar tirada', finalizarTirada, 'btn-secundario');
  }
}

function nombreCasillaMX(t) {
  if (t.state === 'meta') return 'Meta';
  if (t.state === 'corridor') return 'Zigzag ' + (t.relPos - ESQUINA_PROPIA);
  const celda = perimetroMX(t.color, t.relPos);
  const color = NOMBRE_COLOR[LADOS_MX[Math.floor(celda / LADO_MX)]];
  if (t.state === 'safe') return `Refugio ${t.safeStep} (${color})`;
  const numero = VUELTA_MX[celda % LADO_MX];
  return `${numero || 'Salida'} (${color})`;
}

/* ---- Turnos humanos y de la IA ---- */
function onRoll() {
  if (G?.phase === 'roll' && !current(G).isAI) lanzarTirada();
}

function lanzarTirada() {
  const { penalty } = rollDice(G);
  if (G.rules) emitirEfecto(!penalty && G.dice[0] === G.dice[1] ? 'doble' : 'tirada');
  view.sel = { mode: 'single', dieIndex: 0 };
  view.tokenId = null;
  saveGame();
  updateAll(true);
  continuarTurno();
}

function onTokenClick(id) {
  if (G?.phase !== 'move' || current(G).isAI) return;
  const tok = byId(G, id);
  if (tok.color !== current(G).color) return;

  const moves = generateMoves(G);
  if (G.rules) {
    if (!moves.some(m => m.tokenId === id && m.kind !== 'police')) return;
    view.tokenId = id;
    updateControls();
    updateHighlights();
    return;
  }

  let chosen;
  if (tok.state === 'home') {
    const takeout = moves.find(m => m.kind === 'takeout');
    if (takeout) chosen = { ...takeout, tokenId: id };
  } else if (view.sel.mode === 'combine') {
    chosen = moves.find(m => m.tokenId === id && m.combine);
  } else {
    const v = G.pendingDice[view.sel.dieIndex];
    chosen = moves.find(m => m.tokenId === id && !m.combine && m.dice[0] === v);
  }
  if (!chosen) { flash('Movimiento no válido con ese dado.'); return; }
  realizarJugada(chosen);
}

function realizarJugada(move) {
  const previa = G.rules && byId(G, move.tokenId);
  const veniaEnRefugio = previa?.state === 'safe';
  const origen = G.rules && move.dest.captures.length && posicionMX(move.dest.captures[0]);
  applyMove(G, move);
  if (G.rules) animarJugadaMX(move, origen, veniaEnRefugio);
  view.tokenId = null;
  view.bonus = null;
  view.sel = { mode: 'single', dieIndex: 0 };
  saveGame();
  step();
}

function finalizarTirada() {
  endOfRoll(G);
  saveGame();
  step();
}

function continuarTurno() {
  const c = current(G);
  if (G.phase === 'gameover') { mostrarGanador(); return; }
  if (G.phase === 'roll') {
    if (c.isAI) programar(lanzarTirada, 650);
    return;
  }
  if (!generateMoves(G).length) {
    programar(finalizarTirada, 650);
  } else if (c.isAI) {
    programar(() => realizarJugada(aiChooseMove(G)), 650);
  }
}

function step() {
  updateAll();
  continuarTurno();
}

/* ---- Fin de partida ---- */
function mostrarGanador() {
  clearSave(G);
  const ov = document.getElementById('overlay-ganador');
  if (!ov.classList.contains('oculto')) return;
  ov.style.setProperty('--color-ganador', HEX[G.winner]);
  document.getElementById('texto-ganador').textContent = '¡Ganó ' + NOMBRE_COLOR[G.winner] + '!';
  if (G.rules) emitirEfecto('victoria');
  ov.classList.remove('oculto');
  document.getElementById('btn-revancha').focus();
}


/* ============================================================================
   PANTALLA INICIAL — armado del formulario
   ========================================================================== */

const inicio = {
  modo: 'hotseat',
  rules: 'policias',
  num: 2,
  // colores y tipo por slot; se reconstruye al cambiar modo/num
  config: []
};

// (Re)genera la config por defecto al cambiar modo o número de jugadores.
function rebuildConfig() {
  inicio.config = [];
  for (let i = 0; i < inicio.num; i++) {
    inicio.config.push({
      color: COLORS[i],
      isAI: inicio.modo === 'ai' && i > 0, // en modo IA: jugador 1 humano, resto IA
      dif: 'medio',
      prof: 'balanceado'
    });
  }
  renderFilas();
}

// Crea un <select> con opciones [valor, texto] y callback de cambio.
function mkSelect(pares, valorActual, onChange) {
  const sel = document.createElement('select');
  pares.forEach(([val, txt]) => {
    const op = document.createElement('option');
    op.value = val; op.textContent = txt;
    if (val === valorActual) op.selected = true;
    sel.appendChild(op);
  });
  sel.onchange = () => onChange(sel.value);
  return sel;
}

// Dibuja las filas a partir de inicio.config (sin reiniciar selecciones).
function renderFilas() {
  const cont = document.getElementById('lista-jugadores');
  cont.innerHTML = '';
  inicio.config.forEach((slot, i) => {
    const fila = document.createElement('div');
    fila.className = 'fila-jugador';

    const num = document.createElement('span');
    num.className = 'num-j';
    num.textContent = (i + 1) + '.';

    const muestra = document.createElement('span');
    muestra.className = 'muestra-color';
    muestra.style.background = HEX[slot.color];

    const selColor = mkSelect(COLORS.map(c => [c, NOMBRE_COLOR[c]]), slot.color, nuevo => {
      // Garantiza colores únicos: intercambia con quien ya lo tuviera.
      const otro = inicio.config.find((s, j) => j !== i && s.color === nuevo);
      if (otro) otro.color = slot.color;
      slot.color = nuevo;
      renderFilas();
    });

    fila.appendChild(num);
    fila.appendChild(muestra);
    fila.appendChild(selColor);

    if (inicio.modo === 'ai') {
      const selTipo = mkSelect([['human', 'Humano'], ['ai', 'Máquina (IA)']],
        slot.isAI ? 'ai' : 'human', v => { slot.isAI = v === 'ai'; renderFilas(); });
      fila.appendChild(selTipo);

      // Sólo las máquinas muestran dificultad y personalidad.
      if (slot.isAI) {
        fila.appendChild(mkSelect(
          [['facil', '🟢 Fácil'], ['medio', '🟡 Media'], ['dificil', '🔴 Difícil']],
          slot.dif, v => { slot.dif = v; }));
        fila.appendChild(mkSelect(
          [['balanceado', 'Balanceada'], ['agresivo', 'Agresiva'], ['defensivo', 'Defensiva'], ['rush', 'Rush']],
          slot.prof, v => { slot.prof = v; }));
      }
    }

    cont.appendChild(fila);
  });
}

function conectarGuia() {
  const guia = document.getElementById('guia-reglas');
  const selector = document.getElementById('mesa-guia');
  const opcionAnterior = selector.querySelector('option[value="anterior"]');
  const comun = document.getElementById('guia-mexicana');
  const casosPolicia = document.getElementById('guia-casos-policia');
  const variantes = guia.querySelectorAll('[data-guia-variante]');

  function mostrarMesa() {
    const mesa = selector.value;
    comun.hidden = mesa === 'anterior';
    casosPolicia.hidden = mesa !== 'policias';
    for (const variante of variantes) variante.hidden = variante.dataset.guiaVariante !== mesa;
  }

  selector.onchange = mostrarMesa;
  document.querySelectorAll('[data-abrir-guia]').forEach(boton => {
    boton.onclick = () => {
      const mesa = G ? G.rules || 'anterior' : inicio.rules;
      opcionAnterior.hidden = mesa !== 'anterior';
      selector.value = mesa;
      mostrarMesa();
      guia.showModal();
      clearTimeout(turnoTimer);
    };
  });
  guia.addEventListener('close', () => {
    if (G) continuarTurno();
  });
}

function wireInicio() {
  // El juego conserva el idioma de la ficha para las etiquetas de navegación.
  let idioma = 'es';
  try { if (localStorage.getItem('lang') === 'en') idioma = 'en'; } catch {}
  document.querySelectorAll('.i18n').forEach(elemento => {
    elemento.textContent = elemento.dataset[idioma];
    elemento.lang = idioma;
  });


  document.querySelectorAll('.btn-modo').forEach(b => b.onclick = () => {
    document.querySelectorAll('.btn-modo').forEach(x => x.classList.remove('activo'));
    b.classList.add('activo');
    inicio.modo = b.dataset.modo;
    rebuildConfig();
  });
  document.querySelectorAll('.btn-num').forEach(b => b.onclick = () => {
    document.querySelectorAll('.btn-num').forEach(x => x.classList.remove('activo'));
    b.classList.add('activo');
    inicio.num = parseInt(b.dataset.num, 10);
    rebuildConfig();
  });

  document.getElementById('btn-comenzar').onclick = () => {
    startGame({ rules: inicio.rules, mode: inicio.modo, players: inicio.config.map(s =>
      ({ color: s.color, isAI: s.isAI, aiDifficulty: s.dif, aiProfile: s.prof })) });
  };

  const selectorReglas = document.getElementById('reglas');
  const explicacion = document.getElementById('detalle-reglas');
  function mostrarReglas() {
    inicio.rules = selectorReglas.value;
    explicacion.textContent = inicio.rules === 'familiar' ?
      'Saca con 6, con 6+3 o con doble 6. Las cuatro fichas se completan al llegar al 7 del zigzag.' :
      'La policía captura desde el 3. Capturar con ficha da 20 pasos y salir del zigzag da 10.';
  }
  selectorReglas.onchange = mostrarReglas;
  mostrarReglas();
  conectarGuia();

  function actualizarContinuar() {
    const botones = [[SAVE_KEY, 'btn-continuar'], [SAVE_KEY_LEGACY, 'btn-continuar-anterior']];
    for (const [key, id] of botones) {
      const guardada = loadSaved(key);
      const boton = document.getElementById(id);
      boton.classList.toggle('oculto', !guardada || !!guardada.winner);
      boton.onclick = () => resumeGame(guardada);
    }
  }
  actualizarContinuar();

  document.getElementById('btn-lanzar').onclick = onRoll;
  // Botonera flotante (spec 001): mismos handlers que el panel lateral.
  document.getElementById('btn-lanzar-flot').onclick = onRoll;
  document.getElementById('btn-menu-flot').onclick = () => document.getElementById('btn-menu').click();
  document.getElementById('btn-menu').onclick = () => {
    document.getElementById('pantalla-juego').classList.add('oculto');
    document.getElementById('pantalla-inicio').classList.remove('oculto');
    clearTimeout(turnoTimer);
    G = null;
    actualizarContinuar();
    document.getElementById('btn-comenzar').focus();
  };
  document.getElementById('btn-revancha').onclick = () => {
    startGame({ rules: G.rules, mode: G.mode, players: G.players.map(p =>
      ({ color: p.color, isAI: p.isAI, aiDifficulty: p.aiDifficulty, aiProfile: p.aiProfile })) });
  };

  rebuildConfig();
}

document.addEventListener('DOMContentLoaded', wireInicio);
