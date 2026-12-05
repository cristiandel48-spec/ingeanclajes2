import { describe, expect, it } from "vitest";
import { estirarTablas, numerarPartes, partirTabla, unirTablasLargas } from "./tablaPartida";

// Un documento de mentira con lo justo de lo que usan las funciones: arbol de
// elementos, busquedas sencillas y medidas. Todo se apila hacia abajo: cada
// elemento mide su alto propio, el relleno que se le ponga por estilo y el de
// sus hijos.
class Nodo {
  constructor(etiqueta, atributos = {}, hijos = [], alto = 0) {
    this.etiqueta = etiqueta;
    this.atributos = { ...atributos };
    this.alto = alto;
    this.children = [];
    this.parentElement = null;
    this.textContent = "";
    this.style = {};
    hijos.forEach((h) => this.appendChild(h));
  }
  get ownerDocument() { return DOC; }
  getAttribute(n) { return n in this.atributos ? this.atributos[n] : null; }
  setAttribute(n, v) { this.atributos[n] = String(v); }
  hasAttribute(n) { return n in this.atributos; }
  get previousElementSibling() {
    const hermanos = this.parentElement?.children || [];
    return hermanos[hermanos.indexOf(this) - 1] || null;
  }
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
  cloneNode(profundo) {
    const copia = new Nodo(this.etiqueta, this.atributos, [], this.alto);
    copia.textContent = this.textContent;
    if (profundo) this.children.forEach((h) => copia.appendChild(h.cloneNode(true)));
    return copia;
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
  get altoTotal() {
    const relleno = (parseFloat(this.style.paddingTop) || 0) + (parseFloat(this.style.paddingBottom) || 0);
    return this.alto + relleno + this.children.reduce((s, h) => s + h.altoTotal, 0);
  }
  getBoundingClientRect() {
    let top = 0;
    for (let n = this; n.parentElement; n = n.parentElement) {
      const hermanos = n.parentElement.children;
      top += hermanos.slice(0, hermanos.indexOf(n)).reduce((s, h) => s + h.altoTotal, 0);
    }
    return { top, bottom: top + this.altoTotal, height: this.altoTotal };
  }
}
const DOC = { createElement: (etiqueta) => new Nodo(etiqueta, {}, [], etiqueta === "td" ? FILA : 0) };
// La ventana solo dice el relleno que ya trae una celda: ninguno.
const VENTANA = { getComputedStyle: (n) => ({ paddingTop: n.style.paddingTop || "0px", paddingBottom: n.style.paddingBottom || "0px", marginTop: "0px", marginBottom: "0px" }) };

const TITULO = 40;
const FILA = 30;
// Cada fila mide lo que su unica celda.
const fila = (tipo, id) => new Nodo("tr", { "data-fila": tipo, id }, [new Nodo("td", {}, [], FILA)]);
const item = (n) => fila("item", `item-${n}`);
const total = (n) => fila("total", `total-${n}`);
const continua = () => fila("continua", "continua");
const numeros = (desde, hasta) => Array.from({ length: hasta - desde + 1 }, (_, i) => item(desde + i));
const TOTALES = () => [total(1), total(2), total(3)];

// Una parte de la tabla: su titulo y su tabla con las filas dadas.
const parte = (filas, texto, clave = "p0") => {
  const titulo = new Nodo("h2", { "data-titulo-tabla": "Detalle" }, [], TITULO);
  titulo.textContent = texto;
  const tabla = new Nodo("div", { class: "price-table", "data-tabla-larga": clave }, [
    new Nodo("table", {}, [new Nodo("tbody", {}, filas)]),
  ]);
  return [titulo, tabla];
};
const bloque = (hijos, extra = {}) => new Nodo("div", { class: "flow-block", "data-rol": "contenido", ...extra }, hijos);
const hoja = (flujo, hijos) => new Nodo("section", { class: "page", ...(flujo ? { "data-flujo": flujo } : { "data-fija": "1" }) }, [
  new Nodo("div", { class: "page-content" }, hijos),
]);
const hojaFija = (filas, texto, clave) => hoja("", parte(filas, texto, clave));
const documento = (...hojas) => new Nodo("body", {}, hojas);
// La fila de aviso que crea `partirTabla` no trae id: se la nombra por su tipo.
const idsDe = (nodo) => nodo.querySelectorAll("tr").map((f) => f.getAttribute("id") || f.getAttribute("data-fila"));
const titulos = (doc) => doc.querySelectorAll("h2").map((h) => h.textContent);
const medible = { ventana: VENTANA, altoUtilDe: () => 800 };

describe("unirTablasLargas", () => {
  it("junta las partes en la ultima, en orden, y quita las hojas propias de la tabla", () => {
    const fotos = bloque([], { id: "fotos" });
    const doc = documento(
      hoja("cuerpo-0", [fotos]),
      hojaFija([...numeros(1, 4), continua()], "Detalle · Parte 1 de 3"),
      hojaFija([...numeros(5, 8), continua()], "Detalle · Parte 2 de 3"),
      hoja("cuerpo-1", [bloque(parte([...numeros(9, 10), ...TOTALES()], "Detalle · Parte 3 de 3")), bloque([], { id: "cierre" })]),
    );

    expect(unirTablasLargas(doc, medible)).toEqual({ unidas: 1 });

    expect(doc.children).toHaveLength(2);
    expect(idsDe(doc)).toEqual([...numeros(1, 10).map((f) => f.getAttribute("id")), "total-1", "total-2", "total-3"]);
    expect(titulos(doc)).toEqual(["Detalle"]);
    expect(doc.querySelector("[data-tabla-partible]").getAttribute("data-rol")).toBe("contenido");
  });

  it("deja el tramo de la tabla unido al de antes para que se repartan juntos", () => {
    const doc = documento(
      hoja("cuerpo-0", [bloque([], { id: "fotos" })]),
      hojaFija([...numeros(1, 4), continua()], "Detalle · Parte 1 de 2"),
      hoja("cuerpo-1", [bloque(parte([item(5), ...TOTALES()], "Detalle · Parte 2 de 2"))]),
      hoja("cuerpo-1", [bloque([], { id: "firma" })]),
    );

    unirTablasLargas(doc, medible);

    expect(doc.children.map((h) => h.getAttribute("data-flujo"))).toEqual(["cuerpo-0", "cuerpo-0", "cuerpo-0"]);
  });

  it("no une el tramo cuando antes de la tabla hay una hoja fija (una ficha tecnica)", () => {
    const doc = documento(
      hoja("intro-0", [bloque([], { id: "saludo" })]),
      hoja("", [new Nodo("div", { id: "ficha" })]),
      hojaFija([...numeros(1, 4), continua()], "Detalle · Parte 1 de 2"),
      hoja("cuerpo-0", [bloque(parte([item(5), ...TOTALES()], "Detalle · Parte 2 de 2"))]),
    );

    unirTablasLargas(doc, medible);

    expect(doc.children.map((h) => h.getAttribute("data-flujo"))).toEqual(["intro-0", null, "cuerpo-0"]);
  });

  it("marca tambien la tabla de una sola parte, que ya iba con el texto", () => {
    const doc = documento(hoja("cuerpo-0", [bloque([], { id: "fotos" }), bloque(parte([...numeros(1, 12), ...TOTALES()], "Detalle"))]));
    expect(unirTablasLargas(doc, medible)).toEqual({ unidas: 1 });
    expect(doc.querySelectorAll("[data-tabla-partible]")).toHaveLength(1);
  });

  it("vuelve a juntar un documento que ya se habia repartido", () => {
    const estirada = item(1);
    estirada.children[0].style.paddingTop = "12px";
    const doc = documento(
      hoja("cuerpo-0", [bloque(parte([estirada, item(2), continua()], "Detalle · Parte 1 de 2"), { "data-tabla-partible": "1" })]),
      hoja("cuerpo-0", [bloque(parte([item(3), ...TOTALES()], "Detalle · Parte 2 de 2"), { "data-tabla-partible": "1" })]),
    );

    unirTablasLargas(doc, medible);

    expect(doc.children).toHaveLength(1);
    expect(idsDe(doc)).toEqual(["item-1", "item-2", "item-3", "total-1", "total-2", "total-3"]);
    expect(estirada.children[0].style.paddingTop).toBe("");
  });

  it("no toca la tabla si no se puede medir la hoja", () => {
    const doc = documento(
      hojaFija([...numeros(1, 4), continua()], "Detalle · Parte 1 de 2"),
      hoja("cuerpo-0", [bloque(parte([item(5), ...TOTALES()], "Detalle · Parte 2 de 2"))]),
    );
    expect(unirTablasLargas(doc, { altoUtilDe: () => 0 })).toEqual({ unidas: 0 });
    expect(unirTablasLargas(doc, {})).toEqual({ unidas: 0 });
    expect(unirTablasLargas(null, medible)).toEqual({ unidas: 0 });
    expect(doc.children).toHaveLength(2);
    expect(titulos(doc)).toEqual(["Detalle · Parte 1 de 2", "Detalle · Parte 2 de 2"]);
  });
});

describe("partirTabla", () => {
  // Una hoja con `ocupado` px ya puestos y sitio para `util` en total.
  const escena = (filas, { ocupado = 0, util }) => {
    const caja = new Nodo("div", { class: "page-content" }, ocupado ? [new Nodo("div", { id: "antes" }, [], ocupado)] : []);
    const tabla = bloque(parte(filas, "Detalle"), { "data-tabla-partible": "1" });
    return { caja, tabla, cabe: () => caja.altoTotal <= util };
  };

  it("deja en la hoja las filas que caben, cerradas con el aviso, y devuelve el resto con los totales", () => {
    // Titulo 40 + 5 items + aviso = 220.
    const { caja, tabla, cabe } = escena([...numeros(1, 8), ...TOTALES()], { util: 220 });

    const resto = partirTabla(tabla, { caja, cabe });

    expect(tabla.parentElement).toBe(caja);
    expect(idsDe(tabla)).toEqual(["item-1", "item-2", "item-3", "item-4", "item-5", "continua"]);
    expect(idsDe(resto)).toEqual(["item-6", "item-7", "item-8", "total-1", "total-2", "total-3"]);
    expect(resto.querySelector("h2").getAttribute("data-titulo-tabla")).toBe("Detalle");
    expect(resto.getAttribute("data-tabla-partible")).toBe("1");
    const aviso = tabla.querySelectorAll("tr")[5];
    expect(aviso.getAttribute("data-fila")).toBe("continua");
    expect(aviso.children[0].textContent).toBe("Continúa en la página siguiente");
  });

  it("empieza debajo de lo que ya habia en la hoja", () => {
    // Quedan 150 libres: titulo 40 + 2 items + aviso = 130.
    const { caja, tabla, cabe } = escena([...numeros(1, 8), ...TOTALES()], { ocupado: 400, util: 550 });
    const resto = partirTabla(tabla, { caja, cabe });
    expect(idsDe(tabla)).toEqual(["item-1", "item-2", "continua"]);
    expect(idsDe(resto)).toHaveLength(9);
  });

  it("no deja un muñon: si caben menos filas que el minimo, no parte", () => {
    // Quedan 110 libres: titulo 40 + 1 item + aviso = 100.
    const { caja, tabla, cabe } = escena([...numeros(1, 8), ...TOTALES()], { ocupado: 400, util: 510 });
    expect(partirTabla(tabla, { caja, cabe })).toBeNull();
    expect(tabla.parentElement).toBeNull();
    expect(idsDe(tabla)).toEqual([...numeros(1, 8).map((f) => f.getAttribute("id")), "total-1", "total-2", "total-3"]);
    expect(caja.children).toHaveLength(1);
  });

  it("con la hoja para ella sola basta con que quepa una fila", () => {
    const { caja, tabla, cabe } = escena([...numeros(1, 3), ...TOTALES()], { util: 100 });
    const resto = partirTabla(tabla, { caja, cabe, minimo: 1 });
    expect(idsDe(tabla)).toEqual(["item-1", "continua"]);
    expect(idsDe(resto)).toEqual(["item-2", "item-3", "total-1", "total-2", "total-3"]);
  });

  it("los totales nunca quedan solos: baja un item a acompañarlos", () => {
    // Caben el titulo, los 4 items y el aviso (190), pero no los totales.
    const { caja, tabla, cabe } = escena([...numeros(1, 4), ...TOTALES()], { util: 195 });
    const resto = partirTabla(tabla, { caja, cabe });
    expect(idsDe(tabla)).toEqual(["item-1", "item-2", "item-3", "continua"]);
    expect(idsDe(resto)).toEqual(["item-4", "total-1", "total-2", "total-3"]);
  });

  it("no parte una tabla de un solo item ni un bloque sin tabla", () => {
    const { caja, tabla, cabe } = escena([item(1), ...TOTALES()], { util: 50 });
    expect(partirTabla(tabla, { caja, cabe })).toBeNull();
    expect(partirTabla(bloque([]), { caja, cabe })).toBeNull();
    expect(partirTabla(tabla, {})).toBeNull();
  });
});

describe("partirTabla con grupos (tabla «Valor de cada propuesta»)", () => {
  const encabezado = (g) => {
    const f = new Nodo("tr", { "data-fila": "item", "data-encabezado-grupo": g, id: `grupo-${g}` }, [
      new Nodo("td", {}, [new Nodo("strong")], FILA),
      new Nodo("td"),
    ]);
    f.querySelector("strong").textContent = `PROPUESTA ${g}`;
    f.children[1].textContent = "$ 100";
    return f;
  };
  const deGrupo = (g, n) => { const f = item(`${g}${n}`); f.setAttribute("data-grupo", g); return f; };
  const escena = (filas, util) => {
    const caja = new Nodo("div", { class: "page-content" });
    const tabla = bloque(parte(filas, "Detalle", "resumen"), { "data-tabla-partible": "1" });
    return { caja, tabla, cabe: () => caja.altoTotal <= util };
  };

  it("si el corte cae en mitad de un grupo, el resto repite su encabezado sin el valor", () => {
    // Titulo 40 + encabezado + 2 filas + aviso = 160.
    const { caja, tabla, cabe } = escena([encabezado("a"), deGrupo("a", 1), deGrupo("a", 2), deGrupo("a", 3), total(1)], 160);

    const resto = partirTabla(tabla, { caja, cabe });

    expect(idsDe(tabla)).toEqual(["grupo-a", "item-a1", "item-a2", "continua"]);
    expect(idsDe(resto)).toEqual(["grupo-a", "item-a3", "total-1"]);
    const copia = resto.querySelector("tr");
    expect(copia.getAttribute("data-copia")).toBe("1");
    expect(copia.querySelector("strong").textContent).toBe("PROPUESTA a (continuación)");
    expect(copia.children[1].textContent).toBe("");
    // El original conserva su nombre y su valor.
    expect(tabla.querySelector("strong").textContent).toBe("PROPUESTA a");
    expect(tabla.querySelector("tr").children[1].textContent).toBe("$ 100");
  });

  it("el encabezado de un grupo no se queda solo al pie de la hoja", () => {
    // Caben el grupo «a» entero y el encabezado de «b» (190), pero ninguna fila suya.
    const { caja, tabla, cabe } = escena([encabezado("a"), deGrupo("a", 1), deGrupo("a", 2), encabezado("b"), deGrupo("b", 1), deGrupo("b", 2), total(1)], 200);

    const resto = partirTabla(tabla, { caja, cabe });

    expect(idsDe(tabla)).toEqual(["grupo-a", "item-a1", "item-a2", "continua"]);
    expect(idsDe(resto)).toEqual(["grupo-b", "item-b1", "item-b2", "total-1"]);
    expect(resto.querySelector("tr").hasAttribute("data-copia")).toBe(false);
  });

  it("no repite encabezado si lo que sigue es una propuesta de una sola fila", () => {
    const { caja, tabla, cabe } = escena([encabezado("a"), deGrupo("a", 1), deGrupo("a", 2), item(9), item(10), total(1)], 160);
    const resto = partirTabla(tabla, { caja, cabe });
    expect(idsDe(resto)).toEqual(["item-9", "item-10", "total-1"]);
  });

  it("al volver a juntar la tabla se quitan los encabezados repetidos", () => {
    const { caja, tabla, cabe } = escena([encabezado("a"), deGrupo("a", 1), deGrupo("a", 2), deGrupo("a", 3), total(1)], 160);
    const resto = partirTabla(tabla, { caja, cabe });
    const doc = documento(
      new Nodo("section", { class: "page", "data-flujo": "cuerpo-0" }, [caja]),
      hoja("cuerpo-0", [resto]),
    );

    unirTablasLargas(doc, medible);

    expect(doc.children).toHaveLength(1);
    expect(idsDe(doc)).toEqual(["grupo-a", "item-a1", "item-a2", "item-a3", "total-1"]);
  });
});
describe("numerarPartes", () => {
  it("numera las partes de cada tabla por separado y deja sin numero la que quedo entera", () => {
    const doc = documento(
      hoja("cuerpo-0", [bloque(parte([item(1), continua()], "x"))]),
      hoja("cuerpo-0", [bloque(parte([item(2), continua()], "x"))]),
      hoja("cuerpo-0", [bloque(parte([item(3), ...TOTALES()], "x")), bloque(parte([item(1), ...TOTALES()], "x", "p1"))]),
    );
    numerarPartes(doc);
    expect(titulos(doc)).toEqual(["Detalle · Parte 1 de 3", "Detalle · Parte 2 de 3", "Detalle · Parte 3 de 3", "Detalle"]);
  });
});

describe("estirarTablas", () => {
  const hojaDeTabla = (filas, despues = []) => hoja("cuerpo-0", [bloque(parte(filas, "Detalle")), ...despues]);
  const rellenos = (doc) => doc.querySelectorAll("tr").map((f) => f.children[0].style.paddingTop || "");

  it("reparte el sobrante entre las filas de la hoja donde la tabla continua", () => {
    // Titulo 40 + 4 items + aviso = 190. Sobran 46: menos el respiro, 10 por fila.
    const doc = documento(hojaDeTabla([...numeros(1, 4), continua()]));
    expect(estirarTablas(doc, { ventana: VENTANA, altoUtilDe: () => 236 })).toBe(1);
    expect(rellenos(doc)).toEqual(["5px", "5px", "5px", "5px", ""]);
    expect(doc.querySelector(".page-content").altoTotal).toBe(230);
  });

  it("no estira una fila mas del tope aunque sobre mucho", () => {
    const doc = documento(hojaDeTabla([...numeros(1, 2), continua()]));
    estirarTablas(doc, { ventana: VENTANA, altoUtilDe: () => 800 });
    expect(rellenos(doc)).toEqual(["8px", "8px", ""]);
  });

  it("no toca la ultima parte, ni una tabla que no es lo ultimo de la hoja, ni sobrantes minimos", () => {
    const ultima = documento(hojaDeTabla([...numeros(1, 4), ...TOTALES()]));
    const conAlgoDebajo = documento(hojaDeTabla([...numeros(1, 4), continua()], [bloque([], { id: "cierre" })]));
    const justa = documento(hojaDeTabla([...numeros(1, 4), continua()]));
    expect(estirarTablas(ultima, { ventana: VENTANA, altoUtilDe: () => 800 })).toBe(0);
    expect(estirarTablas(conAlgoDebajo, { ventana: VENTANA, altoUtilDe: () => 800 })).toBe(0);
    expect(estirarTablas(justa, { ventana: VENTANA, altoUtilDe: () => 200 })).toBe(0);
    expect(estirarTablas(justa, { altoUtilDe: () => 800 })).toBe(0);
  });
});
