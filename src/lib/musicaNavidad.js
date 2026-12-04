// «Jingle Bells» (James Lord Pierpont, 1857; dominio publico) tocado con
// campanitas sinteticas del propio navegador (Web Audio): no hay archivo de
// audio que descargar ni grabacion con derechos.
//
// Suena sola al entrar (tocarAlEntrar): lo pidio el dueño. Los navegadores
// no dejan que una pagina suene antes de que la persona la toque, asi que si
// lo bloquean arranca con el primer clic o tecla (escribir el correo, por
// ejemplo). Suena en el inicio de sesion y mientras carga; al abrir el
// programa se apaga sola (apagarAlAbrirPrograma).

// Mayusculas: octava aguda (C5-A5). Minusculas: las tres de abajo que usa la
// estrofa (G4, A4, B4). Cg y Gg: el bajo.
export const NOTAS = {
  C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99, A: 880.0,
  g: 392.0, a: 440.0, b: 493.88,
  Cg: 261.63, Gg: 196.0,
};

// [nota, tiempos]. La estrofa («Dashing through the snow…») y despues el
// estribillo dos veces, con su final distinto.
const ESTROFA = [
  ["g", 1], ["E", 1], ["D", 1], ["C", 1], ["g", 3], ["g", 0.5], ["g", 0.5],
  ["g", 1], ["E", 1], ["D", 1], ["C", 1], ["a", 4],
  ["a", 1], ["F", 1], ["E", 1], ["D", 1], ["b", 4],
  ["G", 1], ["G", 1], ["F", 1], ["D", 1], ["E", 4],
  ["g", 1], ["E", 1], ["D", 1], ["C", 1], ["g", 4],
  ["g", 1], ["E", 1], ["D", 1], ["C", 1], ["a", 3], ["a", 1],
  ["a", 1], ["F", 1], ["E", 1], ["D", 1], ["G", 1], ["G", 1], ["G", 1], ["G", 1],
  ["A", 1], ["G", 1], ["F", 1], ["D", 1], ["C", 4],
];
const ESTRIBILLO = [
  ["E", 1], ["E", 1], ["E", 2], ["E", 1], ["E", 1], ["E", 2],
  ["E", 1], ["G", 1], ["C", 1.5], ["D", 0.5], ["E", 4],
  ["F", 1], ["F", 1], ["F", 1.5], ["F", 0.5], ["F", 1], ["E", 1], ["E", 1], ["E", 0.5], ["E", 0.5],
];
export const MELODIA = [
  ...ESTROFA,
  ...ESTRIBILLO, ["E", 1], ["D", 1], ["D", 1], ["E", 1], ["D", 2], ["G", 2],
  ...ESTRIBILLO, ["G", 1], ["G", 1], ["F", 1], ["D", 1], ["C", 4],
];

const TIEMPO = 0.27; // segundos por tiempo: alegre sin atropellarse

/** Duracion de una vuelta de la melodia, en segundos. */
export const duracionMelodia = () => MELODIA.reduce((s, [, t]) => s + t, 0) * TIEMPO;

let ctx = null;
let maestro = null;
let siguiente = null;
let sonando = false;
const oyentes = new Set();
const avisar = () => oyentes.forEach((fn) => fn(sonando));

export const estaSonando = () => sonando;
export function alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }

// Una campanita: la nota y sus armonicos, con golpe rapido y cola larga.
function campanita(f, en, dur) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, en);
  env.gain.exponentialRampToValueAtTime(0.32, en + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, en + Math.max(0.5, dur * 1.6));
  env.connect(maestro);
  [[1, 1], [2, 0.35], [3, 0.12], [4.2, 0.06]].forEach(([mult, vol]) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = f * mult;
    g.gain.value = vol;
    o.connect(g).connect(env);
    o.start(en);
    o.stop(en + Math.max(0.6, dur * 1.7));
  });
}

function programarVuelta(desde) {
  let t = desde;
  MELODIA.forEach(([nota, tiempos], i) => {
    campanita(NOTAS[nota], t, tiempos * TIEMPO);
    // Un bajo suave en el primer tiempo de cada compas (cada 4 tiempos).
    if (i % 4 === 0) campanita(i % 8 === 0 ? NOTAS.Cg : NOTAS.Gg, t, 0.5);
    t += tiempos * TIEMPO;
  });
  return t;
}

export async function tocarMusica() {
  if (sonando) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  // Se marca antes de esperar a resume(): si en ese intervalo llega otro
  // toque (el boton y el arranque automatico a la vez) no se abre un segundo
  // contexto sonando encima.
  sonando = true;
  const propio = new Ctx();
  ctx = propio;
  maestro = ctx.createGain();
  maestro.gain.value = 0.35;
  maestro.connect(ctx.destination);
  avisar();
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  if (!sonando || ctx !== propio) return; // la apagaron mientras arrancaba
  const vuelta = () => {
    if (!sonando || !ctx) return;
    const fin = programarVuelta(ctx.currentTime + 0.08);
    // Medio segundo de respiro entre vueltas.
    siguiente = setTimeout(vuelta, (fin - ctx.currentTime + 0.5) * 1000);
  };
  vuelta();
}

export function pararMusica() {
  if (!sonando) return;
  sonando = false;
  clearTimeout(siguiente);
  const c = ctx;
  ctx = null;
  if (maestro && c) {
    maestro.gain.setTargetAtTime(0.0001, c.currentTime, 0.08);
    setTimeout(() => c.close().catch(() => {}), 400);
  }
  maestro = null;
  avisar();
}

export const alternarMusica = () => (sonando ? pararMusica() : tocarMusica());

// Una sola vez por carga de la pagina: volver al inicio no la vuelve a
// prender si alguien ya la apago.
let pedidaAlEntrar = false;
// Si el navegador no la dejo sonar, queda esperando el primer clic o tecla.
let cancelarEspera = () => {};

/**
 * Ya cargo el programa: la musica de la entrada se apaga, y si seguia
 * esperando el primer clic para arrancar, ya no arranca.
 */
export function apagarAlAbrirPrograma() {
  cancelarEspera();
  pararMusica();
}

/**
 * Prende la musica al entrar. Si el navegador deja sonar sin tocar nada,
 * suena ya; si no, con el primer clic o tecla en cualquier parte. Un toque
 * sobre el propio boton de musica no cuenta: ese boton ya hace lo suyo.
 */
export function tocarAlEntrar() {
  if (pedidaAlEntrar || typeof window === "undefined") return;
  pedidaAlEntrar = true;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;

  // Solo eventos que el navegador cuenta como «la persona toco la pagina»:
  // touchstart no lo es, y gastaba el intento sin poder sonar.
  const eventos = ["pointerdown", "keydown"];
  // { capture: true } y no `true` a secas: Node (las pruebas) no reconoce el
  // booleano al quitar, y la escucha se quedaba puesta.
  const fase = { capture: true };
  const quitar = () => eventos.forEach((e) => window.removeEventListener(e, arrancar, fase));
  function arrancar(evento) {
    quitar();
    if (evento?.target?.closest?.("[data-musica-navidad]")) return;
    tocarMusica();
  }

  // ¿Deja el navegador sonar ya? Un contexto de prueba lo dice sin sonar.
  let permitido = false;
  try {
    const prueba = new Ctx();
    permitido = prueba.state === "running";
    prueba.close().catch(() => {});
  } catch { /* sin audio: nada que hacer */ }
  if (permitido) { tocarMusica(); return; }
  eventos.forEach((e) => window.addEventListener(e, arrancar, fase));
  cancelarEspera = quitar;
}
