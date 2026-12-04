import { describe, expect, it } from "vitest";
import { rellenarTablasLargas } from "./rellenarTablasLargas";

// Un documento de mentira con lo justo de lo que usa la funcion: arbol de
// elementos, busquedas sencillas y medidas. Todo se apila hacia abajo: cada
// elemento mide su alto propio mas el de sus hijos.
class Nodo {
  constructor(etiqueta, atributos = {}, hijos = [], alto = 0) {
    this.etiqueta = etiqueta;
    this.atributos = { ...atributos };
    this.alto = alto;
    this.children = [];
    this.parentElement = null;
    this.textContent = "";
    hijos.forEach((h) => this.appendChild(h));
  }
  getAttribute(n) { return n in this.atributos ? this.atributos[n] : null; }
  hasAttribute(n) { return n in this.atributos; }
  get firstChild() { return this.children[0] || null; }
  remove() { this.parentElement?.removeChild(this); }
  removeChild(h) {
    this.children = this.children.filter((x) => x !== h);
    h.parentElement = null;
    return h;
  }
  appendChild(h) { return this.insertBefore(h, null); }
  insertBefore(h, referencia) {
    h.parentElement?.removeChild(h);
    const i = referencia ? this.children.indexOf(referencia) : this.children.length;
    this.children.splice(i, 0, h);
    h.parentElement = this;
    return h;
  }
  coincide(selector) {
    const m = selector.match(/^([a-z0-9]+)?(?:\.([\w-]+))?(?:\[([\w-]+)(?:="([^"]*)")?\])?$/);
    if (!m) throw new Error(`Selector no previsto en la prueba: ${selector}`);
    const [, etiqueta, clase, atributo, valor] = m;
    if (etiqueta && this.etiqueta !== etiqueta) return false;
    if (clase && !String(this.atributos.class || "").split(" ").includes(clase)) return false;
    if (atributo && !this.hasAttribute(atributo)) return false;
    if (valor !== undefined && this.atributos[atributo] !== valor) return false;
    return true;
  }
  querySelectorAll(selector) {
    const hallados = [];
    const bajar = (n) => n.children.forEach((h) => { if (h.coincide(selector)) hallados.push(h); bajar(h); });
    bajar(this);
    return hallados;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  closest(selector) {
    for (let n = this; n; n = n.parentElement) if (n.coincide(selector)) return n;
    return null;
  }
  get altoTotal() { return this.alto + this.children.reduce((s, h) => s + h.altoTotal, 0); }
  getBoundingClientRect() {
    let top = 0;
    for (let n = this; n.parentElement; n = n.parentElement) {
      const hermanos = n.parentElement.children;
      top += hermanos.slice(0, hermanos.indexOf(n)).reduce((s, h) => s + h.altoTotal, 0);
    }
    return { top, bottom: top + this.altoTotal, height: this.altoTotal };
  }
}

const TITULO = 40;
const FILA = 30;
const item = (n) => new Nodo("tr", { "data-fila": "item", id: `item-${n}` }, [], FILA);
const total = (n) => new Nodo("tr", { "data-fila": "total", id: `total-${n}` }, [], FILA);
const continua = () => new Nodo("tr", { "data-fila": "continua" }, [], FILA);

// Una parte de la tabla: su titulo y su tabla con las filas dadas.
const parte = (filas, texto, clave = "p0") => {
  const titulo = new Nodo("h2", { "data-titulo-tabla": "Detalle" }, [], TITULO);
  titulo.textContent = texto;
  const tabla = new Nodo("div", { class: "price-table", "data-tabla-larga": clave }, [
    new Nodo("table", {}, [new Nodo("tbody", {}, filas)]),
  ]);
  return [titulo, tabla];
};
const hojaFija = (filas, texto, clave) => new Nodo("section", { class: "page", "data-fija": "1" }, [
  new Nodo("div", { class: "page-content" }, parte(filas, texto, clave)),
]);
// La ultima parte va en una hoja que fluye, con lo que venga despues.
const hojaFinal = (filas, texto, { conCierre = true, clave } = {}) => new Nodo("section", { class: "page", "data-flujo": "cuerpo-1" }, [
  new Nodo("div", { class: "page-content" }, [
    new Nodo("div", { class: "flow-block", "data-rol": "contenido" }, parte(filas, texto, clave)),
    ...(conCierre ? [new Nodo("div", { class: "flow-block", "data-rol": "contenido", id: "cierre" }, [], 200)] : []),
  ]),
]);
const documento = (...hojas) => new Nodo("body", {}, hojas);
const TOTALES = () => [total(1), total(2), total(3)];

// La funcion deja 4 px de respiro: se suman aqui para que «caben N filas»
// sea una cuenta redonda. En la hoja van el titulo y las filas.
const caben = (filas) => ({ altoUtilDe: () => TITULO + filas * FILA + 4 });
const idsDe = (hoja) => hoja.querySelectorAll("tr").map((f) => f.getAttribute("id") || f.getAttribute("data-fila"));
const titulos = (doc) => doc.querySelectorAll("h2").map((h) => h.textContent);
const numeros = (desde, hasta) => Array.from({ length: hasta - desde + 1 }, (_, i) => item(desde + i));

describe("rellenarTablasLargas", () => {
  it("llena la primera hoja con las filas que quepan y deja el resto en la siguiente", () => {
    const h1 = hojaFija([...numeros(1, 7), continua()], "Detalle · Parte 1 de 2");
    const h2 = hojaFinal([...numeros(8, 12), ...TOTALES()], "Detalle · Parte 2 de 2");
    const doc = documento(h1, h2);

    // Caben 11 filas: 10 items y el aviso de «continúa».
    expect(rellenarTablasLargas(doc, caben(11))).toEqual({ movidas: 3, fundidas: 0 });
    expect(idsDe(h1)).toEqual([...numeros(1, 10).map((f) => f.getAttribute("id")), "continua"]);
    expect(idsDe(h2)).toEqual(["item-11", "item-12", "total-1", "total-2", "total-3"]);
    expect(titulos(doc)).toEqual(["Detalle · Parte 1 de 2", "Detalle · Parte 2 de 2"]);
  });

  it("si cabe toda, la tabla queda en una sola hoja con sus totales y sin «Parte»", () => {
    const h1 = hojaFija([...numeros(1, 7), continua()], "Detalle · Parte 1 de 2");
    const h2 = hojaFinal([...numeros(8, 12), ...TOTALES()], "Detalle · Parte 2 de 2");
    const doc = documento(h1, h2);

    expect(rellenarTablasLargas(doc, caben(15))).toEqual({ movidas: 5, fundidas: 1 });
    expect(idsDe(h1)).toEqual([...numeros(1, 12).map((f) => f.getAttribute("id")), "total-1", "total-2", "total-3"]);
    expect(titulos(doc)).toEqual(["Detalle"]);
    // La hoja que seguia conserva lo demas (condiciones, firma), sin la tabla.
    expect(doc.children).toEqual([h1, h2]);
    expect(h2.querySelectorAll("tr")).toEqual([]);
    expect(h2.querySelector('[data-rol="contenido"]').getAttribute("id")).toBe("cierre");
  });

  it("al quedar en una sola hoja, la que solo tenia la tabla se quita", () => {
    const h1 = hojaFija([...numeros(1, 3), continua()], "Detalle · Parte 1 de 2");
    const h2 = hojaFinal([item(4), ...TOTALES()], "Detalle · Parte 2 de 2", { conCierre: false });
    const doc = documento(h1, h2);

    rellenarTablasLargas(doc, caben(7));
    expect(doc.children).toEqual([h1]);
  });

  it("los totales nunca se quedan solos: si no cabe todo, el ultimo item no sube", () => {
    const h1 = hojaFija([...numeros(1, 7), continua()], "Detalle · Parte 1 de 2");
    const h2 = hojaFinal([item(8), item(9), ...TOTALES()], "Detalle · Parte 2 de 2");
    const doc = documento(h1, h2);

    // Caben 11: sube el 8; el 9 con los tres totales ya serian 12.
    expect(rellenarTablasLargas(doc, caben(11))).toEqual({ movidas: 1, fundidas: 0 });
    expect(idsDe(h1).slice(-2)).toEqual(["item-8", "continua"]);
    expect(idsDe(h2)).toEqual(["item-9", "total-1", "total-2", "total-3"]);
  });

  it("una hoja intermedia que se queda sin filas desaparece y las partes se renumeran", () => {
    const h1 = hojaFija([...numeros(1, 5), continua()], "Detalle · Parte 1 de 3");
    const h2 = hojaFija([...numeros(6, 9), continua()], "Detalle · Parte 2 de 3");
    const h3 = hojaFinal([...numeros(10, 14), ...TOTALES()], "Detalle · Parte 3 de 3");
    const doc = documento(h1, h2, h3);

    // Caben 12: la primera se lleva las cuatro de la segunda y dos de la tercera.
    rellenarTablasLargas(doc, caben(12));
    expect(doc.children).toEqual([h1, h3]);
    expect(idsDe(h1)).toEqual([...numeros(1, 11).map((f) => f.getAttribute("id")), "continua"]);
    expect(idsDe(h3)).toEqual(["item-12", "item-13", "item-14", "total-1", "total-2", "total-3"]);
    expect(titulos(doc)).toEqual(["Detalle · Parte 1 de 2", "Detalle · Parte 2 de 2"]);
  });

  it("con varias hojas llenas, cada una toma de la que sigue", () => {
    const h1 = hojaFija([...numeros(1, 4), continua()], "Detalle · Parte 1 de 3");
    const h2 = hojaFija([...numeros(5, 8), continua()], "Detalle · Parte 2 de 3");
    const h3 = hojaFinal([...numeros(9, 12), ...TOTALES()], "Detalle · Parte 3 de 3");
    const doc = documento(h1, h2, h3);

    // Caben 7 filas por hoja: seis items y el aviso.
    expect(rellenarTablasLargas(doc, caben(7))).toEqual({ movidas: 5, fundidas: 0 });
    expect(idsDe(h1)).toEqual([...numeros(1, 6).map((f) => f.getAttribute("id")), "continua"]);
    // A la segunda le cabria un item mas, pero es el ultimo: se queda con los totales.
    expect(idsDe(h2)).toEqual([...numeros(7, 11).map((f) => f.getAttribute("id")), "continua"]);
    expect(idsDe(h3)).toEqual(["item-12", "total-1", "total-2", "total-3"]);
    expect(titulos(doc)).toEqual(["Detalle · Parte 1 de 3", "Detalle · Parte 2 de 3", "Detalle · Parte 3 de 3"]);
  });

  it("no mezcla las tablas de dos propuestas", () => {
    const a1 = hojaFija([...numeros(1, 5), continua()], "Detalle · Parte 1 de 2", "p0");
    const a2 = hojaFinal([...numeros(6, 8), ...TOTALES()], "Detalle · Parte 2 de 2", { clave: "p0" });
    const b1 = hojaFija([...numeros(21, 25), continua()], "Detalle · Parte 1 de 2", "p1");
    const b2 = hojaFinal([...numeros(26, 28), ...TOTALES()], "Detalle · Parte 2 de 2", { clave: "p1" });
    const doc = documento(a1, a2, b1, b2);

    // Caben 7: a cada primera hoja le sube un item, de su propia tabla.
    expect(rellenarTablasLargas(doc, caben(7))).toEqual({ movidas: 2, fundidas: 0 });
    expect(idsDe(a1).slice(-2)).toEqual(["item-6", "continua"]);
    expect(idsDe(b1).slice(-2)).toEqual(["item-26", "continua"]);
    expect(idsDe(a2)[0]).toBe("item-7");
    expect(idsDe(b2)[0]).toBe("item-27");
  });

  it("no toca una hoja que ya viene pasada, ni un documento sin marcas", () => {
    const h1 = hojaFija([...numeros(1, 7), continua()], "Detalle · Parte 1 de 2");
    const h2 = hojaFinal([...numeros(8, 12), ...TOTALES()], "Detalle · Parte 2 de 2");
    const doc = documento(h1, h2);
    expect(rellenarTablasLargas(doc, caben(6))).toEqual({ movidas: 0, fundidas: 0 });
    expect(idsDe(h1).length).toBe(8);
    expect(titulos(doc)).toEqual(["Detalle · Parte 1 de 2", "Detalle · Parte 2 de 2"]);

    const suelto = documento(new Nodo("section", { class: "page" }, [new Nodo("div", { class: "page-content" })]));
    expect(rellenarTablasLargas(suelto, caben(20))).toEqual({ movidas: 0, fundidas: 0 });
    expect(rellenarTablasLargas(doc, {})).toEqual({ movidas: 0, fundidas: 0 });
    expect(rellenarTablasLargas(null, caben(20))).toEqual({ movidas: 0, fundidas: 0 });
  });

  it("una tabla que va entera en una hoja no se toca", () => {
    const h = hojaFinal([...numeros(1, 3), ...TOTALES()], "Detalle");
    expect(rellenarTablasLargas(documento(h), caben(20))).toEqual({ movidas: 0, fundidas: 0 });
    expect(idsDe(h).length).toBe(6);
  });
});
