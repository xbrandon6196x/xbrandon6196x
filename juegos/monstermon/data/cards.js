// =============================================================================
//  CATÁLOGO DE CARTAS — Monstermon Baseball
// =============================================================================
//  DATOS PUROS. Aquí NO hay lógica de juego: solo la colección editable.
//
//  CÓMO EDITAR (esto es lo único que necesitas tocar para cambiar el juego):
//   - nombre   : el nombre visible de tu criatura Monstermon.
//   - swing    : fuerza de bateo (1–9).               [solo BATEADOR]
//   - velocidad: bases que corre al pegar hit (0–4).  [solo BATEADOR]
//   - pitch    : fuerza de lanzamiento (1–9).         [solo PITCHER]
//   - fildeo   : frena el avance del rival (0–4).     [solo PITCHER]
//   - sprite   : ruta a la imagen (PNG transparente o WebP/GIF animado).
//                Si la imagen falta, la UI dibuja un marco decó con la inicial.
//   - lema/descripcion: texto corto de sabor.
//
//  El arte completo de Stitched Strikers usa WebP para el navegador.
//  Las cartas con arte pendiente muestran su inicial.
// =============================================================================

// --- BATEADORES (18) ---------------------------------------------------------
export const bateadores = [
  { id: "bat_01", tipo: "bateador", nombre: "Hipodoge",      swing: 7, velocidad: 3, sprite: "mokepons_mokepon_hipodoge_attack.png", lema: "Salpica y batea." },
  { id: "bat_02", tipo: "bateador", nombre: "Capipepo",      swing: 8, velocidad: 1, sprite: "mokepons_mokepon_capipepo_attack.png", lema: "Tranquilo pero demoledor." },
  { id: "bat_03", tipo: "bateador", nombre: "Toro Latón",    swing: 9, velocidad: 0, sprite: "assets/monstermon/toro_laton.webp",     lema: "Pura fuerza de fundición." },
  { id: "bat_04", tipo: "bateador", nombre: "Brasa Decó",    swing: 6, velocidad: 2, sprite: "assets/monstermon/brasa_deco.webp",     lema: "Chispas en cada swing." },
  { id: "bat_05", tipo: "bateador", nombre: "Gárgola Jazz",  swing: 5, velocidad: 4, sprite: "assets/monstermon/gargola_jazz.webp",   lema: "Vuela entre las bases." },
  { id: "bat_06", tipo: "bateador", nombre: "Coloso Sepia",  swing: 8, velocidad: 1, sprite: "assets/monstermon/coloso_sepia.webp",   lema: "Imponente como el bronce." },
  { id: "bat_07", tipo: "bateador", nombre: "Liebre Vapor",  swing: 4, velocidad: 4, sprite: "assets/monstermon/liebre_vapor.webp",   lema: "Más rápida que el tren." },
  { id: "bat_08", tipo: "bateador", nombre: "Mecano",        swing: 7, velocidad: 2, sprite: "assets/monstermon/mecano.webp",         lema: "Engranajes bien aceitados." },
  { id: "bat_09", tipo: "bateador", nombre: "Pulga Dorada",  swing: 3, velocidad: 4, sprite: "assets/monstermon/pulga_dorada.webp",   lema: "Pequeña y veloz." },
  { id: "bat_10", tipo: "bateador", nombre: "Barón Bate",    swing: 9, velocidad: 1, sprite: "assets/monstermon/baron_bate.webp",     lema: "Aristócrata del jonrón." },
  { id: "bat_11", tipo: "bateador", nombre: "Duende Cobre",  swing: 6, velocidad: 3, sprite: "assets/monstermon/duende_cobre.webp",   lema: "Travieso y escurridizo." },
  { id: "bat_12", tipo: "bateador", nombre: "Titán Charol",  swing: 8, velocidad: 2, sprite: "assets/monstermon/titan_charol.webp",   lema: "Brillo y potencia." },
  { id: "bat_13", tipo: "bateador", nombre: "Rocky", swing: 9, velocidad: 1, sprite: "assets/monstermon/rocky.webp", arteCompleto: true, lema: "Stitched Strikers" },
  { id: "bat_14", tipo: "bateador", nombre: "Kenai", swing: 8, velocidad: 2, sprite: "assets/monstermon/kenai.webp", arteCompleto: true, lema: "Stitched Strikers" },
  { id: "bat_15", tipo: "bateador", nombre: "Voldy", swing: 8, velocidad: 2, sprite: "assets/monstermon/voldy.webp", arteCompleto: true, lema: "Stitched Strikers" },
  { id: "bat_16", tipo: "bateador", nombre: "Naranjo", swing: 7, velocidad: 3, sprite: "assets/monstermon/naranjo.webp", arteCompleto: true, lema: "Stitched Strikers" },
  { id: "bat_17", tipo: "bateador", nombre: "Manchas", swing: 7, velocidad: 3, sprite: "assets/monstermon/manchas.webp", arteCompleto: true, lema: "Stitched Strikers" },
  { id: "bat_18", tipo: "bateador", nombre: "Bebesuky", swing: 6, velocidad: 4, sprite: "assets/monstermon/bebesuky.webp", arteCompleto: true, lema: "Stitched Strikers" },
];

// --- PITCHERS (12) -----------------------------------------------------------
export const pitchers = [
  { id: "pit_01", tipo: "pitcher", nombre: "Ratigueya",        pitch: 7, fildeo: 3, sprite: "mokepons_mokepon_ratigueya_attack.png", lema: "Recta con cola." },
  { id: "pit_02", tipo: "pitcher", nombre: "Kuri",             pitch: 8, fildeo: 2, sprite: "assets/monstermon/kuri.webp",            arteCompleto: true, lema: "Stitched Strikers" },
  { id: "pit_03", tipo: "pitcher", nombre: "Sierpe Humo",      pitch: 9, fildeo: 0, sprite: "assets/monstermon/sierpe_humo.webp",     lema: "Veneno en la recta." },
  { id: "pit_04", tipo: "pitcher", nombre: "Cuervo Decó",      pitch: 6, fildeo: 3, sprite: "assets/monstermon/cuervo_deco.webp",     lema: "Sombras sobre el plato." },
  { id: "pit_05", tipo: "pitcher", nombre: "Muñeco",           pitch: 5, fildeo: 4, sprite: "assets/monstermon/muneco.webp",          arteCompleto: true, lema: "Stitched Strikers" },
  { id: "pit_06", tipo: "pitcher", nombre: "Golem Niebla",     pitch: 8, fildeo: 1, sprite: "assets/monstermon/golem_niebla.webp",    lema: "Muralla de vapor." },
  { id: "pit_07", tipo: "pitcher", nombre: "Avispa Vapor",     pitch: 7, fildeo: 2, sprite: "assets/monstermon/avispa_vapor.webp",    lema: "Zumbido imparable." },
  { id: "pit_08", tipo: "pitcher", nombre: "Quimera Sepia",    pitch: 9, fildeo: 1, sprite: "assets/monstermon/quimera_sepia.webp",   lema: "Tres cabezas, una bola." },
  { id: "pit_09", tipo: "pitcher", nombre: "Lince Engranaje",  pitch: 4, fildeo: 4, sprite: "assets/monstermon/lince_engranaje.webp", lema: "Reflejos mecánicos." },
  { id: "pit_10", tipo: "pitcher", nombre: "Roberto",          pitch: 6, fildeo: 3, sprite: "assets/monstermon/roberto.webp",         arteCompleto: true, lema: "Stitched Strikers" },
  { id: "pit_11", tipo: "pitcher", nombre: "Murciélago Jazz",  pitch: 7, fildeo: 2, sprite: "assets/monstermon/murcielago_jazz.webp", lema: "Lanza en la penumbra." },
  { id: "pit_12", tipo: "pitcher", nombre: "Esfinge Dorada",   pitch: 8, fildeo: 2, sprite: "assets/monstermon/esfinge_dorada.webp",  lema: "Enigma en el montículo." },
];

// --- TÁCTICAS / OBJETOS DE ÉPOCA (8) -----------------------------------------
//  efecto: "swing" | "velocidad" (aplican AL BATEAR)
//          "pitch" | "fildeo"    (aplican AL LANZAR)
//  valor : 2 (común) | 3 (potente). Puntual: un solo enfrentamiento.
export const tacticas = [
  { id: "obj_01", tipo: "tactica", nombre: "Elíxir de Vapor",      efecto: "swing",     valor: 2, sprite: "assets/objetos/elixir_vapor.webp",      descripcion: "+2 Swing en este turno." },
  { id: "obj_02", tipo: "tactica", nombre: "Engranaje de la Suerte", efecto: "swing",   valor: 3, sprite: "assets/objetos/engranaje_suerte.webp", descripcion: "+3 Swing en este turno." },
  { id: "obj_03", tipo: "tactica", nombre: "Patines de Latón",     efecto: "velocidad", valor: 2, sprite: "assets/objetos/patines_laton.webp",     descripcion: "+2 Velocidad en este turno." },
  { id: "obj_04", tipo: "tactica", nombre: "Resorte Saltarín",     efecto: "velocidad", valor: 3, sprite: "assets/objetos/resorte_saltarin.webp",  descripcion: "+3 Velocidad en este turno." },
  { id: "obj_05", tipo: "tactica", nombre: "Bola con Efecto",      efecto: "pitch",     valor: 2, sprite: "assets/objetos/bola_efecto.webp",      descripcion: "+2 Pitch en este turno." },
  { id: "obj_06", tipo: "tactica", nombre: "Recta de Vapor",       efecto: "pitch",     valor: 3, sprite: "assets/objetos/recta_vapor.webp",      descripcion: "+3 Pitch en este turno." },
  { id: "obj_07", tipo: "tactica", nombre: "Guante de Acero",      efecto: "fildeo",    valor: 2, sprite: "assets/objetos/guante_acero.webp",     descripcion: "+2 Fildeo en este turno." },
  { id: "obj_08", tipo: "tactica", nombre: "Coraza de Bronce",     efecto: "fildeo",    valor: 3, sprite: "assets/objetos/coraza_bronce.webp",    descripcion: "+3 Fildeo en este turno." },
];

// --- COLECCIÓN COMPLETA ------------------------------------------------------
//  TODAS las cartas están desbloqueadas desde el inicio. No hay progresión.
export const coleccion = [...bateadores, ...pitchers, ...tacticas];

// Conserva el orden de las cartas antes del barajado usado en la simulación.
const bateadoresMazoRapido = [
  "bat_16", "bat_15", "bat_03", "bat_04", "bat_18", "bat_06",
  "bat_07", "bat_08", "bat_09", "bat_13", "bat_17", "bat_14",
];

/**
 * Devuelve una copia (clones independientes) del mazo recomendado.
 * Mazo por defecto fijo: 12 bateadores + 12 pitchers + 8 tácticas = 32 cartas.
 * Clonamos para que jugador y Casa nunca compartan referencias de carta.
 */
export function mazoRecomendado() {
  return [...bateadoresMazoRapido.map(cartaPorId), ...pitchers, ...tacticas].map(clonar);
}

/** Busca una carta de la colección por id (útil para el Deck Builder). */
export function cartaPorId(id) {
  return coleccion.find((c) => c.id === id) || null;
}

/** Clon superficial: las cartas son objetos planos, basta con esto. */
export function clonar(carta) {
  return { ...carta };
}
