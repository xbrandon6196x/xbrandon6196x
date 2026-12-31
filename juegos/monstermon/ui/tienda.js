import { mazoTematico, productos } from "../data/tienda.js?v=estadio2";
import { botonAmpliar, crearCarta, el } from "./components.js?v=estadio2";

export function textoFichas(cantidad) {
  return `${cantidad} ${cantidad === 1 ? "ficha" : "fichas"}`;
}

function detalleCarta(carta) {
  if (carta.tipo === "bateador") return `Swing ${carta.swing} · Velocidad ${carta.velocidad}`;
  if (carta.tipo === "pitcher") return `Pitch ${carta.pitch} · Fildeo ${carta.fildeo}`;
  return carta.descripcion;
}

function mostrarProducto(panel, producto, perfil, comprar, usarMazo) {
  const { carta, precio, tipo } = producto;
  const adquirido = perfil.compras.includes(producto.id);
  const faltan = precio - perfil.fichas;
  const arte = el("div", { class: "tienda-arte" }, [crearCarta(carta), botonAmpliar(carta)]);
  const info = el("div", { class: "tienda-info" }, [
    el("h3", { text: producto.nombre || carta.nombre }),
    el("p", { text: producto.descripcion || detalleCarta(carta) }),
  ]);
  if (adquirido) {
    info.append(el("strong", { text: "En tu colección" }));
    if (tipo === "mazo") {
      info.append(el("button", { class: "btn", text: "Usar mazo", onclick: () => usarMazo(producto) }));
    }
  } else {
    info.append(el("button", {
      class: "btn comprar", text: `Comprar · ${textoFichas(precio)}`,
      disabled: faltan > 0 || !perfil.disponible ? "" : null,
      onclick: () => comprar(producto.id),
    }));
    if (faltan > 0) info.append(el("p", {
      class: "faltan", text: `Te ${faltan === 1 ? "falta" : "faltan"} ${textoFichas(faltan)}.`,
    }));
  }
  if (tipo === "mazo") {
    const nombres = mazoTematico(producto).map(c => c.nombre).join(", ");
    info.append(el("details", {}, [el("summary", { text: "Ver las 32 cartas" }), el("p", { text: nombres })]));
  }
  panel.replaceChildren(arte, info);
  panel.scrollTop = 0;
}

export function renderTienda(dom, perfil, comprar, usarMazo, filtro = "") {
  dom.saldo.textContent = textoFichas(perfil.fichas);
  const lista = productos.filter(p => !filtro || p.tipo === filtro);
  const anterior = dom.productos.querySelector('[aria-pressed="true"]')?.dataset.producto;
  const seleccionado = lista.find(p => p.id === anterior) || lista[0];

  function elegir(producto) {
    for (const fila of dom.productos.children) {
      fila.setAttribute("aria-pressed", fila.dataset.producto === producto.id);
    }
    mostrarProducto(dom.detalle, producto, perfil, comprar, usarMazo);
  }

  const filas = lista.map(producto => {
    const adquirido = perfil.compras.includes(producto.id);
    const titulo = producto.nombre || producto.carta.nombre;
    const coste = adquirido ? "En tu colección" : textoFichas(producto.precio);
    return el("button", {
      class: "tienda-fila", dataset: { producto: producto.id },
      "aria-label": `${titulo}, ${coste}`, "aria-controls": "tienda-detalle",
      onclick: () => elegir(producto),
    }, [
      el("img", { src: producto.carta.sprite, alt: "" }),
      el("span", { text: titulo }),
      el("span", { class: adquirido ? "adquirida" : "precio", text: adquirido ? "✓" : String(producto.precio) }),
    ]);
  });
  dom.productos.replaceChildren(...filas);
  elegir(seleccionado);
}
