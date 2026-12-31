// =============================================================================
//  COMPONENTES DE UI REUTILIZABLES (constructores de DOM)
// =============================================================================
//  Funciones "tontas": construyen elementos a partir de datos. No conocen el
//  estado de la partida ni mutan el motor. La lógica vive en app.js / engine.
// =============================================================================

/** Helper minimalista para crear elementos. */
export function el(tag, props = {}, hijos = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k === "html") node.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(node.dataset, v);
    else if (v !== null && v !== undefined) node.setAttribute(k, v);
  }
  for (const h of [].concat(hijos)) if (h) node.appendChild(typeof h === "string" ? document.createTextNode(h) : h);
  return node;
}

/** Inicial de una carta para el fallback decó. */
function inicial(carta) {
  return (carta.nombre || "?").trim().charAt(0).toUpperCase();
}

/** Rótulo de tipo mostrado en la cinta superior de la carta (estilo "BATTER"). */
export const ROTULO_TIPO = { bateador: "Bateador", pitcher: "Pitcher", tactica: "Táctica" };

export const ROTULO_RESULTADO = { hit: "HIT", out: "OUT", jonron: "HOME RUN" };

/** Texto de estadísticas según el tipo de carta. */
function statsCarta(carta) {
  if (carta.tipo === "bateador") {
    return [["SWING", carta.swing], ["VEL.", carta.velocidad]];
  }
  if (carta.tipo === "pitcher") {
    return [["PITCH", carta.pitch], ["FILDEO", carta.fildeo]];
  }
  return [[carta.efecto.toUpperCase(), "+" + carta.valor]];
}

/**
 * Construye el elemento visual de una carta.
 * @param carta  objeto de datos de la carta
 * @param opts   { seleccionable, seleccionada, deshabilitada, onClick, mini }
 */
export function crearCarta(carta, opts = {}) {
  const clases = ["carta", `carta--${carta.tipo}`];
  if (opts.seleccionada) clases.push("carta--seleccionada");
  if (opts.deshabilitada) clases.push("carta--deshabilitada");
  if (opts.mini) clases.push("carta--mini");

  const tipo = ROTULO_TIPO[carta.tipo];
  const ilustracion = el("div", { class: "carta__frente", "aria-hidden": "true" });
  const imagen = el("img", {
    class: "carta__img", alt: "", decoding: "async", loading: opts.mini ? "lazy" : "eager",
  });
  const nombre = el("div", { class: "carta__nombre", text: carta.nombre });
  const rotulo = el("div", { class: "carta__rotulo", text: tipo });
  const retrato = el("div", { class: "carta__retrato" });
  if (carta.arteCompleto) imagen.dataset.retrato = carta.id;
  else if (carta.sprite && carta.tipo !== "tactica") {
    // Extiende el fondo de los retratos cuadrados sin estirar al personaje.
    const fondo = imagen.cloneNode(false);
    fondo.className = "carta__fondo";
    fondo.src = carta.sprite;
    retrato.append(fondo);
  }
  retrato.append(imagen);
  ilustracion.append(rotulo, retrato, nombre);
  const mostrarInicial = () => { retrato.textContent = inicial(carta); };
  imagen.addEventListener("error", mostrarInicial, { once: true });
  if (carta.sprite) imagen.src = carta.sprite;
  else mostrarInicial();

  const stats = el("div", { class: "carta__stats" },
    statsCarta(carta).map(([etq, val]) =>
      el("span", { class: "stat" }, [el("span", { class: "stat__etq", text: etq }), el("span", { class: "stat__val", text: String(val) })])
    )
  );

  const valores = statsCarta(carta).map(([etq, val]) => `${etq} ${val}`).join(", ");
  const props = {
    class: clases.join(" "), dataset: { id: carta.id, tipo: carta.tipo },
    "aria-label": `${carta.nombre}, ${tipo}, ${valores}`,
  };
  if (opts.seleccionable && !opts.deshabilitada) {
    props.role = "button";
    props.tabindex = "0";
    props["aria-pressed"] = opts.seleccionada ? "true" : "false";
    props.onclick = () => opts.onClick && opts.onClick(carta);
    props.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); opts.onClick && opts.onClick(carta); }
    };
  }

  return el("div", props, [ilustracion, stats]);
}

/** Ver la ilustración y su descripción sin seleccionar ni comprar la carta. */
export function botonAmpliar(carta) {
  return el("button", {
    class: "ampliar", type: "button", text: "Ampliar",
    "aria-label": `Ampliar ${carta.nombre}`, "aria-haspopup": "dialog",
    onclick: () => {
      const dialogo = document.getElementById("vista-carta");
      dialogo.querySelector("h2").textContent = carta.nombre;
      dialogo.querySelector("p").textContent = carta.descripcion || carta.lema;
      dialogo.querySelector(".vista-arte").replaceChildren(crearCarta(carta));
      dialogo.showModal();
    },
  });
}

/** Carta "dorso" (boca abajo) para la Casa antes de revelar (emblema de bates cruzados). */
export function crearDorso(etiqueta = "Carta de La Casa") {
  const emblema = el("div", { class: "dorso__emblema" }, [
    el("span", { class: "dorso__bate dorso__bate--a" }),
    el("span", { class: "dorso__bate dorso__bate--b" }),
    el("span", { class: "dorso__bola" }),
  ]);
  return el("div", { class: "carta carta--dorso", "aria-label": etiqueta }, [
    el("div", { class: "carta__marco" }, [emblema]),
  ]);
}

/**
 * Medallones de los corredores sobre el diamante. `bases` es { primera, segunda, tercera } (objeto corredor o null).
 */
export function crearDiamante(bases) {
  const nodo = (clase, corredor, etiqueta, numero) => {
    const ocupada = !!corredor;
    return el("div", {
      class: `base ${clase} ${ocupada ? "base--ocupada" : ""}`,
      "aria-label": `${etiqueta}: ${ocupada ? corredor.nombre : "vacía"}`,
      title: ocupada ? corredor.nombre : etiqueta,
    }, [el("span", { class: "base__marca", text: numero }), ocupada && crearFicha(corredor)]);

  };
  const estado = [
    `Primera: ${bases.primera?.nombre ?? "vacía"}`,
    `Segunda: ${bases.segunda?.nombre ?? "vacía"}`,
    `Tercera: ${bases.tercera?.nombre ?? "vacía"}`,
  ].join(". ");
  return el("div", { class: "diamante", role: "img", "aria-label": estado }, [
    nodo("base--segunda", bases.segunda, "Segunda base", "2"),
    nodo("base--tercera", bases.tercera, "Tercera base", "3"),
    nodo("base--primera", bases.primera, "Primera base", "1"),
    el("div", { class: "base base--home", "aria-hidden": "true" }, [el("span", { class: "base__marca", text: "M" })]),
  ]);
}

export function crearFicha(carta) {
  const ficha = el("span", { class: "ficha-corredor", "aria-hidden": "true", text: inicial(carta) });
  if (carta.sprite) {
    const imagen = el("img", { src: carta.sprite, alt: "", onerror: e => e.target.remove() });
    if (carta.arteCompleto) imagen.dataset.retrato = carta.id;
    ficha.append(imagen);
  }
  return ficha;
}
