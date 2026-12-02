// «Jingle Bells» (James Lord Pierpont, 1857; dominio publico) tocado con
// campanitas sinteticas del propio navegador (Web Audio): no hay archivo de
// audio que descargar ni grabacion con derechos.
//
// Nunca suena sola: los navegadores no lo permiten y en una oficina molesta.
// Arranca cuando alguien toca el boton y se apaga con otro toque o al salir
// de la pantalla del boton.

const NOTAS = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99, A: 880.0, Cg: 261.63, Gg: 196.0 };

// [nota, tiempos]. El estribillo dos veces, con su final distinto.
const ESTRIBILLO = [
  ["E", 1], ["E", 1], ["E", 2], ["E", 1], ["E", 1], ["E", 2],
  ["E", 1], ["G", 1], ["C", 1.5], ["D", 0.5], ["E", 4],
  ["F", 1], ["F", 1], ["F", 1.5], ["F", 0.5], ["F", 1], ["E", 1], ["E", 1], ["E", 0.5], ["E", 0.5],
];
export const MELODIA = [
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
  ctx = new Ctx();
  if (ctx.state === "suspended") await ctx.resume();
  maestro = ctx.createGain();
  maestro.gain.value = 0.35;
  maestro.connect(ctx.destination);
  sonando = true;
  avisar();
  const vuelta = () => {
    if (!sonando) return;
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
