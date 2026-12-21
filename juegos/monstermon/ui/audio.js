const PREFERENCIA = "monstermon_sonido";
const PARTITURA = new URL("../assets/audio/luces-del-diamante.wav", import.meta.url).href;
const EFECTOS = {
  hit: [[294, 0, .08, "triangle"], [440, .045, .15, "sine"]],
  out: [[185, 0, .12, "triangle"], [130, .08, .15, "sine"]],
  jonron: [[262, 0, .18, "triangle"], [330, .09, .19, "triangle"], [392, .18, .28, "triangle"], [523, .24, .28, "sine"]],
  volado: [[880, 0, .07, "sine"], [1175, .08, .10, "sine"]],
};

let activo = false;
let musica;
let contexto;
let salida;

function iniciarMusica() {
  if (!activo || document.hidden) return;
  if (!musica) {
    musica = new Audio(PARTITURA);
    musica.loop = true;
    musica.volume = .30;
  }
  if (musica.paused) musica.play().catch(() => {});
}

function prepararEfectos() {
  if (!activo || document.hidden) return;
  try {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!contexto && AudioContext) {
      contexto = new AudioContext();
      salida = contexto.createGain();
      salida.connect(contexto.destination);
    }
    if (!contexto) return;
    salida.gain.value = .55;
    if (contexto.state === "suspended") contexto.resume().catch(() => {});
  } catch { /* El audio es opcional para jugar. */ }
}

function aplicarSonido() {
  if (activo && !document.hidden) {
    iniciarMusica();
    prepararEfectos();
  } else {
    musica?.pause();
    if (salida) salida.gain.value = 0;
  }
}

export function initAudio() {
  const botones = [...document.querySelectorAll("[data-sonido]")];
  try { activo = localStorage.getItem(PREFERENCIA) === "1"; }
  catch { /* La preferencia vale solo para esta visita. */ }

  function pintarPreferencia() {
    for (const boton of botones) {
      boton.setAttribute("aria-pressed", String(activo));
      boton.textContent = activo ? "Sonido: sí" : "Sonido: no";
    }
  }
  pintarPreferencia();
  for (const boton of botones) {
    boton.addEventListener("click", () => {
      activo = !activo;
      try { localStorage.setItem(PREFERENCIA, activo ? "1" : "0"); }
      catch { /* La preferencia vale solo para esta visita. */ }
      pintarPreferencia();
      aplicarSonido();
    });
  }
  // El navegador puede exigir un gesto nuevo al abrir otra visita.
  document.addEventListener("click", aplicarSonido);
  document.addEventListener("visibilitychange", aplicarSonido);
}

export function reproducirTurno(resultado, volado) {
  if (!activo || document.hidden || contexto?.state !== "running") return;
  const inicio = contexto.currentTime + .01;
  const notas = volado ? EFECTOS.volado : (EFECTOS[resultado] ?? []);
  for (const [frecuencia, retraso, duracion, tipo] of notas) {
    const tono = contexto.createOscillator();
    const envolvente = contexto.createGain();
    const cuando = inicio + retraso;
    tono.type = tipo;
    tono.frequency.value = frecuencia;
    envolvente.gain.setValueAtTime(.001, cuando);
    envolvente.gain.exponentialRampToValueAtTime(.16, cuando + .012);
    envolvente.gain.exponentialRampToValueAtTime(.001, cuando + duracion);
    tono.connect(envolvente).connect(salida);
    tono.start(cuando);
    tono.stop(cuando + duracion + .02);
    tono.onended = () => { tono.disconnect(); envolvente.disconnect(); };
  }
}
