import { clonar, coleccion, mazoRecomendado } from "./cards.js";

const [kuri, muneco, roberto, senal, recta, zapatillas, guante] = [
  { id: "bat_19", tipo: "bateador", nombre: "Kuri al bate", swing: 8, velocidad: 2, sprite: "assets/monstermon/kuri_bateador.webp", lema: "Stitched Strikers" },
  { id: "bat_20", tipo: "bateador", nombre: "Muñeco al bate", swing: 6, velocidad: 4, sprite: "assets/monstermon/muneco_bateador.webp", lema: "Stitched Strikers" },
  { id: "bat_21", tipo: "bateador", nombre: "Roberto al bate", swing: 7, velocidad: 3, sprite: "assets/monstermon/roberto_bateador.webp", lema: "Stitched Strikers" },
  { id: "obj_09", tipo: "tactica", nombre: "Señal del Dugout", efecto: "swing", valor: 1, descripcion: "+1 Swing en este turno." },
  { id: "obj_10", tipo: "tactica", nombre: "Recta de Barrio", efecto: "pitch", valor: 1, descripcion: "+1 Pitch en este turno." },
  { id: "obj_11", tipo: "tactica", nombre: "Zapatillas de Pista", efecto: "velocidad", valor: 2, descripcion: "+2 Velocidad en este turno." },
  { id: "obj_12", tipo: "tactica", nombre: "Guante de Acero Negro", efecto: "fildeo", valor: 2, descripcion: "+2 Fildeo en este turno." },
];

export const productos = [
  { id: "kuri", tipo: "bateador", precio: 3, carta: kuri },
  { id: "muneco", tipo: "bateador", precio: 3, carta: muneco },
  { id: "roberto", tipo: "bateador", precio: 3, carta: roberto },
  { id: "senal", tipo: "tactica", precio: 2, carta: senal },
  { id: "recta", tipo: "tactica", precio: 2, carta: recta },
  {
    id: "bases", tipo: "mazo", precio: 5, carta: zapatillas, nombre: "Bases en movimiento",
    descripcion: "Más velocidad al bate. Incluye Zapatillas de Pista.",
    cambios: { bat_03: "bat_05", obj_02: "obj_11" },
  },
  {
    id: "muro", tipo: "mazo", precio: 5, carta: guante, nombre: "Muro del diamante",
    descripcion: "Da espacio a otra táctica de fildeo. Incluye Guante de Acero Negro.",
    cambios: { bat_09: "bat_11", obj_06: "obj_12" },
  },
];

export function cartasDisponibles(compras) {
  const nuevas = productos.filter(p => compras.includes(p.id)).map(p => p.carta);
  return [...coleccion, ...nuevas];
}

export function mazoTematico(producto) {
  return mazoRecomendado().map(carta => {
    const reemplazo = producto.cambios[carta.id];
    if (!reemplazo) return carta;
    const nueva = reemplazo === producto.carta.id
      ? producto.carta
      : coleccion.find(c => c.id === reemplazo);
    return clonar(nueva);
  });
}
