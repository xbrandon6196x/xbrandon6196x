function identificarCarta({ id, nombre, tipo }) {
  return { id, nombre, tipo };
}

/** Conserva los identificadores de la jugada resuelta por el motor. */
export function resumirJugada({ jugadorBateaAhora, bateadorCard, pitcherCard, tacticaBat, tacticaPit, resultado, carreras }) {
  const carta = jugadorBateaAhora ? bateadorCard : pitcherCard;
  const tactica = jugadorBateaAhora ? tacticaBat : tacticaPit;
  return {
    carta: identificarCarta(carta),
    tactica: tactica ? identificarCarta(tactica) : null,
    resultado,
    carreras,
  };
}

export function resumirPartida(state, id, jugadas, fecha = Date.now()) {
  return {
    id, fecha, dificultad: state.dificultad, ganador: state.ganador,
    aFavor: state.carrerasJugador, enContra: state.carrerasCasa,
    desempate: state.desempate, jugadas: jugadas.slice(),
  };
}

function porFecha(a, b) {
  return a.fecha - b.fecha || a.id.localeCompare(b.id);
}

function porMarcador(a, b) {
  const diferenciaA = a.aFavor - a.enContra;
  const diferenciaB = b.aFavor - b.enContra;
  return diferenciaB - diferenciaA || b.aFavor - a.aFavor || porFecha(a, b);
}

function sumarCarta(tabla, carta, jugada) {
  if (!tabla.has(carta.id)) {
    tabla.set(carta.id, { ...carta, usos: 0, favorables: 0, hits: 0, jonrones: 0, outs: 0, permitidas: 0 });
  }
  const fila = tabla.get(carta.id);
  const out = jugada.resultado === "out";
  const alBate = jugada.carta.tipo === "bateador";
  fila.usos++;
  if (alBate ? !out : out) fila.favorables++;
  if (alBate && !out) fila.hits++;
  if (alBate && jugada.resultado === "jonron") fila.jonrones++;
  if (!alBate && out) fila.outs++;
  if (!alBate) fila.permitidas += jugada.carreras;
}

export function calcularEstadisticas(partidas, dificultad = "") {
  const historial = partidas.filter(p => !dificultad || p.dificultad === dificultad).sort(porFecha);
  const cartas = new Map();
  let victorias = 0, aFavor = 0, enContra = 0, mejorAnotacion = 0, racha = 0, mejorRacha = 0;
  for (const partida of historial) {
    if (partida.ganador === "jugador") {
      victorias++;
      racha++;
    } else {
      racha = 0;
    }
    mejorRacha = Math.max(mejorRacha, racha);
    aFavor += partida.aFavor;
    enContra += partida.enContra;
    mejorAnotacion = Math.max(mejorAnotacion, partida.aFavor);
    for (const jugada of partida.jugadas) {
      sumarCarta(cartas, jugada.carta, jugada);
      if (jugada.tactica) sumarCarta(cartas, jugada.tactica, jugada);
    }
  }
  const total = historial.length;
  return {
    total, victorias, derrotas: total - victorias,
    porcentaje: total ? victorias / total : 0,
    aFavor, enContra, mejorAnotacion, racha, mejorRacha,
    ranking: historial.slice().sort(porMarcador).slice(0, 10),
    historial: historial.reverse(),
    cartas: [...cartas.values()].sort((a, b) => b.usos - a.usos || b.favorables - a.favorables || a.nombre.localeCompare(b.nombre, "es")),
  };
}
