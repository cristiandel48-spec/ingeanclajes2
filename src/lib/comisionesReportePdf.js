// El PDF del reporte de comisiones para nomina.
//
// Sale de los mismos datos que el Excel (armarReporteComisiones) y se hace
// como los demas documentos de la empresa: hoja carta, encabezado con el
// logo, pie con la numeracion, y el reparto en hojas midiendo lo ya dibujado
// (lib/repaginarHojas.js). Cada venta es un renglon que no se parte; si no
// cabe pasa a la hoja siguiente, que repite los titulos de las columnas.

import { LOGO_INGEANCLAJES } from "../assets/embeddedImages";
import { ESTADO_COMISION } from "./comisiones";
import { nombreReporteComisiones } from "./comisionesReporte";
import { fmt, fmtD } from "./format";
import { cssHojaImpresion, MARGEN_HOJA } from "./hojaImpresion";
import { escapeHtml } from "./html";
import { ALTO_HOJA, pdfDeHojas } from "./pdfHojas";
import { repaginarHojas } from "./repaginarHojas";
import { FUENTE } from "../styles/designTokens";

const TINTA = "#1d1d1f";
const GRIS = "#6e6e73";
const FONDO = "#f5f5f7";
const LINEA = "#d2d2d7";
const LINEA_SUAVE = "#e8e8ed";
const ROJO = "#E0342A";

const val = (v) => escapeHtml(String(v ?? "").trim());
const oRaya = (v) => (String(v ?? "").trim() ? val(v) : `<span style="color:#c7c7cc;">____________________</span>`);
const porcentaje = (p) => `${String(Number(p) || 0).replace(".", ",")} %`;
// «2026-12-09» -> «09/12/2026». En la tabla la fecha va en numeros: la forma
// larga («09 de dic de 2026») no cabe en su columna y se montaba en la de al lado.
const fechaCorta = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

// Anchos de las columnas de la tabla de ventas; el trabajo se queda con lo que sobre.
const COLUMNAS = "20px 62px 62px minmax(0, 1.05fr) minmax(0, 1.25fr) 86px 34px 80px";

export function buildReporteComisionesHtml(reporte) {
  const { totales, beneficiario, empresa } = reporte;
  const soloPagadas = reporte.incluir === "pagadas";

  const encabezado = `
    <table style="width:100%;border-collapse:separate;border-spacing:0;border:1px solid ${LINEA};border-radius:8px;margin-bottom:10px;table-layout:fixed;">
      <tr>
        <td style="width:27%;padding:8px 12px;border-right:1px solid ${LINEA};vertical-align:middle;text-align:center;">
          <img src="${LOGO_INGEANCLAJES}" alt="Ingeanclajes" style="height:44px;max-width:100%;display:inline-block;"/>
        </td>
        <td style="padding:8px 12px;vertical-align:middle;text-align:center;">
          <div style="font-size:9px;font-weight:600;color:${GRIS};text-transform:uppercase;letter-spacing:0.08em;">Reporte para nómina</div>
          <div style="font-size:14px;font-weight:800;color:${TINTA};text-transform:uppercase;margin-top:3px;line-height:1.25;">${val(reporte.titulo)}</div>
          <div style="font-size:9px;color:${GRIS};margin-top:4px;">${val(empresa.razonSocial)} · NIT ${val(empresa.nit)}</div>
        </td>
        <td style="width:26%;padding:8px 12px;border-left:1px solid ${LINEA};vertical-align:middle;">
          <div style="font-size:9px;font-weight:600;color:${GRIS};text-transform:uppercase;letter-spacing:0.04em;">Periodo</div>
          <div style="font-size:10.5px;font-weight:700;color:${TINTA};line-height:1.3;">${val(reporte.periodo)}</div>
          <div style="font-size:9px;font-weight:600;color:${GRIS};text-transform:uppercase;letter-spacing:0.04em;margin-top:5px;">Fecha de emisión</div>
          <div style="font-size:10.5px;font-weight:700;color:${TINTA};">${val(fmtD(reporte.fechaEmision)) || "—"}</div>
        </td>
      </tr>
    </table>`;

  const casilla = (etiqueta, valor, ancho) => `
    <td style="width:${ancho};padding:5px 8px;vertical-align:top;">
      <div style="font-size:8.5px;font-weight:700;color:${GRIS};text-transform:uppercase;letter-spacing:0.04em;">${etiqueta}</div>
      <div style="font-size:10.5px;font-weight:600;color:${TINTA};margin-top:1px;">${valor}</div>
    </td>`;

  const datos = `
    <div style="border:1px solid ${LINEA_SUAVE};border-radius:8px;background:${FONDO};padding:4px 6px;margin-bottom:10px;">
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
        <tr>
          ${casilla("Beneficiario", val(beneficiario.nombre), "38%")}
          ${casilla("Documento", oRaya(beneficiario.documento), "24%")}
          ${casilla("Cargo", oRaya(beneficiario.cargo), "38%")}
        </tr>
        <tr>
          ${casilla("Concepto de nómina", val(reporte.concepto), "38%")}
          ${casilla("Ventas en el reporte", val(totales.ventas), "24%")}
          ${casilla(soloPagadas ? "Total pagado" : "Neto a pagar", `<span style="font-size:12px;font-weight:800;">${val(fmt(soloPagadas ? totales.pagado : totales.neto))}</span>`, "38%")}
        </tr>
      </table>
    </div>`;

  const celdaTitulo = (texto, derecha = false) =>
    `<div style="font-size:8.5px;font-weight:700;color:${GRIS};text-transform:uppercase;letter-spacing:0.04em;${derecha ? "text-align:right;" : ""}">${texto}</div>`;
  const titulosColumnas = `
    <div style="display:grid;grid-template-columns:${COLUMNAS};column-gap:8px;align-items:end;padding:6px 8px;background:${FONDO};border:1px solid ${LINEA_SUAVE};border-radius:6px;">
      ${celdaTitulo("N.º")}
      ${celdaTitulo("Aprobada")}
      ${celdaTitulo("Cotización")}
      ${celdaTitulo("Cliente")}
      ${celdaTitulo("Trabajo realizado")}
      ${celdaTitulo("Base antes de IVA", true)}
      ${celdaTitulo("%", true)}
      ${celdaTitulo("Comisión", true)}
    </div>`;

  const renglon = (f, { resta = false } = {}) => `
    <div style="display:grid;grid-template-columns:${COLUMNAS};column-gap:8px;align-items:start;padding:6px 8px;border-bottom:1px solid ${LINEA_SUAVE};font-size:9.5px;color:${TINTA};line-height:1.35;">
      <div style="color:${GRIS};">${val(f.n)}</div>
      <div style="white-space:nowrap;">${val(fechaCorta(f.fechaAprobacion))}</div>
      <div style="font-weight:600;">${val(f.cotizacion)}</div>
      <div style="overflow-wrap:anywhere;">
        <div style="font-weight:600;">${val(f.cliente) || "—"}</div>
        ${f.nit ? `<div style="font-size:8.5px;color:${GRIS};">NIT ${val(f.nit)}</div>` : ""}
      </div>
      <div style="overflow-wrap:anywhere;">
        ${val(f.trabajo) || "—"}
        ${f.obraId ? `<span style="color:${GRIS};"> · ${val(f.obraId)}</span>` : ""}
        ${f.estado === ESTADO_COMISION.pagada && f.fechaPago ? `<div style="font-size:8.5px;color:${GRIS};">Pagada el ${val(fmtD(f.fechaPago))}</div>` : ""}
      </div>
      <div style="text-align:right;white-space:nowrap;">${val(fmt(f.base))}</div>
      <div style="text-align:right;white-space:nowrap;color:${GRIS};">${val(porcentaje(f.porcentaje))}</div>
      <div style="text-align:right;white-space:nowrap;font-weight:700;">${resta ? "−" : ""}${val(fmt(f.valor))}</div>
    </div>`;

  const lineaTotal = (etiqueta, valor, { fuerte = false, base = "" } = {}) => `
    <div style="display:grid;grid-template-columns:${COLUMNAS};column-gap:8px;align-items:center;padding:${fuerte ? "8px" : "5px"} 8px;${fuerte ? `background:${TINTA};border-radius:6px;margin-top:4px;` : ""}">
      <div style="grid-column:1 / span 5;text-align:right;font-size:${fuerte ? "10.5px" : "9.5px"};font-weight:700;letter-spacing:0.03em;text-transform:uppercase;color:${fuerte ? "#ffffff" : TINTA};">${etiqueta}</div>
      <div style="text-align:right;white-space:nowrap;font-size:9.5px;font-weight:700;color:${fuerte ? "#ffffff" : TINTA};">${base}</div>
      <div></div>
      <div style="text-align:right;white-space:nowrap;font-size:${fuerte ? "12px" : "10px"};font-weight:800;color:${fuerte ? "#ffffff" : TINTA};">${valor}</div>
    </div>`;

  const sinVentas = `
    <div style="padding:18px 8px;text-align:center;font-size:10px;color:${GRIS};border-bottom:1px solid ${LINEA_SUAVE};">
      No hay comisiones para este periodo.
    </div>`;

  // El total de las ventas va pegado a su lista; el cierre -lo que se resta y
  // lo que queda por consignar- va al final, despues de los descuentos.
  const totalVentas = `
    <div>
      ${lineaTotal(`Total · ${totales.ventas} ${totales.ventas === 1 ? "venta" : "ventas"}`, val(fmt(totales.comision)), { base: val(fmt(totales.base)) })}
    </div>`;
  const cierre = `
    <div style="margin-top:8px;">
      ${reporte.incluir === "todas" ? lineaTotal("Ya pagado", val(fmt(totales.pagado))) + lineaTotal("Por pagar", val(fmt(totales.porPagar))) : ""}
      ${totales.descuentos > 0 ? lineaTotal("Menos descuentos", `−${val(fmt(totales.descuentos))}`) : ""}
      ${lineaTotal(soloPagadas ? "Total pagado" : "Neto a pagar", val(fmt(soloPagadas ? totales.pagado : totales.neto)), { fuerte: true })}
    </div>`;

  const tituloDescuentos = `
    <div style="margin-top:12px;padding:6px 8px;border-left:3px solid ${ROJO};background:${FONDO};border-radius:0 6px 6px 0;">
      <div style="font-size:9.5px;font-weight:800;color:${TINTA};text-transform:uppercase;letter-spacing:0.04em;">Descuentos</div>
      <div style="font-size:9px;color:${GRIS};margin-top:1px;">Comisiones que ya se pagaron y cuya venta después se desaprobó. Se restan de este pago.</div>
    </div>`;

  const observaciones = reporte.observaciones ? `
    <div style="margin-top:12px;border:1px solid ${LINEA_SUAVE};border-radius:8px;padding:8px 10px;">
      <div style="font-size:8.5px;font-weight:700;color:${GRIS};text-transform:uppercase;letter-spacing:0.04em;">Observaciones</div>
      <div style="font-size:10px;color:${TINTA};margin-top:3px;white-space:pre-wrap;overflow-wrap:anywhere;">${val(reporte.observaciones)}</div>
    </div>` : "";

  const firma = (rol, pista) => `
    <td style="width:33.33%;padding:0 10px;vertical-align:bottom;">
      <div style="height:44px;border-bottom:1px solid ${TINTA};"></div>
      <div style="font-size:9.5px;font-weight:700;color:${TINTA};margin-top:4px;">${rol}</div>
      <div style="font-size:8.5px;color:${GRIS};">${pista}</div>
    </td>`;
  const firmas = `
    <div style="margin-top:22px;">
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
        <tr>
          ${firma("Elaboró", "Nombre y firma")}
          ${firma("Aprobó · Gerencia", "Nombre y firma")}
          ${firma("Recibe · Nómina", "Nombre, firma y fecha")}
        </tr>
      </table>
    </div>`;

  // Marcas para el reparto en hojas (lib/repaginarHojas.js).
  const marcar = (html, rol, extra = "") => `<div data-rol="${rol}"${extra}>${html}</div>`;

  const contenido = [
    marcar(encabezado + datos + titulosColumnas, "fijo"),
    marcar(titulosColumnas, "encabezado"),
    ...(reporte.filas.length
      ? [...reporte.filas.map((f) => marcar(renglon(f), "contenido")), marcar(totalVentas, "contenido")]
      : [marcar(sinVentas, "contenido")]),
    ...(reporte.descuentos.length
      ? [marcar(tituloDescuentos, "contenido"), ...reporte.descuentos.map((f) => marcar(renglon(f, { resta: true }), "contenido"))]
      : []),
    marcar(cierre, "contenido"),
    ...(observaciones ? [marcar(observaciones, "contenido")] : []),
    marcar(firmas, "contenido", ' data-no-solo="1"'),
  ].join("\n");

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <title>${escapeHtml(nombreReporteComisiones(reporte))}</title>
    <style>
      ${cssHojaImpresion()}

      * { letter-spacing: normal; }
      html, body {
        font-family: ${FUENTE};
        color: ${TINTA};
        -webkit-font-smoothing: antialiased;
        text-rendering: geometricPrecision;
      }
      .page-inner {
        position: relative;
        width: 100%;
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        min-height: 232mm;
        height: 100%;
        box-sizing: border-box;
      }
      .page-content { display: block; flex: 1 1 auto; }
      /* Los titulos de las columnas van dos veces en el HTML: dentro del
         bloque fijo de la primera hoja y, sueltos, para que el reparto los
         repita arriba de cada hoja siguiente. En la primera hoja el suelto
         sobra: mientras comparta hoja con el bloque fijo no se muestra, asi
         el documento nunca sale con el titulo doble aunque no se reparta. */
      [data-rol="fijo"] ~ [data-rol="encabezado"] { display: none; }
      .page-footer {
        margin-top: auto;
        border-top: 1px solid ${LINEA_SUAVE};
        padding-top: 5px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 9px;
        color: ${GRIS};
      }
    </style>
  </head>
  <body>
    <section class="page">
      <div class="page-inner">
        <div class="page-content">
          ${contenido}
        </div>
        <div class="page-footer">
          <span>${val(empresa.razonSocial)} · Comisiones de ${val(beneficiario.nombre)} · ${val(reporte.periodo)}</span>
          <span data-rol="numeracion">Página 1 de 1</span>
        </div>
      </div>
    </section>
  </body>
</html>`;
}

// La misma geometria de hoja carta que usan el acta y el informe al
// fotografiarse.
function prepararHtmlParaPdf(html) {
  return html.replace("</head>", `<style>
      body, table, td, th, h1, h2, h3, p, span, div, strong, li {
        font-family: ${FUENTE} !important;
      }
      body { background: #ffffff !important; padding: 0 !important; }
      .page {
        width: 8.5in !important;
        height: 11in !important;
        min-height: 0 !important;
        margin: 0 !important;
        padding: ${MARGEN_HOJA} !important;
        box-shadow: none !important;
        overflow: hidden !important;
      }
    </style></head>`);
}

function repartirConMedidasReales(doc, ventana) {
  try {
    const primera = doc.querySelector(".page");
    const pie = primera?.querySelector(".page-footer");
    const estilo = primera ? ventana.getComputedStyle(primera) : null;
    const relleno = estilo ? parseFloat(estilo.paddingTop) + parseFloat(estilo.paddingBottom) : 0;
    const altoPie = pie ? pie.getBoundingClientRect().height : 0;
    const altoUtil = ALTO_HOJA - relleno - altoPie - 2;
    if (altoUtil > 200) repaginarHojas(doc, { altoUtil });
  } catch (fallo) {
    console.warn("No se pudo recalcular el reparto de hojas del reporte de comisiones:", fallo);
  }
}

// html2canvas mide cada palabra en el documento del marco, pero la DIBUJA en
// un lienzo de esta pagina, con las letras que esta pagina tenga cargadas. Si
// Inter no ha llegado -o no el grueso que usa el titulo, que la pantalla casi
// no usa-, el lienzo pinta con otra letra en los sitios medidos para Inter y
// las palabras se montan: «LIQUIDACIÓNDE COMISIONES», «965 -4». Se pide aqui
// cada grueso del documento antes de fotografiar.
async function asegurarLetra() {
  try {
    await Promise.all(["400", "500", "600", "700", "800"].map((grueso) => document.fonts?.load(`${grueso} 16px Inter`)));
    await document.fonts?.ready;
  } catch { /* navegador sin la API: sale como antes */ }
}

/** @returns {Promise<{blob: Blob, nombre: string}>} */
export async function generarReporteComisionesPdf(reporte, { onProgreso } = {}) {
  await asegurarLetra();
  const html = prepararHtmlParaPdf(buildReporteComisionesHtml(reporte));
  const blob = await pdfDeHojas(html, {
    onProgreso,
    // Es un documento de texto y cifras: a ~240 ppp se lee nitido y el
    // archivo pesa poco para adjuntarlo en un correo.
    escala: 2.5,
    formato: "PNG",
    antesDeFotografiar: repartirConMedidasReales,
    mensajeError: "No se pudo preparar el reporte de comisiones.",
    mensajeVacio: "El reporte no contiene páginas.",
  });
  return { blob, nombre: `${nombreReporteComisiones(reporte)}.pdf` };
}
