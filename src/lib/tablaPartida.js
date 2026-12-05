// La tabla de precios larga de la cotizacion fluye con el resto del documento
// y se parte por filas MIDIENDO lo ya dibujado.
//
// ── Por que hace falta ───────────────────────────────────────────────────
//
// La cotizacion decide a ojo cuantos items van en cada hoja (cotizacionPrint.js,
// planificarItems) y saca la tabla en hojas propias. Eso dejaba dos huecos:
//
//   - Debajo de las fotos. La tabla empezaba siempre en hoja nueva, aunque
//     debajo de la ultima foto quedara media hoja libre con el aviso «El
//     detalle de precios continúa en la página siguiente».
//   - Al final de una hoja de la tabla. Si el item que seguia no cabia -o el
//     ultimo item con los totales- la hoja quedaba con un cuarto en blanco
//     debajo de «Continúa en la página siguiente».
//
// Aqui no se estima nada. Antes de repartir (`unirTablasLargas`) todas las
// partes de una tabla se juntan en un solo bloque que fluye detras de lo que
// venga antes. Al repartir (`partirTabla`, que llama `repaginarHojas`) ese
// bloque se corta por filas donde de verdad se acaba la hoja. Al final
// (`estirarTablas`) lo poco que sobre en una hoja se reparte entre sus filas,
// para que la tabla llegue hasta el pie.
//
// ── Que espera encontrar ─────────────────────────────────────────────────
//
// Marcas puestas por cotizacionPrint.js:
//   [data-tabla-larga="clave"]  cada parte de una misma tabla, en orden
//   tr[data-fila="item"]        fila de un item (se puede mover)
//   tr[data-fila="total"]       subtotal, utilidad, IVA y total (ultima parte)
//   tr[data-fila="continua"]    el aviso de «continúa» (partes intermedias)
//   [data-titulo-tabla="…"]     el titulo de la parte; guarda el texto base
//   [data-nota-tabla="clave"]   el aviso de que la tabla va en la hoja siguiente
//   tr[data-encabezado-grupo="g"] / tr[data-grupo="g"]
//                               encabezado de un grupo y sus filas (la tabla
//                               «Valor de cada propuesta»): el encabezado no se
//                               queda solo al pie y se repite si el grupo sigue
//
// Sin esas marcas no toca nada.

// Filas que como minimo acompañan al titulo cuando la tabla empieza debajo de
// otra cosa: con una sola queda un muñon al pie de la hoja.
export const MINIMO_FILAS = 2;
// Lo mas que crece una fila al repartir el sobrante de la hoja.
const TOPE_ESTIRAR_PX = 16;
// Respiro para que el redondeo no pegue la tabla contra el pie.
const RESPIRO_PX = 6;
const TEXTO_CONTINUA = "Continúa en la página siguiente";

const esFila = (fila, tipo) => fila.getAttribute?.("data-fila") === tipo;
const cuerpoDe = (nodo) => nodo?.querySelector?.("tbody") || null;
const hijosDe = (nodo) => [...(nodo?.children || [])];

/** Clave de la tabla partible que lleva un bloque, o "" si no lleva ninguna. */
export const claveDeTabla = (bloque) =>
  bloque?.querySelector?.("[data-tabla-larga]")?.getAttribute("data-tabla-larga") || "";

function tablasDe(doc) {
  const tablas = new Map();
  for (const parte of doc.querySelectorAll("[data-tabla-larga]")) {
    const clave = parte.getAttribute("data-tabla-larga");
    if (!tablas.has(clave)) tablas.set(clave, []);
    tablas.get(clave).push(parte);
  }
  return tablas;
}

const tituloDe = (parte) => hijosDe(parte.parentElement).find((h) => h.hasAttribute?.("data-titulo-tabla")) || null;

// Alto real de lo puesto en la hoja: del borde de arriba del primer bloque al
// de abajo del ultimo, con sus margenes.
function altoContenido(caja, ventana) {
  const hijos = hijosDe(caja);
  if (!hijos.length) return 0;
  const primero = hijos[0];
  const ultimo = hijos[hijos.length - 1];
  let alto = ultimo.getBoundingClientRect().bottom - primero.getBoundingClientRect().top;
  if (ventana?.getComputedStyle) {
    alto += Math.max(0, parseFloat(ventana.getComputedStyle(primero).marginTop) || 0);
    alto += Math.max(0, parseFloat(ventana.getComputedStyle(ultimo).marginBottom) || 0);
  }
  return alto;
}

// Quita una parte que ya no hace falta: su hoja entera si era una hoja propia
// de la tabla, o solo su bloque si iba con mas cosas.
function quitarParte(parte) {
  const hoja = parte.closest(".page");
  const bloque = parte.closest('[data-rol="contenido"]');
  if (bloque) {
    const caja = bloque.parentElement;
    bloque.remove();
    if (hoja && caja && !caja.children.length) hoja.remove();
    return;
  }
  if (hoja) hoja.remove();
}

// Una fila que se estiro en un reparto anterior vuelve a su alto normal.
function soltarFila(fila) {
  for (const celda of hijosDe(fila)) {
    if (!celda.style) continue;
    celda.style.paddingTop = "";
    celda.style.paddingBottom = "";
  }
}

/**
 * Junta todas las partes de cada tabla larga en un solo bloque que fluye con
 * lo que venga antes y despues. Las hojas propias de la tabla desaparecen: las
 * vuelve a abrir `repaginarHojas` donde haga falta.
 *
 * @param {Document} doc  Documento ya dibujado.
 * @param {object} opciones
 * @param {Window} [opciones.ventana]
 * @param {(hoja: Element, ventana: Window) => number} opciones.altoUtilDe
 *   Alto disponible para el contenido de una hoja. Si no se puede medir no se
 *   toca la tabla: se queda con el reparto con que vino.
 * @returns {{unidas:number}} tablas que quedaron listas para partirse.
 */
export function unirTablasLargas(doc, { ventana, altoUtilDe } = {}) {
  const resultado = { unidas: 0 };
  if (!doc?.querySelectorAll || typeof altoUtilDe !== "function") return resultado;
  const win = ventana || doc.defaultView;

  for (const partes of tablasDe(doc).values()) {
    const ultima = partes[partes.length - 1];
    const previas = partes.slice(0, -1);
    const bloque = ultima.closest('[data-rol="contenido"]');
    const hoja = ultima.closest(".page");
    const cuerpo = cuerpoDe(ultima);
    if (!bloque || !hoja || !cuerpo || !hoja.hasAttribute("data-flujo")) continue;
    if (previas.some((p) => !cuerpoDe(p) || !p.closest(".page"))) continue;
    if (!(altoUtilDe(hoja, win) > 200)) continue;

    // Los items de las partes anteriores suben, en orden, delante de los que
    // ya traia la ultima.
    const primera = cuerpo.children[0] || null;
    for (const parte of previas) {
      for (const fila of hijosDe(cuerpoDe(parte))) {
        if (esFila(fila, "item")) cuerpo.insertBefore(fila, primera);
      }
    }
    for (const fila of hijosDe(cuerpo)) {
      if (esFila(fila, "continua") || fila.hasAttribute?.("data-copia")) fila.remove();
      else soltarFila(fila);
    }
    previas.forEach(quitarParte);

    // Sin las hojas de la tabla de por medio, el tramo de la ultima parte
    // queda pegado al de antes: pasan a ser uno solo y se reparten juntos.
    if (previas.length) {
      const idPropio = hoja.getAttribute("data-flujo");
      const idAntes = hoja.previousElementSibling?.getAttribute?.("data-flujo");
      if (idAntes && idAntes !== idPropio) {
        for (const otra of doc.querySelectorAll(".page")) {
          if (otra.getAttribute("data-flujo") === idPropio) otra.setAttribute("data-flujo", idAntes);
        }
      }
    }

    const titulo = tituloDe(ultima);
    if (titulo) titulo.textContent = titulo.getAttribute("data-titulo-tabla");
    bloque.setAttribute("data-tabla-partible", "1");
    resultado.unidas += 1;
  }

  return resultado;
}

// El encabezado de un grupo de filas (la propuesta, en la tabla resumen) y
// las filas que le pertenecen.
const esEncabezado = (fila) => Boolean(fila?.hasAttribute?.("data-encabezado-grupo"));

// Cuando el corte cae en mitad de un grupo, la hoja siguiente repite su
// encabezado con «(continuación)» y sin el valor, que ya se leyo arriba.
function copiaDeEncabezado(encabezado) {
  const copia = encabezado.cloneNode(true);
  const yaEraCopia = copia.hasAttribute("data-copia");
  copia.setAttribute("data-copia", "1");
  const nombre = copia.querySelector("strong");
  if (nombre && !yaEraCopia) nombre.textContent = `${nombre.textContent} (continuación)`;
  const celdas = hijosDe(copia);
  if (celdas.length > 1) celdas[celdas.length - 1].textContent = "";
  return copia;
}

function filaContinua(doc, columnas) {
  const fila = doc.createElement("tr");
  fila.setAttribute("class", "soft-row");
  fila.setAttribute("data-fila", "continua");
  const celda = doc.createElement("td");
  celda.setAttribute("colspan", String(columnas || 5));
  celda.setAttribute("class", "t-right");
  celda.textContent = TEXTO_CONTINUA;
  fila.appendChild(celda);
  return fila;
}

/**
 * Deja en la hoja las filas de la tabla que quepan, cerradas con «Continúa en
 * la página siguiente», y devuelve un bloque gemelo con las que sobraron y los
 * totales. Los totales nunca quedan solos: los acompaña al menos un item.
 *
 * @param {Element} bloque  Bloque con la tabla. No debe estar puesto en la hoja.
 * @param {object} opciones
 * @param {Element} opciones.caja  Contenido de la hoja donde se esta colocando.
 * @param {() => boolean} opciones.cabe  ¿Lo puesto en `caja` cabe en la hoja?
 * @param {number} [opciones.minimo]  Items que como minimo deben quedar aqui.
 * @returns {Element|null} el resto, o null si no se partio (el bloque queda
 *   entero y fuera de la hoja, como llego).
 */
export function partirTabla(bloque, { caja, cabe, minimo = MINIMO_FILAS } = {}) {
  const cuerpo = cuerpoDe(bloque?.querySelector?.("[data-tabla-larga]"));
  const doc = bloque?.ownerDocument;
  if (!cuerpo || !caja || !doc?.createElement || typeof cabe !== "function") return null;

  const filas = hijosDe(cuerpo);
  const items = filas.filter((f) => esFila(f, "item"));
  const cierre = filas.filter((f) => !esFila(f, "item") && !esFila(f, "continua"));
  if (items.length < 2) return null;

  const deshacer = () => {
    if (bloque.parentElement === caja) caja.removeChild(bloque);
    hijosDe(cuerpo).forEach((f) => cuerpo.removeChild(f));
    filas.forEach((f) => cuerpo.appendChild(f));
    return null;
  };

  const continua = filaContinua(doc, bloque.querySelectorAll("th").length);
  hijosDe(cuerpo).forEach((f) => cuerpo.removeChild(f));
  cuerpo.appendChild(continua);
  caja.appendChild(bloque);

  let puestos = 0;
  if (cabe()) {
    while (puestos < items.length) {
      cuerpo.insertBefore(items[puestos], continua);
      if (!cabe()) {
        cuerpo.removeChild(items[puestos]);
        break;
      }
      puestos += 1;
    }
  }
  // Cupieron todos los items pero no los totales: baja uno a acompañarlos.
  if (puestos === items.length) {
    puestos -= 1;
    cuerpo.removeChild(items[puestos]);
  }
  // El encabezado de un grupo no se queda al pie sin ninguna de sus filas.
  while (puestos > 0 && esEncabezado(items[puestos - 1])) {
    puestos -= 1;
    cuerpo.removeChild(items[puestos]);
  }
  if (puestos < Math.max(1, minimo)) return deshacer();

  const sobrantes = items.slice(puestos);
  const grupo = sobrantes[0]?.getAttribute?.("data-grupo");
  if (grupo != null) {
    const encabezado = items.slice(0, puestos).reverse()
      .find((f) => f.getAttribute("data-encabezado-grupo") === grupo);
    if (encabezado) sobrantes.unshift(copiaDeEncabezado(encabezado));
  }

  // El gemelo se copia con titulo y encabezado de columnas; sus filas son las
  // que sobraron, y detras los totales.
  const resto = bloque.cloneNode(true);
  const cuerpoResto = cuerpoDe(resto);
  if (!cuerpoResto) return deshacer();
  hijosDe(cuerpoResto).forEach((f) => cuerpoResto.removeChild(f));
  [...sobrantes, ...cierre].forEach((f) => cuerpoResto.appendChild(f));
  return resto;
}

/** Pone «· Parte k de N» en el titulo de cada parte, o lo quita si quedo una. */
export function numerarPartes(doc) {
  if (!doc?.querySelectorAll) return;
  for (const partes of tablasDe(doc).values()) {
    partes.forEach((parte, k) => {
      const titulo = tituloDe(parte);
      if (!titulo) return;
      const base = titulo.getAttribute("data-titulo-tabla");
      titulo.textContent = partes.length > 1 ? `${base} · Parte ${k + 1} de ${partes.length}` : base;
    });
  }
}

/**
 * Reparte entre las filas lo que sobro al pie de cada hoja donde la tabla
 * continua, para que llegue hasta el pie en vez de dejar una franja en blanco.
 * Cada fila crece como mucho TOPE_ESTIRAR_PX; si la medida no cuadra se deshace.
 *
 * @returns {number} hojas donde se estiro la tabla.
 */
export function estirarTablas(doc, { ventana, altoUtilDe } = {}) {
  if (!doc?.querySelectorAll || typeof altoUtilDe !== "function") return 0;
  const win = ventana || doc.defaultView;
  if (!win?.getComputedStyle) return 0;
  let estiradas = 0;

  for (const parte of doc.querySelectorAll("[data-tabla-larga]")) {
    const filas = hijosDe(cuerpoDe(parte));
    if (!filas.some((f) => esFila(f, "continua"))) continue;
    const items = filas.filter((f) => esFila(f, "item"));
    const hoja = parte.closest(".page");
    const caja = hoja?.querySelector(".page-content");
    const bloque = parte.closest('[data-rol="contenido"]');
    // Solo si la tabla es lo ultimo de la hoja: si no, el sobrante no es suyo.
    if (!items.length || !caja || !bloque || caja.children[caja.children.length - 1] !== bloque) continue;

    const util = altoUtilDe(hoja, win);
    if (!(util > 200)) continue;
    const libre = util - altoContenido(caja, win) - RESPIRO_PX;
    const extra = Math.min(TOPE_ESTIRAR_PX, Math.floor(libre / items.length));
    if (!(extra >= 2)) continue;

    const celdas = items.flatMap((f) => hijosDe(f)).filter((c) => c.style);
    const antes = celdas.map((c) => [c.style.paddingTop, c.style.paddingBottom]);
    for (const celda of celdas) {
      const estilo = win.getComputedStyle(celda);
      celda.style.paddingTop = `${(parseFloat(estilo.paddingTop) || 0) + extra / 2}px`;
      celda.style.paddingBottom = `${(parseFloat(estilo.paddingBottom) || 0) + extra / 2}px`;
    }
    if (altoContenido(caja, win) > util) {
      celdas.forEach((c, i) => { [c.style.paddingTop, c.style.paddingBottom] = antes[i]; });
      continue;
    }
    estiradas += 1;
  }

  return estiradas;
}
