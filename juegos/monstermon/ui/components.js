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

/** Valor que va en la insignia circular de la esquina. */
function insigniaCarta(carta) {
  if (carta.tipo === "bateador") return String(carta.swing);
  if (carta.tipo === "pitcher") return String(carta.pitch);
  return "+" + carta.valor;
}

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

  // Arte con imagen + fallback (marco con la inicial si la imagen no carga).
  const fallback = el("div", { class: "carta__fallback visible", "aria-hidden": "true", text: inicial(carta) });
  const arte = el("div", { class: "carta__arte" }, [fallback]);
  if (carta.sprite && !carta.arteCompleto) {
    const img = el("img", { class: "carta__img", alt: "", loading: "lazy" });
    img.addEventListener("load", () => fallback.classList.remove("visible"), { once: true });
    img.addEventListener("error", () => img.remove(), { once: true });
    img.src = carta.sprite;
    arte.prepend(img);
  }

  const stats = el("div", { class: "carta__stats" },
    statsCarta(carta).map(([etq, val]) =>
      el("span", { class: "stat" }, [el("span", { class: "stat__etq", text: etq }), el("span", { class: "stat__val", text: String(val) })])
    )
  );

  const marco = el("div", { class: "carta__marco" }, [
    el("div", { class: "carta__rotulo", text: ROTULO_TIPO[carta.tipo] || carta.tipo }),
    el("div", { class: "carta__nombre", text: carta.nombre }),
    arte,
    stats,
    el("div", { class: "carta__lema", text: carta.lema || carta.descripcion || "" }),
  ]);

  // Insignia circular de esquina (estilo cartas de la referencia).
  const insignia = el("div", { class: "carta__insignia", "aria-hidden": "true", text: insigniaCarta(carta) });

  const props = { class: clases.join(" "), dataset: { id: carta.id, tipo: carta.tipo } };
  if (opts.seleccionable && !opts.deshabilitada) {
    props.role = "button";
    props.tabindex = "0";
    props["aria-pressed"] = opts.seleccionada ? "true" : "false";
    props.onclick = () => opts.onClick && opts.onClick(carta);
    props.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); opts.onClick && opts.onClick(carta); }
    };
  }

  const node = el("div", props, [insignia, marco]);

  // ARTE COMPLETO (mejora progresiva): la imagen YA es una carta entera (banner,
  // marco y nombre). Por defecto se muestra el marco CSS normal; SOLO si la
  // imagen carga bien la carta "sube" a arte completo (imagen a sangre + stats
  // superpuestos). Si la imagen falta, se queda el marco normal: nunca se rompe.
  if (carta.arteCompleto && carta.sprite) {
    const imgFull = el("img", { class: "carta__full", alt: "", decoding: "async", loading: opts.mini ? "lazy" : "eager" });
    const overlay = el("div", { class: "carta__stats-overlay", "aria-hidden": "true" },
      statsCarta(carta).map(([etq, val]) =>
        el("span", { class: "chip" }, [el("span", { class: "chip__etq", text: etq }), el("span", { class: "chip__val", text: String(val) })])
      )
    );
    imgFull.addEventListener("load", () => node.classList.add("carta--arte-completa"), { once: true });
    imgFull.addEventListener("error", () => { imgFull.remove(); overlay.remove(); }, { once: true });
    imgFull.src = carta.sprite;
    node.append(imgFull, overlay);
    if (imgFull.complete && imgFull.naturalWidth > 0) node.classList.add("carta--arte-completa");
  }
  return node;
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
 * Construye el diamante de bases. Ilumina la base ocupada y muestra la inicial
 * del corredor. `bases` es { primera, segunda, tercera } (objeto corredor o null).
 */
export function crearDiamante(bases) {
  const nodo = (clase, corredor, etiqueta) => {
    const ocupada = !!corredor;
    return el("div", {
      class: `base ${clase} ${ocupada ? "base--ocupada" : ""}`,
      "aria-label": `${etiqueta}: ${ocupada ? corredor.nombre : "vacía"}`,
      title: ocupada ? corredor.nombre : etiqueta,
    }, [el("span", { class: "base__marca", text: ocupada ? inicial(corredor) : "" })]);
  };
  const estado = [
    `Primera: ${bases.primera?.nombre ?? "vacía"}`,
    `Segunda: ${bases.segunda?.nombre ?? "vacía"}`,
    `Tercera: ${bases.tercera?.nombre ?? "vacía"}`,
  ].join(". ");
  return el("div", { class: "diamante", role: "img", "aria-label": estado }, [
    nodo("base--segunda", bases.segunda, "Segunda base"),
    nodo("base--tercera", bases.tercera, "Tercera base"),
    nodo("base--primera", bases.primera, "Primera base"),
    el("div", { class: "base base--home", "aria-hidden": "true" }, [el("span", { class: "base__marca", text: "H" })]),
  ]);
}
