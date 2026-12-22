import { clonar, coleccion, mazoRecomendado } from "./cards.js";

const [kuri, muneco, roberto, senal, recta, zapatillas, guante, moka, canela, nube, trebol] = [
  { id: "bat_19", tipo: "bateador", nombre: "Kuri al bate", swing: 8, velocidad: 2, sprite: "assets/monstermon/kuri_bateador.webp", lema: "Stitched Strikers" },
  { id: "bat_20", tipo: "bateador", nombre: "Muñeco al bate", swing: 6, velocidad: 4, sprite: "assets/monstermon/muneco_bateador.webp", lema: "Stitched Strikers" },
  { id: "bat_21", tipo: "bateador", nombre: "Roberto al bate", swing: 7, velocidad: 3, sprite: "assets/monstermon/roberto_bateador.webp", lema: "Stitched Strikers" },
  { id: "obj_09", tipo: "tactica", nombre: "Señal del Dugout", efecto: "swing", valor: 1, sprite: "assets/objetos/senal_dugout.webp", descripcion: "+1 Swing en este turno." },
  { id: "obj_10", tipo: "tactica", nombre: "Recta de Barrio", efecto: "pitch", valor: 1, sprite: "assets/objetos/recta_barrio.webp", descripcion: "+1 Pitch en este turno." },
  { id: "obj_11", tipo: "tactica", nombre: "Zapatillas de Pista", efecto: "velocidad", valor: 2, sprite: "assets/objetos/zapatillas_pista.webp", descripcion: "+2 Velocidad en este turno." },
  { id: "obj_12", tipo: "tactica", nombre: "Guante de Acero Negro", efecto: "fildeo", valor: 2, sprite: "assets/objetos/guante_acero_negro.webp", descripcion: "+2 Fildeo en este turno." },
  { id: "bat_22", tipo: "bateador", nombre: "Moka", swing: 8, velocidad: 2, sprite: "assets/monstermon/moka.webp", lema: "Al bate con orejas al viento." },
  { id: "bat_23", tipo: "bateador", nombre: "Canela", swing: 7, velocidad: 3, sprite: "assets/monstermon/canela.webp", lema: "Lista para correr las bases." },
  { id: "pit_13", tipo: "pitcher", nombre: "Nube", pitch: 8, fildeo: 2, sprite: "assets/monstermon/nube.webp", lema: "Una recta que corta el aire." },
  { id: "pit_14", tipo: "pitcher", nombre: "Trébol", pitch: 6, fildeo: 3, sprite: "assets/monstermon/trebol.webp", lema: "Un salto y la bola en el guante." },
];

export const productos = [
  { id: "kuri", tipo: "bateador", precio: 3, carta: kuri },
  { id: "muneco", tipo: "bateador", precio: 3, carta: muneco },
  { id: "roberto", tipo: "bateador", precio: 3, carta: roberto },
  { id: "moka", tipo: moka.tipo, precio: 3, carta: moka },
  { id: "canela", tipo: canela.tipo, precio: 3, carta: canela },
  { id: "nube", tipo: nube.tipo, precio: 3, carta: nube },
  { id: "trebol", tipo: trebol.tipo, precio: 3, carta: trebol },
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
