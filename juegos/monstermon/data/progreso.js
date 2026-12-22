import { productos } from "./tienda.js?v=20261222b";

const BASE = "monstermon";
const ALMACEN = "progreso";
const PERFIL = "perfil";
const PREFIJO_PARTIDA = "partida:";
const PARTIDA_EN_CURSO = "monstermon_card_game_partida_v1";
let conexion;

export function leerPartidaEnCurso() {
  try {
    const partida = JSON.parse(localStorage.getItem(PARTIDA_EN_CURSO));
    if (typeof partida?.id === "string" && Array.isArray(partida.jugadas) &&
        Array.isArray(partida.estado?.historial) && Array.isArray(partida.estado?.manoJugador) &&
        Array.isArray(partida.estado?.manoCasa) && !partida.estado.local) return partida;
  } catch { /* Se puede jugar si el almacenamiento no está disponible. */ }
  return null;
}

export function guardarPartidaEnCurso(partida) {
  try { localStorage.setItem(PARTIDA_EN_CURSO, JSON.stringify(partida)); }
  catch { /* El marcador y los resultados siguen funcionando en memoria. */ }
}

export function borrarPartidaEnCurso(id) {
  if (leerPartidaEnCurso()?.id !== id) return;
  try { localStorage.removeItem(PARTIDA_EN_CURSO); } catch {}
}

function perfilInicial() {
  let victorias = 0;
  try {
    const anterior = Number(localStorage.getItem("monstermon_victorias"));
    if (Number.isSafeInteger(anterior) && anterior >= 0) victorias = anterior;
  } catch { /* El juego sigue disponible sin almacenamiento. */ }
  return { victorias, fichas: 0, compras: [] };
}

function abrirBase() {
  if (conexion) return conexion;
  conexion = new Promise((resolve, reject) => {
    const apertura = indexedDB.open(BASE, 1);
    apertura.onupgradeneeded = () => apertura.result.createObjectStore(ALMACEN);
    apertura.onsuccess = () => resolve(apertura.result);
    apertura.onerror = () => reject(apertura.error);
    apertura.onblocked = () => reject(new Error("Almacenamiento ocupado"));
  }).catch(error => {
    conexion = null;
    throw error;
  });
  return conexion;
}

async function operar(modo, accion) {
  const base = await abrirBase();
  return new Promise((resolve, reject) => {
    const tx = base.transaction(ALMACEN, modo);
    const almacen = tx.objectStore(ALMACEN);
    const lectura = almacen.get(PERFIL);
    let resultado;
    lectura.onsuccess = () => accion(lectura.result ?? perfilInicial(), almacen, valor => {
      resultado = valor;
    });
    tx.oncomplete = () => resolve(resultado);
    tx.onabort = () => reject(tx.error ?? new Error("Operación cancelada"));
  });
}

export async function leerPerfil() {
  try {
    const perfil = await operar("readonly", (actual, _, finalizar) => finalizar(actual));
    return { ...perfil, disponible: true };
  } catch {
    return { ...perfilInicial(), disponible: false };
  }
}

export function registrarPartida(partida) {
  return operar("readwrite", (perfil, almacen, finalizar) => {
    const clave = PREFIJO_PARTIDA + partida.id;
    const consulta = almacen.get(clave);
    consulta.onsuccess = () => {
      const responder = ficha => finalizar({ ficha, perfil: { ...perfil, disponible: true } });
      if (consulta.result) {
        responder(false);
        return;
      }
      almacen.add(partida, clave);
      if (partida.ganador !== "jugador") {
        responder(false);
        return;
      }
      const claveVictoria = `victoria:${partida.id}`;
      const premio = almacen.get(claveVictoria);
      premio.onsuccess = () => {
        const nueva = !premio.result;
        if (nueva) {
          perfil.victorias++;
          perfil.fichas++;
          almacen.add(true, claveVictoria);
          almacen.put(perfil, PERFIL);
        }
        responder(nueva);
      };
    };
  });
}

export async function leerResultados() {
  try {
    return await operar("readonly", (perfil, almacen, finalizar) => {
      const rango = IDBKeyRange.bound(PREFIJO_PARTIDA, "partida;", false, true);
      const partidas = almacen.getAll(rango);
      partidas.onsuccess = () => finalizar({ partidas: partidas.result, victorias: perfil.victorias, disponible: true });
    });
  } catch {
    return { partidas: [], victorias: perfilInicial().victorias, disponible: false };
  }
}

export function comprarProducto(id) {
  const producto = productos.find(p => p.id === id);
  if (!producto) throw new Error("Producto desconocido");
  return operar("readwrite", (perfil, almacen, finalizar) => {
    let estado = "comprado";
    if (perfil.compras.includes(id)) estado = "adquirido";
    else if (perfil.fichas < producto.precio) estado = "saldo";
    else {
      perfil.fichas -= producto.precio;
      perfil.compras.push(id);
      almacen.put(perfil, PERFIL);
    }
    finalizar({ estado, perfil: { ...perfil, disponible: true } });
  });
}
