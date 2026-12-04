// Llena cada hoja de una tabla de precios larga antes de pasar a la
// siguiente, MIDIENDO el documento ya dibujado.
//
// ── Por que hace falta ───────────────────────────────────────────────────
//
// La cotizacion decide cuantos items van en cada hoja contando renglones a
// ojo (cotizacionPrint.js, planificarItems) y, para no pasarse, reparte
// parejo y con holgura. Con doce items salian siete en una hoja y cinco en la
// otra: la primera quedaba con media hoja en blanco debajo de «Continúa en la
// página siguiente». Las hojas intermedias de la tabla son fijas, asi que
// `repaginarHojas` no las toca.
//
// Aqui no se estima nada: se sube a cada hoja, una por una, la primera fila
// de la parte siguiente mientras quepa. Si al final en la ultima parte solo
// queda un item con los totales, se intenta subir todo -item, subtotal, IVA y
// total-: si cabe, la tabla queda en una sola hoja; si no, se queda como va.
//
// ── Que espera encontrar ─────────────────────────────────────────────────
//
// Marcas puestas por cotizacionPrint.js:
//   [data-tabla-larga="clave"]  cada parte de una misma tabla, en orden
//   tr[data-fila="item"]        fila de un item (se puede mover)
//   tr[data-fila="total"]       subtotal, utilidad, IVA y total (ultima parte)
//   tr[data-fila="continua"]    el aviso de «continúa» (partes intermedias)
//   [data-titulo-tabla="…"]     el titulo de la parte; guarda el texto base
//
// Sin esas marcas no toca nada. Se llama antes de `repaginarHojas`, que
// despues vuelve a acomodar lo que sigue a la tabla (condiciones, firma).

// Pixeles de respiro para que el redondeo no pegue la tabla contra el pie.
const RESPIRO_PX = 4;

const filasDe = (parte) => [...(parte.querySelector("tbody")?.children || [])];
const esFila = (fila, tipo) => fila.getAttribute?.("data-fila") === tipo;
const filasItem = (parte) => filasDe(parte).filter((f) => esFila(f, "item"));

// Alto real de lo puesto en la hoja: del borde de arriba del primer bloque al
// de abajo del ultimo, con sus margenes.
function altoContenido(caja, ventana) {
  const hijos = [...caja.children];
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

// Quita una parte que se quedo sin filas: su hoja entera si era una hoja
// propia de la tabla, o solo su bloque si iba con mas cosas.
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

/**
 * @param {Document} doc  Documento ya dibujado.
 * @param {object} opciones
 * @param {Window} [opciones.ventana]  Ventana dueña de `doc`.
 * @param {(hoja: Element, ventana: Window) => number} opciones.altoUtilDe
 *   Alto disponible para el contenido de una hoja, en pixeles.
 * @returns {{movidas:number, fundidas:number}} filas que cambiaron de hoja y
 *   tablas que quedaron en una sola.
 */
export function rellenarTablasLargas(doc, { ventana, altoUtilDe } = {}) {
  const resultado = { movidas: 0, fundidas: 0 };
  if (!doc?.querySelectorAll || typeof altoUtilDe !== "function") return resultado;
  const win = ventana || doc.defaultView;

  const tablas = new Map();
  for (const parte of doc.querySelectorAll("[data-tabla-larga]")) {
    const clave = parte.getAttribute("data-tabla-larga");
    if (!tablas.has(clave)) tablas.set(clave, []);
    tablas.get(clave).push(parte);
  }

  for (const partes of tablas.values()) {
    if (partes.length < 2) continue;
    const ultima = partes[partes.length - 1];
    let cambios = 0;
    let fundida = false;

    for (let i = 0; i < partes.length - 1 && !fundida; i += 1) {
      const parte = partes[i];
      const hoja = parte.closest(".page");
      const contenido = hoja?.querySelector(".page-content");
      const cuerpo = parte.querySelector("tbody");
      const continua = filasDe(parte).find((f) => esFila(f, "continua"));
      // Una parte que ya se quedo sin items (los subio la hoja anterior) no
      // pide mas: se va a quitar.
      if (!hoja || !contenido || !cuerpo || !continua || !filasItem(parte).length) continue;

      const util = altoUtilDe(hoja, win) - RESPIRO_PX;
      if (!(util > 200)) continue;
      const cabe = () => altoContenido(contenido, win) <= util;
      // Si ya viene pasada no se le suma nada.
      if (!cabe()) continue;

      for (;;) {
        const donante = partes.slice(i + 1).find((p) => filasItem(p).length);
        if (!donante) break;
        const cuerpoDonante = donante.querySelector("tbody");
        const items = filasItem(donante);

        if (donante === ultima && items.length === 1) {
          // Queda un solo item con los totales: o sube todo y la tabla
          // termina aqui, o no se mueve. Los totales nunca van solos.
          const resto = filasDe(donante);
          cuerpo.removeChild(continua);
          resto.forEach((fila) => cuerpo.appendChild(fila));
          if (cabe()) {
            fundida = true;
            cambios += 1;
            resultado.fundidas += 1;
          } else {
            resto.forEach((fila) => cuerpoDonante.appendChild(fila));
            cuerpo.appendChild(continua);
          }
          break;
        }

        const fila = items[0];
        cuerpo.insertBefore(fila, continua);
        if (!cabe()) {
          cuerpoDonante.insertBefore(fila, cuerpoDonante.firstChild);
          break;
        }
        cambios += 1;
      }
    }

    if (!cambios) continue;
    resultado.movidas += cambios;

    // Fuera las partes que quedaron vacias; las que siguen se renumeran.
    const vivas = [];
    for (const parte of partes) {
      const tieneFilas = filasDe(parte).some((f) => esFila(f, "item") || esFila(f, "total"));
      if (tieneFilas) vivas.push(parte);
      else quitarParte(parte);
    }
    vivas.forEach((parte, k) => {
      const titulo = [...(parte.parentElement?.children || [])].find((h) => h.hasAttribute?.("data-titulo-tabla"));
      if (!titulo) return;
      const base = titulo.getAttribute("data-titulo-tabla");
      titulo.textContent = vivas.length > 1 ? `${base} · Parte ${k + 1} de ${vivas.length}` : base;
    });
  }

  return resultado;
}
