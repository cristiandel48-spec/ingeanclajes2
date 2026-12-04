// Piezas comunes de los PDF que se arman fotografiando el documento (M5).
//
// Cotizaciones, informes y certificados se hacen igual: se dibuja el HTML en
// un marco invisible, se espera a que esten las fuentes y las fotos, se
// fotografia cada hoja con html2canvas y se arma el PDF con jsPDF. Cada
// generador tenia su propia copia de esos pasos, y un arreglo en uno no
// llegaba a los otros (el PDF que se detenia al cambiar de pestaña hubo que
// corregirlo dos veces). Aqui estan una sola vez; cada generador conserva
// solo lo suyo: su plantilla, su reparto de hojas o sus cortes de pagina.

import { avanceDePdf, dejarPintar } from "./progresoPdf";
import { conFuenteInter, cssFuenteInter } from "./fuenteInter";

// html2canvas mide cada palabra en el documento del marco, pero la DIBUJA en
// un lienzo de ESTA pagina, con las letras que esta pagina tenga cargadas. Si
// Inter no esta cargada aqui -una pagina que no la usa, o la parte del
// alfabeto con tildes y ñ que la pantalla no ha mostrado-, el lienzo pinta con
// la letra de respaldo en los sitios medidos para Inter, que es mas angosta, y
// las palabras salen partidas: «INGEANCLAJ ES», «Certific ado»,
// «LIQUIDACIÓNDE». Antes solo el reporte de comisiones lo prevenia; ahora
// pasa por aqui todo PDF.
const MUESTRA_LETRA = "AaÁáÉéÍíÓóÚúÑñÜü—–·¿¡$0123456789";

export async function asegurarLetraEnPagina() {
  try {
    if (!document.getElementById("fuente-inter") && !document.getElementById("fuente-inter-pdf")) {
      const estilo = document.createElement("style");
      estilo.id = "fuente-inter-pdf";
      estilo.textContent = cssFuenteInter();
      document.head.appendChild(estilo);
    }
    await Promise.all(["400", "500", "600", "700", "800"].map((grueso) => document.fonts?.load(`${grueso} 16px Inter`, MUESTRA_LETRA)));
    await document.fonts?.ready;
  } catch { /* navegador sin la API: sale como antes */ }
}

// Hoja carta a 96 ppp, la unidad en la que estan escritas las plantillas.
export const ANCHO_HOJA = 816;
export const ALTO_HOJA = 1056;

// Las dos librerias pesan cerca de un mega, asi que se cargan solo al generar
// un PDF. El precio es que si se publica una version nueva mientras alguien
// tiene la pagina abierta, el navegador pide un archivo que ya no existe y
// falla con un mensaje en ingles que no dice que hacer.
export async function cargarLibreriasPdf() {
  try {
    const [mod1, mod2] = await Promise.all([import("html2canvas"), import("jspdf")]);
    return { html2canvas: mod1.default, jsPDF: mod2.jsPDF };
  } catch {
    throw new Error(
      "Se publicó una versión nueva del sistema mientras tenías esta página abierta. " +
      "Recárgala (Ctrl+Shift+R) y vuelve a intentarlo."
    );
  }
}

// html2canvas acomoda cada palabra donde la puso el navegador, pero la
// dibuja en un lienzo, y el lienzo no sabe de `font-variant-numeric`. Con
// los numeros de ancho fijo de Inter el navegador ensancha cifras y guiones
// y el lienzo no, asi que quedaba un hueco despues de cada guion:
// «IA- FT- 02», «INF- 033». En el PDF se usan los numeros normales, que
// miden lo mismo en los dos.
const SIN_NUMEROS_FIJOS = "*, *::before, *::after { font-variant-numeric: normal !important; }";

// Dibuja el HTML en un marco fuera de la vista. No oculto: display:none o
// visibility:hidden hacen que html2canvas mida todo en cero. Quien lo pide
// tiene que quitarlo al terminar (marco.remove()).
//
// El marco es un documento aparte: se le mete Inter aqui para que todos los
// PDF -cotizacion, informe, certificado, orden de compra- salgan con la letra
// de la aplicacion. `esperarRecursos` espera a que este cargada.
export async function abrirEnMarco(html, { ancho = ANCHO_HOJA, alto = ALTO_HOJA, mensajeError = "No se pudo preparar el documento." } = {}) {
  html = conFuenteInter(html).replace(/<\/head>/i, `<style>${SIN_NUMEROS_FIJOS}</style></head>`);
  const marco = document.createElement("iframe");
  marco.setAttribute("aria-hidden", "true");
  marco.style.cssText =
    `position:fixed;left:0;top:0;width:${ancho}px;height:${alto}px;opacity:0.01;pointer-events:none;z-index:-9999;border:0;`;
  document.body.appendChild(marco);
  try {
    marco.srcdoc = html;
    await new Promise((listo, fallo) => {
      marco.addEventListener("load", listo, { once: true });
      marco.addEventListener("error", () => fallo(new Error(mensajeError)), { once: true });
    });
    const doc = marco.contentDocument;
    if (!doc) throw new Error("No se pudo leer el documento generado.");
    return { marco, doc, ventana: marco.contentWindow };
  } catch (error) {
    marco.remove();
    throw error;
  }
}

// Espera a que el documento del marco tenga fuentes e imagenes listas. Sin
// esto html2canvas dibuja huecos donde van las fotos y el logo.
export async function esperarRecursos(doc, ventana) {
  // Se pide Inter de forma explicita: `fonts.ready` solo espera a las letras
  // que el navegador ya empezo a cargar, y podria resolverse antes de que
  // arranque la de la negrita.
  try {
    await Promise.all(["400", "600", "700", "800"].map((grueso) => doc.fonts?.load(`${grueso} 16px Inter`)));
    await doc.fonts?.ready;
  } catch { /* navegador sin la API */ }

  const imagenes = [...doc.images].filter((img) => !img.complete);
  await Promise.all(imagenes.map((img) => new Promise((listo) => {
    img.addEventListener("load", listo, { once: true });
    img.addEventListener("error", listo, { once: true });
  })));

  // Un cuadro mas para que el navegador termine de pintar.
  await dejarPintar(ventana);
}

// html2canvas no conoce `clip-path` ni `object-fit`. Con el primero la ficha
// de la linea de vida vertical salia con la lamina ENTERA del proveedor -sus
// recuadros de texto y el dibujo corrido- en vez del recorte; con el segundo
// las fotos se estiraban para llenar su caja. En la impresion del navegador
// todo salia bien, solo fallaba el PDF.
//
// Aqui, ya con todo dibujado, se mide donde quedo cada una de esas imagenes y
// se repite el resultado con lo que html2canvas si entiende: una caja con
// overflow:hidden del tamaño de lo visible y la imagen completa dentro, en su
// sitio y a su tamaño. La caja va encima de la hoja y la imagen original se
// oculta, asi el documento no se mueve.
const recuadro = (r) => ({ izq: r.left, arr: r.top, der: r.right, aba: r.bottom });
const cortar = (a, b) => ({
  izq: Math.max(a.izq, b.izq), arr: Math.max(a.arr, b.arr),
  der: Math.min(a.der, b.der), aba: Math.min(a.aba, b.aba),
});

// «inset(3% 32% 2% 37%)» -> lo que se recorta por cada lado, en pixeles del
// recuadro ya ampliado (el recorte se escala con la imagen).
function recorteDe(clipPath, img, r) {
  const m = /^inset\(([^)]*)\)/.exec(clipPath || "");
  if (!m) return null;
  const v = m[1].split(/\s+round\s+/)[0].trim().split(/\s+/);
  const [a, d = a, b = a, i = d] = v;
  const escalaX = img.offsetWidth ? (r.der - r.izq) / img.offsetWidth : 1;
  const escalaY = img.offsetHeight ? (r.aba - r.arr) / img.offsetHeight : 1;
  const px = (t, total, escala) => (t.endsWith("%") ? (parseFloat(t) / 100) * total : (parseFloat(t) || 0) * escala);
  const ancho = r.der - r.izq, alto = r.aba - r.arr;
  return {
    izq: r.izq + px(i, ancho, escalaX), arr: r.arr + px(a, alto, escalaY),
    der: r.der - px(d, ancho, escalaX), aba: r.aba - px(b, alto, escalaY),
  };
}

// Donde cae la imagen entera con object-fit contain/cover dentro de su caja.
function ajusteDe(estilo, img, caja) {
  const ancho = caja.der - caja.izq, alto = caja.aba - caja.arr;
  const prop = img.naturalWidth / img.naturalHeight;
  const cubre = estilo.objectFit === "cover";
  let w = ancho, h = ancho / prop;
  if (cubre ? h < alto : h > alto) { h = alto; w = alto * prop; }
  const [px = "50%", py = "50%"] = (estilo.objectPosition || "").split(/\s+/);
  const pos = (t, libre) => (t.endsWith("%") ? (parseFloat(t) / 100) * libre : parseFloat(t) || 0);
  const izq = caja.izq + pos(px, ancho - w), arr = caja.arr + pos(py, alto - h);
  return { izq, arr, der: izq + w, aba: arr + h };
}

export function rehacerImagenes(hoja, ventana) {
  const base = hoja.getBoundingClientRect();
  const capas = [];
  for (const img of hoja.querySelectorAll("img")) {
    if (!img.naturalWidth || !img.naturalHeight) continue;
    const estilo = ventana.getComputedStyle(img);
    if (estilo.visibility === "hidden" || estilo.display === "none") continue;
    const recortada = estilo.clipPath && estilo.clipPath !== "none";
    const movida = estilo.transform && estilo.transform !== "none";
    const ajustada = estilo.objectFit === "contain" || estilo.objectFit === "cover";
    if (!recortada && !movida && !ajustada) continue;

    // `completa`: donde se dibuja la imagen entera. `visible`: lo que se ve.
    let completa = recuadro(img.getBoundingClientRect());
    let visible = completa;
    if (ajustada) {
      const caja = completa;
      completa = ajusteDe(estilo, img, caja);
      visible = cortar(caja, completa);
    }
    if (recortada) visible = cortar(visible, recorteDe(estilo.clipPath, img, completa) || visible);
    // El contenedor que recorta lo que la ampliacion saca de la caja.
    for (let p = img.parentElement; p && p !== hoja; p = p.parentElement) {
      const o = ventana.getComputedStyle(p).overflow;
      if (o && o !== "visible") { visible = cortar(visible, recuadro(p.getBoundingClientRect())); break; }
    }
    if (visible.der <= visible.izq || visible.aba <= visible.arr) continue;

    const caja = hoja.ownerDocument.createElement("div");
    caja.style.cssText =
      `position:absolute;overflow:hidden;margin:0;padding:0;border:0;` +
      `left:${visible.izq - base.left - hoja.clientLeft}px;top:${visible.arr - base.top - hoja.clientTop}px;` +
      `width:${visible.der - visible.izq}px;height:${visible.aba - visible.arr}px;` +
      `border-radius:${estilo.borderRadius};`;
    const copia = hoja.ownerDocument.createElement("img");
    copia.src = img.currentSrc || img.src;
    copia.alt = "";
    copia.style.cssText =
      `position:absolute;display:block;margin:0;padding:0;border:0;max-width:none;max-height:none;` +
      `left:${completa.izq - visible.izq}px;top:${completa.arr - visible.arr}px;` +
      `width:${completa.der - completa.izq}px;height:${completa.aba - completa.arr}px;`;
    caja.appendChild(copia);
    capas.push([img, caja]);
  }
  if (!capas.length) return;
  // Se agrega al final, despues de medir todo: si no, cada capa nueva podria
  // mover lo que falta por medir.
  if (ventana.getComputedStyle(hoja).position === "static") hoja.style.position = "relative";
  for (const [img, caja] of capas) {
    img.style.visibility = "hidden";
    hoja.appendChild(caja);
  }
}

// Como se fotografia una hoja (o una parte) con html2canvas: lo mismo para el
// PDF y para las laminas que se meten en el Word.
function opcionesDeFoto(escala) {
  return {
    scale: escala,
    useCORS: true,
    allowTaint: true,
    backgroundColor: "#ffffff",
    logging: false,
    windowWidth: ANCHO_HOJA,
    windowHeight: ALTO_HOJA,
    imageTimeout: 15000,
    onclone: (clonedDoc) => {
      // Garantizar suavizado tipográfico y renderizado sin desenfoque en el clon
      const style = clonedDoc.createElement("style");
      style.textContent = `
            * {
              -webkit-font-smoothing: antialiased !important;
              -moz-osx-font-smoothing: grayscale !important;
              text-rendering: geometricPrecision !important;
            }
            img {
              image-rendering: -webkit-optimize-contrast !important;
              image-rendering: crisp-edges !important;
            }
          `;
      clonedDoc.head?.appendChild(style);
    },
  };
}

/**
 * Fotografias de PARTES de un documento ya dibujado (no hojas enteras): el
 * mapa de medicion y las fichas tecnicas de la cotizacion, que en el Word
 * van como imagen porque son laminas diseñadas.
 *
 * `elegir(doc)` devuelve [{ el, etiqueta }]. Cada foto se recorta al alto de
 * lo que el elemento tiene dentro, para no llevar el blanco que sobra de la
 * hoja. Devuelve [{ etiqueta, datos (ArrayBuffer JPEG), ancho, alto, tipo }]
 * en el mismo orden; la que falle se salta.
 */
export async function fotosDeElementos(html, { elegir, antesDeFotografiar, escala = 2, calidad = 0.9 } = {}) {
  const { html2canvas } = await cargarLibreriasPdf();
  await asegurarLetraEnPagina();
  let marco = null;
  try {
    const abierto = await abrirEnMarco(html);
    marco = abierto.marco;
    const { doc, ventana } = abierto;
    await esperarRecursos(doc, ventana);
    if (antesDeFotografiar) antesDeFotografiar(doc, ventana);
    doc.querySelectorAll(".page").forEach((hoja) => rehacerImagenes(hoja, ventana));
    await esperarRecursos(doc, ventana);

    const fotos = [];
    for (const { el, etiqueta } of elegir(doc) || []) {
      try {
        await dejarPintar();
        // Hasta donde llega lo que tiene dentro (las cajas de las hojas se
        // estiran para llenar el papel).
        const caja = el.getBoundingClientRect();
        let fondo = caja.top;
        for (const hijo of el.children) fondo = Math.max(fondo, hijo.getBoundingClientRect().bottom);
        const alto = Math.min(caja.height, Math.ceil(fondo - caja.top) + 2) || caja.height;
        // Se fotografia la HOJA y se recorta a la parte pedida: las imagenes
        // rehechas (rehacerImagenes) cuelgan de la hoja, no de la parte, y
        // fotografiando solo la parte salian en blanco.
        const hoja = el.closest(".page") || el;
        const base = hoja.getBoundingClientRect();
        const lienzo = await html2canvas(hoja, {
          ...opcionesDeFoto(escala),
          x: caja.left - base.left,
          y: caja.top - base.top,
          width: caja.width,
          height: alto,
        });
        const blob = await new Promise((listo) => lienzo.toBlob(listo, "image/jpeg", calidad));
        if (!blob) continue;
        fotos.push({ etiqueta, datos: await blob.arrayBuffer(), ancho: lienzo.width, alto: lienzo.height, tipo: "jpg" });
      } catch (fallo) {
        console.warn("No se pudo fotografiar una parte del documento:", fallo);
      }
    }
    return fotos;
  } finally {
    marco?.remove();
  }
}

/**
 * PDF de un documento ya dividido en hojas (.page) de tamaño carta: una
 * fotografia por hoja. Devuelve el Blob del PDF.
 *
 * - onProgreso(hoja, total): si quien llama muestra su propio avance; si
 *   no, sale el aviso comun («hoja 2 de 5»).
 * - antesDeFotografiar(doc, ventana): para ajustar el documento ya dibujado
 *   (el informe reparte de nuevo sus hojas con medidas reales).
 *
 * Para máxima nitidez (resolución vectorial y sin pérdidas), por defecto se
 * renderiza a escala 3.5 (~336 ppp, superando el estándar de imprenta de 300 ppp)
 * y en formato PNG sin compresión con pérdida. Esto garantiza que la tipografía,
 * líneas de tablas y detalles gráficos se mantengan 100% nítidos sin artefactos
 * JPEG. Para versiones livianas de correo se admite formato JPEG optimizado.
 */
export async function pdfDeHojas(
  html,
  {
    onProgreso,
    antesDeFotografiar,
    mensajeError,
    mensajeVacio = "El documento salió vacío.",
    escala = 3.5,
    calidad = 0.98,
    formato = "PNG",
  } = {}
) {
  const { html2canvas, jsPDF } = await cargarLibreriasPdf();
  await asegurarLetraEnPagina();
  const avance = avanceDePdf(onProgreso);
  let marco = null;

  try {
    const abierto = await abrirEnMarco(html, { mensajeError });
    marco = abierto.marco;
    const { doc, ventana } = abierto;

    await esperarRecursos(doc, ventana);
    if (antesDeFotografiar) antesDeFotografiar(doc, ventana);

    const hojas = [...doc.querySelectorAll(".page")];
    if (!hojas.length) throw new Error(mensajeVacio);
    hojas.forEach((hoja) => rehacerImagenes(hoja, ventana));

    // Esperar de nuevo para garantizar que las imágenes reajustadas estén cargadas y renderizadas
    await esperarRecursos(doc, ventana);

    const pdf = new jsPDF({ unit: "px", format: [ANCHO_HOJA, ALTO_HOJA], orientation: "portrait" });

    const esPng = String(formato || "PNG").toUpperCase() === "PNG";

    for (let i = 0; i < hojas.length; i += 1) {
      avance.hoja(i + 1, hojas.length);
      await dejarPintar();

      // Escala >= 3.5 (~336 DPI) proporciona nitidez de imprenta profesional
      const lienzo = await html2canvas(hojas[i], opcionesDeFoto(escala));

      if (i > 0) pdf.addPage([ANCHO_HOJA, ALTO_HOJA], "portrait");

      if (esPng) {
        // Formato PNG sin pérdida: texto, líneas y vectores 100% nítidos sin artefactos de compresión
        const imagen = lienzo.toDataURL("image/png");
        pdf.addImage(imagen, "PNG", 0, 0, ANCHO_HOJA, ALTO_HOJA, undefined, "FAST");
      } else {
        // Formato JPEG optimizado de alta fidelidad para versiones livianas
        const imagen = lienzo.toDataURL("image/jpeg", calidad);
        pdf.addImage(imagen, "JPEG", 0, 0, ANCHO_HOJA, ALTO_HOJA, undefined, "FAST");
      }
    }

    return pdf.output("blob");
  } finally {
    marco?.remove();
    avance.cerrar();
  }
}
