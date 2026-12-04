// Piezas comunes para armar documentos de Word (.docx) editables a partir de
// los datos: cotizaciones, informes y certificaciones. No copian el diseño
// del PDF (que es una «foto» de paginas diseñadas en la app): llevan el
// mismo contenido con un formato sencillo que se puede editar en Word.
//
// La libreria `docx` pesa: se trae solo al pedir un Word (cargarDocx).

let modulo = null;
export async function cargarDocx() {
  if (!modulo) modulo = await import("docx");
  return modulo;
}

// Medidas de Word: twips (1/20 de punto) para margenes y anchos de tabla,
// medios puntos para el tamaño de letra.
export const CM = 567; // twips en un centimetro
export const ANCHO_UTIL = Math.round(CM * (21.59 - 2 * 2)); // carta con margenes de 2 cm
export const LETRA = "Calibri";
export const COLOR_TEXTO = "1D1D1F";
export const COLOR_SUAVE = "6E6E73";
export const COLOR_ACENTO = "C8102E";
export const COLOR_RAYA = "D9D9DE";
export const FONDO_TITULOS = "F2F2F5";

const PX_POR_PUNTO = 96 / 72;

// Datos de la empresa: los mismos que traen fijos los PDF.
export const EMPRESA = [
  "INGEANCLAJES S.A.S.",
  "NIT 900.193.965-4",
  "Calle 38 Sur # 36 – 48, Envigado",
  "PBX (604) 448 26 86 · Cel. 315 288 9541",
  "www.ingeanclajessas.com",
];

/**
 * Trae una imagen (URL, ruta de la app o data URL) y la deja lista para
 * Word: JPEG para fotos, PNG si tiene transparencia (firmas, sellos, logo).
 * Las grandes se achican: una foto de 4000 px inflaba el Word a decenas de
 * MB sin verse mejor en la hoja. Devuelve null si no se pudo cargar.
 */
export async function cargarImagen(src, { maxLado = 1400, transparente = false } = {}) {
  if (!src || typeof src !== "string") return null;
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      if (!src.startsWith("data:") && !src.startsWith("blob:")) el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("imagen"));
      // Una foto que no termina de llegar no deja colgado el Word: sale sin ella.
      setTimeout(() => reject(new Error("tiempo")), 20000);
      el.src = src;
    });
    const escala = Math.min(1, maxLado / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const ancho = Math.max(1, Math.round((img.naturalWidth || 1) * escala));
    const alto = Math.max(1, Math.round((img.naturalHeight || 1) * escala));
    const lienzo = document.createElement("canvas");
    lienzo.width = ancho;
    lienzo.height = alto;
    const g = lienzo.getContext("2d");
    if (!transparente) {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, ancho, alto);
    }
    g.drawImage(img, 0, 0, ancho, alto);
    const tipo = transparente ? "png" : "jpg";
    const blob = await new Promise((resolve) => lienzo.toBlob(resolve, transparente ? "image/png" : "image/jpeg", 0.85));
    if (!blob) return null;
    return { datos: await blob.arrayBuffer(), ancho, alto, tipo };
  } catch {
    return null;
  }
}

/**
 * Imagen PNG que ya viene como data URL (el QR): se pasa a Word tal cual,
 * sin lienzo. El ancho y el alto se leen de la cabecera del PNG.
 */
export function imagenDePngDataUrl(dataUrl) {
  const m = /^data:image\/png;base64,(.+)$/.exec(String(dataUrl || ""));
  if (!m) return null;
  try {
    const binario = atob(m[1]);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    const vista = new DataView(bytes.buffer);
    const ancho = vista.getUint32(16);
    const alto = vista.getUint32(20);
    if (!ancho || !alto) return null;
    return { datos: bytes.buffer, ancho, alto, tipo: "png" };
  } catch {
    return null;
  }
}

/** Cabe la imagen en una caja de `maxAncho` x `maxAlto` puntos, sin deformarla. */
export function medidaEnCaja(imagen, maxAncho, maxAlto) {
  const escala = Math.min(maxAncho / imagen.ancho, maxAlto / imagen.alto);
  // docx recibe pixeles a 96 ppp.
  return {
    width: Math.round(imagen.ancho * escala * PX_POR_PUNTO),
    height: Math.round(imagen.alto * escala * PX_POR_PUNTO),
  };
}

/** Atajos que necesitan la libreria ya cargada. */
export function piezas(d) {
  const {
    Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType,
    AlignmentType, BorderStyle, ShadingType, VerticalAlign, PageBreak,
  } = d;

  const sinBordes = {
    top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  };
  const bordesFinos = {
    top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_RAYA },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR_RAYA },
    left: { style: BorderStyle.SINGLE, size: 4, color: COLOR_RAYA },
    right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_RAYA },
    insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: COLOR_RAYA },
    insideVertical: { style: BorderStyle.SINGLE, size: 4, color: COLOR_RAYA },
  };

  const alineacion = (a) =>
    a === "derecha" ? AlignmentType.RIGHT : a === "centro" ? AlignmentType.CENTER : a === "justificado" ? AlignmentType.JUSTIFIED : AlignmentType.LEFT;

  /** Texto con saltos de linea respetados. */
  function corridas(texto, { negrita = false, tam = 10, color = COLOR_TEXTO, cursiva = false } = {}) {
    const lineas = String(texto ?? "").split(/\r?\n/);
    return lineas.map((linea, i) => new TextRun({
      text: linea, bold: negrita, italics: cursiva, size: tam * 2, color, font: LETRA, break: i > 0 ? 1 : 0,
    }));
  }

  // `conSiguiente`: el parrafo no se queda solo al final de una hoja (para
  // los titulos, que deben ir pegados a lo que anuncian).
  function parrafo(texto, { negrita = false, tam = 10, color = COLOR_TEXTO, alinear = "izquierda", antes = 0, despues = 80, cursiva = false, conSiguiente = false } = {}) {
    return new Paragraph({
      alignment: alineacion(alinear),
      keepNext: conSiguiente,
      spacing: { before: antes, after: despues, line: 276 },
      children: corridas(texto, { negrita, tam, color, cursiva }),
    });
  }

  /** Parrafo con partes de distinto peso: [["Cliente: ", {negrita:true}], ["ACME"]]. */
  function parrafoMixto(partes, { tam = 10, alinear = "izquierda", antes = 0, despues = 60, conSiguiente = false } = {}) {
    return new Paragraph({
      alignment: alineacion(alinear),
      keepNext: conSiguiente,
      spacing: { before: antes, after: despues, line: 276 },
      children: partes.flatMap(([texto, op = {}]) => corridas(texto, { tam, ...op })),
    });
  }

  function titulo(texto, { tam = 16, color = COLOR_TEXTO, alinear = "izquierda", antes = 120, despues = 120 } = {}) {
    return parrafo(texto, { negrita: true, tam, color, alinear, antes, despues, conSiguiente: true });
  }

  /**
   * Titulo de seccion: letra en color de acento con una raya debajo. Nunca
   * queda solo al final de una hoja; con `saltoAntes` abre hoja nueva.
   */
  function seccion(texto, { saltoAntes = false } = {}) {
    return new Paragraph({
      keepNext: true,
      pageBreakBefore: saltoAntes,
      spacing: { before: 280, after: 120 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR_RAYA, space: 2 } },
      children: [new TextRun({ text: String(texto).toUpperCase(), bold: true, size: 22, color: COLOR_ACENTO, font: LETRA })],
    });
  }

  function celda(contenido, { ancho, fondo, alinear = "izquierda", negrita = false, tam = 9.5, color = COLOR_TEXTO, colspan } = {}) {
    const hijos = Array.isArray(contenido)
      ? contenido.filter(Boolean)
      : [new Paragraph({ alignment: alineacion(alinear), spacing: { after: 0 }, children: corridas(contenido, { negrita, tam, color }) })];
    return new TableCell({
      children: hijos.length ? hijos : [new Paragraph("")],
      width: ancho ? { size: ancho, type: WidthType.DXA } : undefined,
      columnSpan: colspan,
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      shading: fondo ? { type: ShadingType.CLEAR, color: "auto", fill: fondo } : undefined,
    });
  }

  /**
   * Tabla de pares «Etiqueta: valor», en `columnas` parejas por fila (1 o 2).
   * Se saltan los pares sin valor.
   */
  function tablaDatos(pares, { columnas = 2 } = {}) {
    const llenos = pares.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "");
    if (!llenos.length) return null;
    const anchoEtiqueta = Math.round(ANCHO_UTIL / columnas * 0.34);
    const anchoValor = Math.round(ANCHO_UTIL / columnas) - anchoEtiqueta;
    const filas = [];
    for (let i = 0; i < llenos.length; i += columnas) {
      const grupo = llenos.slice(i, i + columnas);
      const celdas = grupo.flatMap(([et, v]) => [
        celda(et, { ancho: anchoEtiqueta, fondo: FONDO_TITULOS, negrita: true, tam: 9 }),
        celda(String(v), { ancho: anchoValor }),
      ]);
      while (celdas.length < columnas * 2) celdas.push(celda("", { ancho: celdas.length % 2 ? anchoValor : anchoEtiqueta }));
      filas.push(new TableRow({ children: celdas }));
    }
    return new Table({
      width: { size: ANCHO_UTIL, type: WidthType.DXA },
      columnWidths: Array.from({ length: columnas }, () => [anchoEtiqueta, anchoValor]).flat(),
      borders: bordesFinos,
      rows: filas,
    });
  }

  /**
   * Tabla con titulos de columna. `columnas`: [{ titulo, ancho (0-1), alinear }].
   * `filas`: arreglos de textos (o de celdas ya hechas). `pie`: filas finales
   * en negrita (totales).
   */
  function tabla(columnas, filas, { pie = [] } = {}) {
    const anchos = columnas.map((c) => Math.round(ANCHO_UTIL * c.ancho));
    const cabecera = new TableRow({
      tableHeader: true,
      children: columnas.map((c, i) => celda(c.titulo, { ancho: anchos[i], fondo: FONDO_TITULOS, negrita: true, tam: 9, alinear: c.alinear })),
    });
    const hacerFila = (fila, negrita = false) => new TableRow({
      cantSplit: true,
      children: fila.map((valor, i) =>
        valor instanceof TableCell ? valor : celda(valor ?? "", { ancho: anchos[i], alinear: columnas[i]?.alinear, negrita })),
    });
    return new Table({
      width: { size: ANCHO_UTIL, type: WidthType.DXA },
      columnWidths: anchos,
      borders: bordesFinos,
      rows: [cabecera, ...filas.map((f) => hacerFila(f)), ...pie.map((f) => hacerFila(f, true))],
    });
  }

  /** Fila de totales: celda de etiqueta que ocupa varias columnas + valor. */
  function filaTotal(columnas, etiqueta, valor, { fondo } = {}) {
    const anchos = columnas.map((c) => Math.round(ANCHO_UTIL * c.ancho));
    const ultimo = anchos.length - 1;
    return [
      celda(etiqueta, { ancho: anchos.slice(0, ultimo).reduce((s, a) => s + a, 0), colspan: ultimo, alinear: "derecha", negrita: true, fondo }),
      celda(valor, { ancho: anchos[ultimo], alinear: "derecha", negrita: true, fondo }),
    ];
  }

  function imagen(img, { maxAncho = 240, maxAlto = 180, alinear = "izquierda", despues = 60, saltoAntes = false, conSiguiente = false } = {}) {
    if (!img) return null;
    return new Paragraph({
      alignment: alineacion(alinear),
      pageBreakBefore: saltoAntes,
      keepNext: conSiguiente,
      spacing: { after: despues },
      children: [new ImageRun({ type: img.tipo, data: img.datos, transformation: medidaEnCaja(img, maxAncho, maxAlto) })],
    });
  }

  /**
   * Fotos en cuadricula de `columnas`, cada una con su pie. `fotos`:
   * [{ img, pie }]. Las que no cargaron se saltan.
   */
  function rejillaFotos(fotos, { columnas = 2, maxAlto = 190 } = {}) {
    const validas = fotos.filter((f) => f?.img);
    if (!validas.length) return null;
    const anchoCelda = Math.floor(ANCHO_UTIL / columnas);
    const maxAncho = anchoCelda / 20 - 12; // twips a puntos, menos el margen
    const filas = [];
    for (let i = 0; i < validas.length; i += columnas) {
      const grupo = validas.slice(i, i + columnas);
      const celdas = grupo.map((f) => celda([
        imagen(f.img, { maxAncho, maxAlto, alinear: "centro", despues: 40 }),
        ...(f.pie ? [parrafo(f.pie, { tam: 8.5, color: COLOR_SUAVE, alinear: "centro", despues: 0 })] : []),
      ], { ancho: anchoCelda }));
      while (celdas.length < columnas) celdas.push(celda("", { ancho: anchoCelda }));
      filas.push(new TableRow({ cantSplit: true, children: celdas }));
    }
    return new Table({
      width: { size: ANCHO_UTIL, type: WidthType.DXA },
      columnWidths: Array.from({ length: columnas }, () => anchoCelda),
      borders: sinBordes,
      rows: filas,
    });
  }

  /**
   * Bloques de firma lado a lado: [{ img, nombre, cargo, etiqueta }].
   * Sin imagen queda la raya para firmar a mano.
   */
  function firmas(lista) {
    const validas = lista.filter(Boolean);
    if (!validas.length) return null;
    // Una sola firma no ocupa todo el ancho: su raya iria de margen a margen.
    if (validas.length === 1) return columnasLibres([bloqueFirma(validas[0]), [parrafo("")]], [0.45, 0.55]);
    return columnasLibres(validas.map(bloqueFirma));
  }

  /** Lo que lleva una firma: imagen (o espacio para firmar), raya, nombre, cargo. */
  function bloqueFirma(f) {
    return [
      f.img ? imagen(f.img, { maxAncho: 170, maxAlto: 70, despues: 0 }) : parrafo(" ", { despues: 500 }),
      new Paragraph({
        spacing: { after: 20 },
        border: { top: { style: BorderStyle.SINGLE, size: 6, color: COLOR_TEXTO, space: 4 } },
        children: corridas(f.nombre || " ", { negrita: true, tam: 10 }),
      }),
      ...(f.cargo ? [parrafo(f.cargo, { tam: 9, color: COLOR_SUAVE, despues: 0 })] : []),
      ...(f.etiqueta ? [parrafo(f.etiqueta, { tam: 8.5, color: COLOR_SUAVE, despues: 0 })] : []),
    ];
  }

  /**
   * Bloques lado a lado sin bordes. `bloques`: arreglos de parrafos; `anchos`
   * (0-1) opcionales, si no van parejos.
   */
  function columnasLibres(bloques, anchos) {
    const medidas = bloques.map((_, i) => Math.floor(ANCHO_UTIL * (anchos?.[i] ?? 1 / bloques.length)));
    return new Table({
      width: { size: ANCHO_UTIL, type: WidthType.DXA },
      columnWidths: medidas,
      borders: sinBordes,
      rows: [new TableRow({ cantSplit: true, children: bloques.map((b, i) => celda(b, { ancho: medidas[i] })) })],
    });
  }

  /**
   * Recuadro de color de lado a lado (avisos como «Certificación vigente»).
   * `bloques`: arreglos de parrafos, uno por columna.
   */
  function recuadro(bloques, { fondo = FONDO_TITULOS, borde = COLOR_RAYA, anchos } = {}) {
    const medidas = bloques.map((_, i) => Math.floor(ANCHO_UTIL * (anchos?.[i] ?? 1 / bloques.length)));
    const linea = { style: BorderStyle.SINGLE, size: 4, color: borde };
    return new Table({
      width: { size: ANCHO_UTIL, type: WidthType.DXA },
      columnWidths: medidas,
      borders: { top: linea, bottom: linea, left: linea, right: linea, insideHorizontal: sinBordes.insideHorizontal, insideVertical: sinBordes.insideVertical },
      rows: [new TableRow({ cantSplit: true, children: bloques.map((b, i) => celda(b, { ancho: medidas[i], fondo })) })],
    });
  }

  /**
   * Encabezado del documento: logo a la izquierda, datos de la empresa a la
   * derecha y, debajo, el titulo y el numero del documento.
   */
  function encabezado({ logo, empresa = [], tituloDoc, numero, fecha, control = null }) {
    const izq = Math.round(ANCHO_UTIL * 0.42);
    const der = ANCHO_UTIL - izq;
    const tablaArriba = new Table({
      width: { size: ANCHO_UTIL, type: WidthType.DXA },
      columnWidths: [izq, der],
      borders: sinBordes,
      rows: [new TableRow({
        children: [
          celda([logo ? imagen(logo, { maxAncho: 150, maxAlto: 60, despues: 0 }) : parrafo("")], { ancho: izq }),
          celda(empresa.filter(Boolean).map((linea, i) =>
            parrafo(linea, { negrita: i === 0, tam: i === 0 ? 10.5 : 8.5, color: i === 0 ? COLOR_TEXTO : COLOR_SUAVE, alinear: "derecha", despues: 0 })), { ancho: der }),
        ],
      })],
    });
    return [
      tablaArriba,
      // Raya de acento entre los datos de la empresa y el titulo.
      new Paragraph({
        spacing: { before: 120, after: 0 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: COLOR_ACENTO, space: 1 } },
        children: [new TextRun({ text: "", size: 4 })],
      }),
      new Paragraph({
        keepNext: true,
        spacing: { before: 200, after: 40 },
        children: [new TextRun({ text: tituloDoc, bold: true, size: 32, color: COLOR_TEXTO, font: LETRA })],
      }),
      ...(numero || fecha ? [parrafoMixto([
        ...(numero ? [[numero, { negrita: true, color: COLOR_ACENTO }]] : []),
        ...(numero && fecha ? [["   ·   ", { color: COLOR_SUAVE }]] : []),
        ...(fecha ? [[fecha, { color: COLOR_SUAVE }]] : []),
      ], { despues: control ? 20 : 160 })] : []),
      // Control documental (selloDe): «Código IA-FT-01 · Versión 1 · 14/08/2026».
      ...(control?.codigo ? [parrafo([`Código ${control.codigo}`, control.linea].filter(Boolean).join(" · "), { tam: 8.5, color: COLOR_SUAVE, despues: 160 })] : []),
    ];
  }

  const saltoPagina = () => new Paragraph({ children: [new PageBreak()] });

  /** Viñeta sencilla (sin listas numeradas de Word, que piden configurarlas). */
  function vineta(partes, { tam = 10, marca = "•" } = {}) {
    const lista = typeof partes === "string" ? [[partes]] : partes;
    return new Paragraph({
      indent: { left: 360, hanging: 240 },
      spacing: { after: 60, line: 276 },
      children: [
        new TextRun({ text: `${marca}\t`, size: tam * 2, font: LETRA, color: COLOR_ACENTO }),
        ...lista.flatMap(([texto, op = {}]) => corridas(texto, { tam, ...op })),
      ],
      tabStops: [{ type: "left", position: 360 }],
    });
  }

  /**
   * Pasa a Word un HTML sencillo de la app (parrafos, viñetas, negritas y las
   * filas termino/definicion de la cotizacion). Lo que no conoce lo toma como
   * texto corrido.
   */
  function desdeHtml(html) {
    if (!html || typeof DOMParser === "undefined") return [];
    const raiz = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html").body.firstElementChild;
    const partesDe = (nodo, negrita = false) => {
      const partes = [];
      nodo.childNodes.forEach((h) => {
        if (h.nodeType === 3) {
          const texto = h.textContent.replace(/\s+/g, " ");
          if (texto.trim() || partes.length) partes.push([texto, { negrita }]);
        } else if (h.nodeType === 1) {
          const tag = h.tagName.toLowerCase();
          if (tag === "br") partes.push(["\n", { negrita }]);
          else partes.push(...partesDe(h, negrita || tag === "strong" || tag === "b"));
        }
      });
      return partes;
    };
    const limpiar = (partes) => {
      const p = partes.filter(([t]) => t !== "");
      if (p.length) {
        p[0] = [p[0][0].replace(/^\s+/, ""), p[0][1]];
        p[p.length - 1] = [p[p.length - 1][0].replace(/\s+$/, ""), p[p.length - 1][1]];
      }
      return p;
    };
    const salida = [];
    const recorrer = (nodo) => {
      nodo.childNodes.forEach((h) => {
        if (h.nodeType === 3) {
          if (h.textContent.trim()) salida.push(parrafoMixto(limpiar([[h.textContent, {}]]), { alinear: "justificado" }));
          return;
        }
        if (h.nodeType !== 1) return;
        const tag = h.tagName.toLowerCase();
        const clase = h.className || "";
        if (/\bdef-term\b/.test(clase)) {
          salida.push(parrafo(h.textContent.trim(), { negrita: true, tam: 10.5, antes: 120, despues: 40 }));
        } else if (tag === "li") {
          salida.push(vineta(limpiar(partesDe(h))));
        } else if (tag === "p" || /\bdef-body\b/.test(clase) && !h.querySelector("p,ul,ol,li")) {
          const partes = limpiar(partesDe(h));
          if (partes.length) salida.push(parrafoMixto(partes, { alinear: "justificado", despues: 80 }));
        } else {
          recorrer(h);
        }
      });
    };
    recorrer(raiz);
    return salida;
  }

  return {
    parrafo, parrafoMixto, titulo, seccion, celda, tablaDatos, tabla, filaTotal,
    imagen, rejillaFotos, firmas, bloqueFirma, columnasLibres, recuadro, encabezado, saltoPagina, corridas, vineta, desdeHtml,
  };
}

/**
 * Arma el .docx con las piezas dadas (se descartan los null) y lo devuelve
 * como Blob. Hoja carta, margenes de 2 cm, numero de pagina abajo.
 */
export async function armarDocx(d, hijos, { titulo = "Documento", piePagina = "" } = {}) {
  const { Document, Packer, Paragraph, TextRun, Footer, AlignmentType, PageNumber } = d;
  const pie = new Footer({
    children: [new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        ...(piePagina ? [new TextRun({ text: `${piePagina}   ·   `, size: 16, color: COLOR_SUAVE, font: LETRA })] : []),
        new TextRun({ children: ["Página ", PageNumber.CURRENT, " de ", PageNumber.TOTAL_PAGES], size: 16, color: COLOR_SUAVE, font: LETRA }),
      ],
    })],
  });
  const doc = new Document({
    title: titulo,
    creator: "Ingeanclajes",
    styles: { default: { document: { run: { font: LETRA, size: 20, color: COLOR_TEXTO } } } },
    sections: [{
      properties: {
        page: {
          size: { width: Math.round(CM * 21.59), height: Math.round(CM * 27.94) },
          margin: { top: 2 * CM, bottom: 2 * CM, left: 2 * CM, right: 2 * CM, footer: Math.round(0.8 * CM) },
        },
      },
      footers: { default: pie },
      children: hijos.flat().filter(Boolean),
    }],
  });
  return Packer.toBlob(doc);
}

/** Nombre de archivo sin caracteres que Windows no acepta, con .docx. */
export function nombreDocx(base) {
  const limpio = String(base || "Documento").replace(/\.(pdf|docx?)$/i, "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `${limpio || "Documento"}.docx`;
}
