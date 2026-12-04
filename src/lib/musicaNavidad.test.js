import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Un AudioContext de mentira: solo lo que usa el modulo. `estado` dice si el
// navegador deja sonar sin que la persona haya tocado la pagina.
class ContextoFalso {
  static estado = "suspended";
  static creados = [];
  constructor() {
    this.state = ContextoFalso.estado;
    this.currentTime = 0;
    this.destination = {};
    ContextoFalso.creados.push(this);
  }
  createGain() {
    const param = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} };
    return { gain: param, connect: (x) => x };
  }
  createOscillator() {
    return { type: "", frequency: { value: 0 }, connect: (x) => x, start() {}, stop() {} };
  }
  resume() { this.state = "running"; return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

let musica;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  ContextoFalso.creados = [];
  const ventana = new EventTarget();
  ventana.AudioContext = ContextoFalso;
  vi.stubGlobal("window", ventana);
  musica = await import("./musicaNavidad");
});
afterEach(() => {
  musica.pararMusica();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("tocarAlEntrar", () => {
  it("si el navegador deja sonar, suena enseguida", () => {
    ContextoFalso.estado = "running";
    musica.tocarAlEntrar();
    expect(musica.estaSonando()).toBe(true);
  });

  it("si el navegador la bloquea, espera al primer clic o tecla", () => {
    ContextoFalso.estado = "suspended";
    musica.tocarAlEntrar();
    expect(musica.estaSonando()).toBe(false);
    window.dispatchEvent(new Event("keydown"));
    expect(musica.estaSonando()).toBe(true);
  });

  it("arranca una sola vez aunque haya mas toques", () => {
    ContextoFalso.estado = "suspended";
    musica.tocarAlEntrar();
    window.dispatchEvent(new Event("pointerdown"));
    window.dispatchEvent(new Event("keydown"));
    // El de prueba y el que suena: nada mas.
    expect(ContextoFalso.creados).toHaveLength(2);
  });

  it("un toque sobre el boton de musica no la arranca por su cuenta", () => {
    ContextoFalso.estado = "suspended";
    musica.tocarAlEntrar();
    window.closest = () => ({}); // el toque cae dentro de [data-musica-navidad]
    window.dispatchEvent(new Event("pointerdown"));
    expect(musica.estaSonando()).toBe(false);
  });

  it("no se vuelve a pedir en la misma carga de la pagina", () => {
    ContextoFalso.estado = "running";
    musica.tocarAlEntrar();
    musica.pararMusica();
    musica.tocarAlEntrar();
    expect(musica.estaSonando()).toBe(false);
  });
});

describe("melodia", () => {
  it("cada nota tiene su frecuencia", () => {
    const sinFrecuencia = musica.MELODIA.filter(([nota]) => !(musica.NOTAS[nota] > 0));
    expect(sinFrecuencia).toEqual([]);
  });

  it("empieza por la estrofa y termina con el estribillo", () => {
    expect(musica.MELODIA[0][0]).toBe("g"); // «Dash-»
    expect(musica.MELODIA.at(-1)).toEqual(["C", 4]); // final del estribillo
  });
});

describe("apagarAlAbrirPrograma", () => {
  it("apaga la musica que venia sonando desde la entrada", () => {
    ContextoFalso.estado = "running";
    musica.tocarAlEntrar();
    musica.apagarAlAbrirPrograma();
    expect(musica.estaSonando()).toBe(false);
  });

  it("si seguia esperando el primer clic, ya no arranca", () => {
    ContextoFalso.estado = "suspended";
    musica.tocarAlEntrar();
    musica.apagarAlAbrirPrograma();
    window.dispatchEvent(new Event("pointerdown"));
    expect(musica.estaSonando()).toBe(false);
  });

  it("el boton de musica sigue sirviendo despues", () => {
    ContextoFalso.estado = "running";
    musica.tocarAlEntrar();
    musica.apagarAlAbrirPrograma();
    musica.alternarMusica();
    expect(musica.estaSonando()).toBe(true);
  });
});
