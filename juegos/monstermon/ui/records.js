import { calcularEstadisticas } from "../data/estadisticas.js?v=estadio2";
import { leerResultados } from "../data/progreso.js?v=estadio2";
import { productos } from "../data/tienda.js?v=estadio2";
import { el, ROTULO_TIPO } from "./components.js?v=estadio2";
import { mostrarPantalla } from "./screens.js?v=estadio2";

const DIFICULTADES = { facil: "Fácil", normal: "Normal", dificil: "Difícil" };
const POR_PAGINA = 12;
const porcentaje = new Intl.NumberFormat("es-MX", { style: "percent", maximumFractionDigits: 1 });
const fechaLocal = new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short" });
const nombresTienda = new Map(productos.map(({ carta }) => [carta.id, carta.nombre]));

const marcador = p => `${p.aFavor}–${p.enContra}`;
const diferencia = p => {
  const valor = p.aFavor - p.enContra;
  return valor > 0 ? `+${valor}` : String(valor);
};

function fila(primera, ...valores) {
  return el("tr", {}, [
    el("th", { scope: "row", text: String(primera) }),
    ...valores.map(valor => el("td", { text: String(valor) })),
  ]);
}

function pintarResumen(contenedor, datos) {
  const items = [
    ["Partidas", datos.total], ["Victorias", datos.victorias], ["Derrotas", datos.derrotas],
    ["% de victorias", porcentaje.format(datos.porcentaje)],
    ["Carreras a favor", datos.aFavor], ["Carreras en contra", datos.enContra],
    ["Mejor anotación", datos.mejorAnotacion],
    ["Racha actual", datos.racha], ["Mejor racha", datos.mejorRacha],
  ];
  contenedor.replaceChildren(...items.map(([nombre, valor]) =>
    el("div", {}, [el("dt", { text: nombre }), el("dd", { text: String(valor) })]),
  ));
}

function pintarCartas(contenedor, cartas, tipo) {
  const visibles = cartas.filter(carta => !tipo || carta.tipo === tipo);
  if (!visibles.length) {
    contenedor.replaceChildren(el("tr", {}, [el("td", { colspan: 4, text: "Todavía no has usado cartas de este tipo." })]));
    return;
  }
  contenedor.replaceChildren(...visibles.map(carta => {
    const detalle = {
      bateador: `${carta.hits} hits · ${carta.jonrones} ${carta.jonrones === 1 ? "home run" : "home runs"}`,
      pitcher: `${carta.outs} outs · ${carta.permitidas} carreras permitidas`,
      tactica: "—",
    }[carta.tipo];
    return fila(`${nombresTienda.get(carta.id) ?? carta.nombre} · ${ROTULO_TIPO[carta.tipo]}`, carta.usos, carta.favorables, detalle);
  }));
}

export function initRecords() {
  const $ = id => document.getElementById(`records-${id}`);
  let disparador;
  let visita = 0;
  let partidas = [];
  let datos;
  let visibles = POR_PAGINA;

  function pintarHistorial() {
    $("historial").replaceChildren(...datos.historial.slice(0, visibles).map(partida => {
      const resultado = partida.ganador === "jugador" ? "Victoria" : "Derrota";
      const label = partida.desempate ? `${resultado} en desempate` : resultado;
      return fila(fechaLocal.format(partida.fecha), label, marcador(partida), DIFICULTADES[partida.dificultad]);
    }));
    $("mas").hidden = visibles >= datos.total;
  }

  function pintar() {
    datos = calcularEstadisticas(partidas, $("dificultad").value);
    $("datos").hidden = datos.total === 0;
    $("estado").textContent = datos.total === 0 ? "Todavía no hay partidas completas para esta selección." : "";
    if (!datos.total) return;
    pintarResumen($("resumen"), datos);
    $("ranking").replaceChildren(...datos.ranking.map((partida, i) =>
      fila(i + 1, marcador(partida), diferencia(partida), DIFICULTADES[partida.dificultad]),
    ));
    pintarHistorial();
    pintarCartas($("cartas"), datos.cartas, $("tipo").value);
  }

  async function abrir(boton) {
    disparador = boton;
    const id = ++visita;
    $("estado").textContent = "Cargando resultados…";
    $("anteriores").hidden = true;
    $("datos").hidden = true;
    $("dificultad").disabled = true;
    mostrarPantalla("records");
    $("titulo").focus();

    const local = await leerResultados();
    if (visita !== id) return;
    if (!local.disponible) {
      $("estado").textContent = "El navegador no permite leer los resultados guardados.";
      return;
    }
    partidas = local.partidas;
    visibles = POR_PAGINA;
    $("dificultad").disabled = false;
    const previas = local.victorias - partidas.filter(p => p.ganador === "jugador").length;
    if (previas > 0) {
      $("anteriores").textContent = previas === 1
        ? "1 victoria anterior sin detalle de partida."
        : `${previas} victorias anteriores sin detalle de partida.`;
      $("anteriores").hidden = false;
    }
    pintar();
  }

  for (const boton of document.querySelectorAll("[data-records]")) {
    boton.addEventListener("click", () => abrir(boton));
  }
  $("volver").addEventListener("click", () => {
    visita++;
    mostrarPantalla(disparador.dataset.records);
    disparador.focus();
  });
  $("dificultad").addEventListener("change", () => {
    visibles = POR_PAGINA;
    pintar();
  });
  $("tipo").addEventListener("change", () => pintarCartas($("cartas"), datos.cartas, $("tipo").value));
  $("mas").addEventListener("click", () => {
    visibles += POR_PAGINA;
    pintarHistorial();
    if ($("mas").hidden) $("historial").closest(".records-tabla").focus();
  });
}
