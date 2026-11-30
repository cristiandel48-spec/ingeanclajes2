// Genera el PDF de un documento de flujo continuo -certificacion,
// recertificacion, informe de actividades- garantizando que NUNCA se corten
// fotos, tablas, textos ni firmas entre paginas.

import { mostrarProgreso } from "./dialogos";
import { dejarPintar } from "./progresoPdf";
import { ALTO_HOJA, ANCHO_HOJA, abrirEnMarco, asegurarLetraEnPagina, cargarLibreriasPdf, esperarRecursos, pdfDeHojas, rehacerImagenes } from "./pdfHojas";
import { FUENTE } from "../styles/designTokens";

const PX_A_PT = 72 / 96;
const ESCALA_DIBUJO = 3.5;

const MARGEN = 40;
const ANCHO_UTIL = ANCHO_HOJA - MARGEN * 2;
const ALTO_UTIL = ALTO_HOJA - MARGEN * 2;
const HOJA_PT = [ANCHO_HOJA * PX_A_PT, ALTO_HOJA * PX_A_PT];

const HOJA_ESTILOS = `
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body {
    margin: 0;
    padding: 0;
    background: #fff;
    font-family: ${FUENTE} !important;
  }
  .doc-shell { background: #fff; border: 0 !important; padding: 0 !important; margin: 0 !important; width: 100% !important; }
  .doc-shell table { width: 100%; border-collapse: collapse; }
  img { max-width: 100%; }
`;

/**
 * Identifica todas las cajas visuales atómicas que NO deben partirse por la mitad.
 * Incluye filas de tablas (tr), tarjetas de fotos, encabezados de sección y bloques de firma.
 */
function obtenerCajasAtomicas(raiz) {
  const arriba = raiz.getBoundingClientRect().top;
  const cajas = [];

  // 1. Filas de tablas (tr)
  raiz.querySelectorAll("tr").forEach((tr) => {
    const r = tr.getBoundingClientRect();
    if (r.height > 0) {
      cajas.push({
        tipo: tr.closest("thead") ? "header" : "tr",
        top: Math.round(r.top - arriba),
        bottom: Math.round(r.bottom - arriba),
        height: Math.round(r.height),
      });
    }
  });

  // 2. Tarjetas de fotos (cada recuadro de foto con su imagen y comentario)
  raiz.querySelectorAll("img").forEach((img) => {
    const tarjeta = img.closest(".foto-card") || img.closest("div") || img;
    const r = tarjeta.getBoundingClientRect();
    if (r.height > 0) {
      cajas.push({
        tipo: "foto",
        top: Math.round(r.top - arriba),
        bottom: Math.round(r.bottom - arriba),
        height: Math.round(r.height),
      });
    }
  });

  // 3. Encabezados de sección y títulos
  raiz.querySelectorAll("div, h1, h2, h3, h4").forEach((el) => {
    const texto = String(el.textContent || "").trim();
    const esEncabezado =
      el.classList.contains("seccion-header") ||
      texto.startsWith("REGISTRO FOTOGRÁFICO") ||
      texto === "PERSONAL EN OBRA" ||
      texto === "RECOMENDACIONES" ||
      texto === "Informe de Actividades" ||
      texto.includes("INFORME DE ACTIVIDADES");

    if (esEncabezado) {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.height < 120) {
        cajas.push({
          tipo: "header",
          top: Math.round(r.top - arriba),
          bottom: Math.round(r.bottom - arriba),
          height: Math.round(r.height),
        });
      }
    }
  });

  // 4. Bloque de firma al final del documento
  const bloquesFirma = [...raiz.querySelectorAll("div")].filter(
    (el) =>
      el.classList.contains("firma-bloque") ||
      (el.textContent.includes("Cordialmente") && el.textContent.includes("ING."))
  );
  if (bloquesFirma.length) {
    const firmaEl = bloquesFirma[bloquesFirma.length - 1];
    const r = firmaEl.getBoundingClientRect();
    if (r.height > 0) {
      cajas.push({
        tipo: "firma",
        top: Math.round(r.top - arriba),
        bottom: Math.round(r.bottom - arriba),
        height: Math.round(r.height),
      });
    }
  }

  // Ordenar por posición vertical
  cajas.sort((a, b) => a.top - b.top || a.bottom - b.bottom);

  // Unificar cajas que están en la misma fila horizontal (ej. dos fotos lado a lado)
  const cajasUnificadas = [];
  for (const caja of cajas) {
    const ultima = cajasUnificadas[cajasUnificadas.length - 1];
    if (ultima && Math.abs(caja.top - ultima.top) < 24 && caja.tipo === ultima.tipo) {
      ultima.top = Math.min(ultima.top, caja.top);
      ultima.bottom = Math.max(ultima.bottom, caja.bottom);
      ultima.height = ultima.bottom - ultima.top;
    } else {
      cajasUnificadas.push({ ...caja });
    }
  }

  return cajasUnificadas;
}

/**
 * Calcula los cortes limpios de página para que ningún elemento quede mochado.
 */
function calcularCortesPagina(cajas, altoTotal, altoPagina) {
  const cortes = [];
  let desde = 0;

  while (desde < altoTotal - 10) {
    const topeIdeal = desde + altoPagina;

    if (topeIdeal >= altoTotal) {
      cortes.push(altoTotal);
      break;
    }

    let corteElegido = topeIdeal;
    let huboConflicto = false;

    for (let i = 0; i < cajas.length; i += 1) {
      const c = cajas[i];

      // Si la caja empieza después del tope ideal, no nos afecta en esta hoja
      if (c.top >= topeIdeal) break;

      // Si la caja empieza en esta hoja pero termina después del tope (estaría mocha)
      if (c.top >= desde && c.bottom > topeIdeal) {
        let candidato = c.top;

        // Regla contra títulos/encabezados huérfanos:
        // Si el elemento inmediatamente anterior es un encabezado que empezó en esta hoja,
        // no dejarlo solo al fondo de la hoja; pasarlo también a la siguiente página.
        if (i > 0) {
          const anterior = cajas[i - 1];
          if (
            anterior.tipo === "header" &&
            anterior.top >= desde &&
            anterior.bottom <= candidato &&
            candidato - anterior.top < 90
          ) {
            candidato = anterior.top;
          }
        }

        // Si el corte permite un avance razonable
        if (candidato > desde + 50) {
          corteElegido = candidato;
          huboConflicto = true;
          break;
        }
      }
    }

    // Si ninguna caja fue cortada directamente por topeIdeal, buscar el límite inferior
    // de la última caja que cabe completa para no dejar espacios en blanco innecesarios
    if (!huboConflicto) {
      const queCaben = cajas.filter((c) => c.bottom > desde && c.bottom <= topeIdeal);
      if (queCaben.length > 0) {
        const ultimaQueCabe = queCaben[queCaben.length - 1];
        if (topeIdeal - ultimaQueCabe.bottom < 40) {
          corteElegido = ultimaQueCabe.bottom;
        }
      }
    }

    // Asegurarse de que siempre se avanza hacia adelante
    if (corteElegido <= desde + 30) {
      corteElegido = Math.min(desde + altoPagina, altoTotal);
    }

    cortes.push(corteElegido);
    desde = corteElegido;
  }

  return cortes;
}

/**
 * Devuelve { blob, nombre } con el PDF del documento que hay en pantalla.
 *
 * @param {HTMLElement} nodo  El contenedor del documento (#pz).
 * @param {string} nombre     Nombre del archivo sin extensión.
 * @param {object} dibujo     Resolucion y formato de cada hoja. Por defecto,
 *   PNG a 336 ppp; ver DIBUJO_LIVIANO.
 */
export async function generarDocumentoPdf(nodo, nombre = "Documento", dibujo = {}) {
  const { escala: escalaDibujo = ESCALA_DIBUJO, formato = "PNG", calidad = 0.93 } = dibujo;
  const esPng = String(formato).toUpperCase() === "PNG";
  const imagenDe = (lienzo) => (esPng ? lienzo.toDataURL("image/png") : lienzo.toDataURL("image/jpeg", calidad));
  const tipoImagen = esPng ? "PNG" : "JPEG";
  if (!nodo) throw new Error("No se encontró el documento en pantalla.");

  const bleedLeft = Boolean(nodo?.getAttribute && nodo.getAttribute("data-bleed-left") === "true");
  const paginasPrev = nodo.querySelectorAll ? [...nodo.querySelectorAll(".doc-page, .page")] : [];

  // Documentos ya divididos en hojas independientes (ej. Certificación de Escaleras de 3 páginas):
  // usa `pdfDeHojas`, que actualiza el progreso por hoja (`avanceDePdf`), carga Inter, corrige
  // `object-fit` y fotografía cada `.page` sin desplazamientos ni bloqueo por lienzo contaminado.
  if (paginasPrev.length > 0) {
    const estilosMultiHoja = `
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        width: ${ANCHO_HOJA}px !important;
      }
      .doc-shell-multi {
        background: #ffffff !important;
        border: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        width: ${ANCHO_HOJA}px !important;
      }
      .doc-page, .page {
        width: ${ANCHO_HOJA}px !important;
        height: ${ALTO_HOJA}px !important;
        min-height: ${ALTO_HOJA}px !important;
        max-height: ${ALTO_HOJA}px !important;
        border: 0 !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        margin: 0 !important;
        padding: 0 !important;
        overflow: hidden !important;
        box-sizing: border-box !important;
        background: #ffffff !important;
      }
    `;
    const htmlMulti = `<!doctype html><html><head><meta charset="utf-8">
      <style>${HOJA_ESTILOS}${estilosMultiHoja}</style></head>
      <body>${nodo.outerHTML}</body></html>`;

    const blob = await pdfDeHojas(htmlMulti, {
      antesDeFotografiar: (doc) => {
        doc.querySelectorAll(".doc-page").forEach((el) => el.classList.add("page"));
      },
      mensajeError: "No se pudo preparar el documento para generar el PDF.",
      mensajeVacio: "El documento no contiene páginas para exportar.",
      escala: escalaDibujo,
      formato: tipoImagen,
      calidad,
    });
    return { blob, nombre: `${nombre}.pdf` };
  }

  const { html2canvas, jsPDF } = await cargarLibreriasPdf();
  // La letra cargada en esta pagina, como en pdfDeHojas.
  await asegurarLetraEnPagina();

  const anchoDoc = bleedLeft ? ANCHO_HOJA : ANCHO_UTIL;
  const margenX = bleedLeft ? 0 : MARGEN * PX_A_PT;
  const margenY = bleedLeft ? 0 : MARGEN * PX_A_PT;
  const altoMarco = bleedLeft ? ALTO_HOJA : Math.max(ALTO_HOJA, nodo.scrollHeight || 1000);

  const aviso = mostrarProgreso("Generando el PDF…");
  let marco = null;

  try {
    const estilosBleed = bleedLeft ? `
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #fff !important;
        width: ${ANCHO_HOJA}px !important;
        height: ${ALTO_HOJA}px !important;
        min-height: ${ALTO_HOJA}px !important;
        max-height: ${ALTO_HOJA}px !important;
        overflow: hidden !important;
        box-sizing: border-box !important;
      }
      .doc-shell, .doc-page {
        width: ${ANCHO_HOJA}px !important;
        height: ${ALTO_HOJA}px !important;
        min-height: ${ALTO_HOJA}px !important;
        max-height: ${ALTO_HOJA}px !important;
        border: 0 !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        margin: 0 !important;
        padding: 0 !important;
        overflow: hidden !important;
        box-sizing: border-box !important;
      }
    ` : "";

    const html = `<!doctype html><html><head><meta charset="utf-8">
      <style>${HOJA_ESTILOS}${estilosBleed}</style></head>
      <body>${nodo.outerHTML}</body></html>`;

    const abierto = await abrirEnMarco(html, { ancho: anchoDoc, alto: altoMarco });
    marco = abierto.marco;
    const { doc } = abierto;
    await esperarRecursos(doc, abierto.ventana);
    await new Promise((listo) => setTimeout(listo, 120));

    const raiz = doc.body.firstElementChild;
    if (!raiz) throw new Error("No se pudo leer el documento generado.");

    try {
      rehacerImagenes(raiz, abierto.ventana);
    } catch { /* ignore */ }

    const altoTotal = bleedLeft ? ALTO_HOJA : raiz.scrollHeight;

    await dejarPintar();
    const lienzo = await html2canvas(raiz, {
      scale: escalaDibujo,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      windowWidth: anchoDoc,
      windowHeight: altoTotal,
    });

    const pdf = new jsPDF({ unit: "pt", format: HOJA_PT, orientation: "portrait" });

    if (bleedLeft) {
      // Documento oficial a sangre: llena la hoja Carta completa de borde a borde (sin márgenes blancos arriba ni abajo)
      pdf.addImage(
        imagenDe(lienzo),
        tipoImagen,
        0,
        0,
        HOJA_PT[0],
        HOJA_PT[1],
        undefined,
        "FAST"
      );
    } else {
      const escala = escalaDibujo;
      const cajas = obtenerCajasAtomicas(raiz);
      const cortes = calcularCortesPagina(cajas, altoTotal, ALTO_UTIL);
      const recorte = document.createElement("canvas");
      const pincel = recorte.getContext("2d");

      let desde = 0;
      let primera = true;

      for (const hasta of cortes) {
        const altoTrozo = Math.round((hasta - desde) * escala);
        if (altoTrozo <= 0) continue;

        recorte.width = lienzo.width;
        recorte.height = altoTrozo;
        pincel.fillStyle = "#ffffff";
        pincel.fillRect(0, 0, recorte.width, recorte.height);

        const yLienzo = Math.round(desde * escala);
        const disponible = Math.max(0, Math.min(altoTrozo, lienzo.height - yLienzo));
        if (disponible > 0) {
          pincel.drawImage(
            lienzo,
            0,
            yLienzo,
            lienzo.width,
            disponible,
            0,
            0,
            lienzo.width,
            disponible
          );
        }

        if (!primera) pdf.addPage(HOJA_PT, "portrait");
        primera = false;

        pdf.addImage(
          imagenDe(recorte),
          tipoImagen,
          margenX,
          margenY,
          anchoDoc * PX_A_PT,
          (altoTrozo / escala) * PX_A_PT,
          undefined,
          "FAST"
        );

        desde = hasta;
      }
    }

    return { blob: pdf.output("blob"), nombre: `${nombre}.pdf` };
  } finally {
    marco?.remove();
    aviso.cerrar();
  }
}

function nombreDeArchivo(nombre) {
  const limpio = String(nombre || "")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return limpio.slice(0, 120) || "Documento";
}

/** Genera el PDF y lo descarga automáticamente */
/**
 * Pega al final de un PDF las hojas de otros PDF (las fichas tecnicas de una
 * certificacion). Se copian tal cual, sin fotografiarlas: siguen nitidas, con
 * el texto seleccionable, y pesan lo que pesa el archivo original.
 *
 * Un anexo que no se pueda bajar o leer no tumba la descarga: se deja por
 * fuera y se devuelve en `faltantes` para avisar cual fue.
 *
 * @param {Blob} blob  El PDF del documento.
 * @param {Array<{url:string,nombre:string}>} anexos
 * @returns {Promise<{blob: Blob, faltantes: string[]}>}
 */
export async function anexarPdfs(blob, anexos = []) {
  if (!anexos.length) return { blob, faltantes: [] };
  const { PDFDocument } = await import("pdf-lib");
  const final = await PDFDocument.load(await blob.arrayBuffer());
  const faltantes = [];
  // Se piden todos a la vez, pero se pegan en el orden de la lista.
  const archivos = await Promise.all(anexos.map(async (anexo) => {
    try {
      const respuesta = await fetch(anexo.url);
      if (!respuesta.ok) throw new Error(String(respuesta.status));
      return await respuesta.arrayBuffer();
    } catch {
      return null;
    }
  }));
  for (let i = 0; i < anexos.length; i += 1) {
    try {
      if (!archivos[i]) throw new Error("sin archivo");
      // Algunas fichas vienen «protegidas» contra edicion (sin clave para
      // abrirlas): se pueden copiar igual.
      const origen = await PDFDocument.load(archivos[i], { ignoreEncryption: true });
      const hojas = await final.copyPages(origen, origen.getPageIndices());
      hojas.forEach((hoja) => final.addPage(hoja));
    } catch (fallo) {
      console.warn(`No se pudo anexar ${anexos[i].nombre}:`, fallo);
      faltantes.push(anexos[i].nombre);
    }
  }
  return { blob: new Blob([await final.save()], { type: "application/pdf" }), faltantes };
}

/**
 * Hojas en JPEG 0,90 a ~240 ppp, para las certificaciones. La hoja de una
 * certificacion lleva fondos de seguridad (franja lateral, marca de agua)
 * que se comprimen mal: en PNG a 336 ppp pesaba 1,2 MB, en JPEG a 288 ppp
 * 1,1 MB y asi 0,75 MB. Comparadas ampliadas al 220 %, el texto, el sello y
 * el codigo QR se ven igual.
 */
export const DIBUJO_LIVIANO = { escala: 2.5, formato: "JPEG", calidad: 0.9 };

/** El PDF del documento en pantalla con sus anexos al final. */
export async function prepararDocumentoPdf(nodo, nombre, { anexos = [], dibujo = {} } = {}) {
  const generado = await generarDocumentoPdf(nodo, nombreDeArchivo(nombre), dibujo);
  const { blob, faltantes } = await anexarPdfs(generado.blob, anexos);
  return { blob, nombre: generado.nombre, faltantes };
}

/**
 * Pestaña para imprimir un PDF ya armado (la certificacion con sus fichas).
 *
 * Se abre YA, en el clic, y el PDF llega despues: abierta tras generar el
 * PDF -unos segundos despues del clic- el navegador la tomaba por una
 * ventana emergente y la bloqueaba. Mientras tanto dice que se esta
 * preparando.
 */
export function abrirPestanaImpresionPdf(titulo = "Documento") {
  const w = window.open("", "_blank");
  if (!w) return null;
  escribirPestanaImpresion(w, titulo);
  return w;
}

/** La pagina de espera de la pestaña de impresion (aparte para probarla). */
export function escribirPestanaImpresion(w, titulo = "Documento") {
  const t = escaparTexto(titulo);
  w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${t}</title>
    <style>
      html,body{margin:0;height:100%;background:#525659;font-family:${FUENTE};}
      #barra{position:fixed;inset:0 0 auto 0;height:48px;display:flex;align-items:center;gap:12px;padding:0 16px;background:#1d1d1f;color:#fff;font-size:14px;z-index:2}
      #barra strong{flex:1;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #barra button{background:#fff;color:#1d1d1f;border:0;border-radius:980px;padding:8px 16px;font:600 13px ${FUENTE};cursor:pointer}
      #barra button[disabled]{opacity:.5;cursor:default}
      #espera{position:absolute;inset:48px 0 0 0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:15px}
      iframe{position:absolute;inset:48px 0 0 0;width:100%;height:calc(100% - 48px);border:0;background:#525659}
    </style></head><body>
    <div id="barra"><strong>${t}</strong><button id="imprimir" disabled>Imprimir</button></div>
    <div id="espera">Preparando el documento con sus fichas técnicas…</div>
    </body></html>`);
  w.document.close();
}

/**
 * Pone el PDF en la pestaña abierta con abrirPestanaImpresionPdf y abre el
 * cuadro de impresion. El PDF va en un marco: el visor del navegador lo
 * muestra igual que si se abriera solo, y desde el marco si se puede pedir
 * que se imprima.
 */
export function mostrarPdfParaImprimir(w, blob) {
  if (!w || w.closed) return;
  const doc = w.document;
  const url = w.URL.createObjectURL(blob);
  const marco = doc.createElement("iframe");
  marco.title = "Documento";
  const boton = doc.getElementById("imprimir");
  const imprimir = () => {
    try {
      marco.contentWindow.focus();
      marco.contentWindow.print();
    } catch {
      // Si el navegador no deja imprimir el marco, se muestra el PDF solo y
      // se imprime desde su visor.
      w.location.href = url;
    }
  };
  marco.addEventListener("load", () => {
    doc.getElementById("espera")?.remove();
    if (boton) {
      boton.disabled = false;
      boton.onclick = imprimir;
    }
    // Un momento para que el visor termine de cargar el documento.
    setTimeout(imprimir, 400);
  }, { once: true });
  marco.src = url;
  doc.body.appendChild(marco);
}

/** Avisa en la pestaña de impresion que no se pudo armar el documento. */
export function errorEnPestanaImpresion(w) {
  if (!w || w.closed) return;
  const espera = w.document.getElementById("espera");
  if (espera) espera.textContent = "No se pudo preparar el documento. Cierra esta pestaña e inténtalo otra vez.";
}

function escaparTexto(texto) {
  return String(texto || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/**
 * Genera el PDF del documento en pantalla y lo descarga. Con `anexos`, les
 * pega al final esos PDF (ver anexarPdfs). Devuelve los anexos que no se
 * pudieron pegar, para avisar.
 */
export async function descargarDocumentoPdf(nodo, nombre, { anexos = [], dibujo = {} } = {}) {
  const { blob, nombre: archivo, faltantes } = await prepararDocumentoPdf(nodo, nombre, { anexos, dibujo });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = archivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { faltantes };
}
