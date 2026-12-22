import { clonar, coleccion, mazoRecomendado } from "./cards.js";

const [kuri, muneco, roberto, senal, recta, zapatillas, guante, moka, canela, nube, trebol] = [
  { id: "bat_19", tipo: "bateador", nombre: "Kuri al bate", swing: 8, velocidad: 2, sprite: "assets/monstermon/kuri_bateador.webp", lema: "Stitched Strikers" },
  { id: "bat_20", tipo: "bateador", nombre: "Muñeco al bate", swing: 6, velocidad: 4, sprite: "assets/monstermon/muneco_bateador.webp", lema: "Stitched Strikers" },
  { id: "bat_21", tipo: "bateador", nombre: "Roberto al bate", swing: 7, velocidad: 3, sprite: "assets/monstermon/roberto_bateador.webp", lema: "Stitched Strikers" },
  { id: "obj_09", tipo: "tactica", nombre: "Seña de Bateo", efecto: "swing", valor: 1, sprite: "assets/objetos/senal_dugout.webp", descripcion: "+1 Swing al bateador en este turno." },
  { id: "obj_10", tipo: "tactica", nombre: "Recta de Precisión", efecto: "pitch", valor: 1, sprite: "assets/objetos/recta_barrio.webp", descripcion: "+1 Pitch al lanzador en este turno." },
  { id: "obj_11", tipo: "tactica", nombre: "Spikes Ligeros", efecto: "velocidad", valor: 2, sprite: "assets/objetos/zapatillas_pista.webp", descripcion: "+2 Velocidad al bateador en este turno." },
  { id: "obj_12", tipo: "tactica", nombre: "Guante Blindado", efecto: "fildeo", valor: 2, sprite: "assets/objetos/guante_acero_negro.webp", descripcion: "+2 Fildeo al equipo que lanza en este turno." },
  { id: "bat_22", tipo: "bateador", nombre: "Moka Trueno", swing: 8, velocidad: 2, sprite: "assets/monstermon/moka.webp", lema: "Su bate hace temblar la tribuna." },
  { id: "bat_23", tipo: "bateador", nombre: "Canela Veloz", swing: 7, velocidad: 3, sprite: "assets/monstermon/canela.webp", lema: "Tras el hit, sale disparada a primera." },
  { id: "pit_13", tipo: "pitcher", nombre: "Nube Recta", pitch: 8, fildeo: 2, sprite: "assets/monstermon/nube.webp", lema: "Su recta cruza el plato en un suspiro." },
  { id: "pit_14", tipo: "pitcher", nombre: "Trébol de Oro", pitch: 6, fildeo: 3, sprite: "assets/monstermon/trebol.webp", lema: "Guante firme para frenar a los corredores." },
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
    descripcion: "Incluye Spikes Ligeros para darle más velocidad al bateador durante un turno.",
    cambios: { bat_03: "bat_05", obj_02: "obj_11" },
  },
  {
    id: "muro", tipo: "mazo", precio: 5, carta: guante, nombre: "Muro del diamante",
    descripcion: "Incluye Guante Blindado para reforzar el fildeo durante un turno.",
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
