import { mazoTematico, productos } from "../data/tienda.js?v=20261222b";
import { crearCarta, el } from "./components.js?v=20261221";

export function textoFichas(cantidad) {
  return `${cantidad} ${cantidad === 1 ? "ficha" : "fichas"}`;
}

function detalleCarta(carta) {
  if (carta.tipo === "bateador") return `Swing ${carta.swing} · Velocidad ${carta.velocidad}`;
  if (carta.tipo === "pitcher") return `Pitch ${carta.pitch} · Fildeo ${carta.fildeo}`;
  return carta.descripcion;
}

export function renderTienda(dom, perfil, comprar, usarMazo, filtro = "") {
  dom.saldo.textContent = textoFichas(perfil.fichas);
  const tarjetas = productos.filter(p => !filtro || p.tipo === filtro).map(producto => {
    const { carta, precio, tipo } = producto;
    const adquirido = perfil.compras.includes(producto.id);
    const faltan = precio - perfil.fichas;
    const detalle = el("div");
    if (tipo === "mazo") {
      const nombres = mazoTematico(producto).map(c => c.nombre).join(", ");
      detalle.append(
        el("h3", { text: producto.nombre }),
        el("p", { text: producto.descripcion }),
        el("details", {}, [el("summary", { text: "Ver las 32 cartas" }), el("p", { text: nombres })]),
      );
    } else {
      detalle.append(
        el("h3", { text: carta.nombre }),
        el("p", { text: detalleCarta(carta) }),
      );
    }
    if (adquirido && tipo === "mazo") {
      detalle.append(el("button", { class: "btn", type: "button", text: "Usar mazo", onclick: () => usarMazo(producto) }));
    } else if (adquirido) {
      detalle.append(el("p", { text: "En tu colección" }));
    } else {
      detalle.append(el("button", {
        class: "btn btn--principal", type: "button", text: `Comprar · ${textoFichas(precio)}`,
        disabled: faltan > 0 || !perfil.disponible ? "" : null,
        onclick: () => comprar(producto.id),
      }));
      if (faltan > 0) detalle.append(el("p", { text: `Te faltan ${textoFichas(faltan)}.` }));
    }
    return el("article", { class: "tienda-producto", tabindex: "-1", dataset: { producto: producto.id } }, [crearCarta(carta, { mini: true }), detalle]);
  });
  dom.productos.replaceChildren(...tarjetas);
}
