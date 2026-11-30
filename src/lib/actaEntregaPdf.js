// El PDF del acta de entrega, hoja por hoja.
//
// Es el mismo procedimiento del informe: se dibuja el HTML en un marco
// oculto, se vuelve a repartir el contenido MIDIENDO lo dibujado -la
// descripcion del trabajo puede pasarse de hoja- y se fotografia cada hoja.

import { buildActaPrintHtml } from "./actaEntregaPrint";
import { qrVerificacionFirma } from "./firmaRecibido";
import { rastroDelEnvio } from "./constanciaRecibido";
import { MARGEN_HOJA } from "./hojaImpresion";
import { repaginarHojas } from "./repaginarHojas";
import { nombreDocumento } from "./nombreArchivo";
import { FUENTE } from "../styles/designTokens";
import { ALTO_HOJA, pdfDeHojas } from "./pdfHojas";

export function prepararHtmlParaPdf(html) {
  return html
    .replace("</head>", `<style>
      body, table, td, th, input, button,
      h1, h2, h3, p, span, div, strong, li {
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

// Igual que en el informe: el alto util es el de la hoja menos los margenes
// (que aqui son el `padding` de .page) menos el pie.
export function repartirConMedidasReales(doc, ventana) {
  try {
    const primera = doc.querySelector(".page");
    const pie = primera?.querySelector(".page-footer");
    const estilo = primera ? ventana.getComputedStyle(primera) : null;
    const relleno = estilo
      ? parseFloat(estilo.paddingTop) + parseFloat(estilo.paddingBottom)
      : 0;
    const altoPie = pie ? pie.getBoundingClientRect().height : 0;
    const altoUtil = ALTO_HOJA - relleno - altoPie - 2;
    if (altoUtil > 200) repaginarHojas(doc, { altoUtil });
  } catch (fallo) {
    console.warn("No se pudo recalcular el reparto de hojas del acta:", fallo);
  }
}

// La que se descarga va en JPEG 0,90 a ~240 ppp, como la certificacion y el
// informe: en PNG a 336 ppp una sola hoja pesaba 600 KB y tardaba 3 segundos.
// `liviano`: la version que se le envia al cliente para firmar; queda igual.
export async function generarActaPdf(acta, { empresaConfig, firmaImg = "", onProgreso, liviano = false, firmaCliente = null } = {}) {
  // El QR de verificacion solo tiene sentido cuando ya esta firmada: antes de
  // eso no hay nada que verificar.
  const firmada = firmaCliente?.estado === "firmado";
  const qrVerificacion = firmada ? await qrVerificacionFirma(firmaCliente.codigoVerificacion) : "";
  const rastro = firmada ? rastroDelEnvio(firmaCliente) : null;
  const html = prepararHtmlParaPdf(buildActaPrintHtml(acta, { empresaConfig, firmaImg, firmaCliente, qrVerificacion, rastro }));
  const blob = await pdfDeHojas(html, {
    onProgreso,
    ...(liviano
      ? { escala: 2.5, formato: "JPEG", calidad: 0.92 }
      : { escala: 2.5, formato: "JPEG", calidad: 0.9 }),
    antesDeFotografiar: repartirConMedidasReales,
    mensajeError: "No se pudo preparar el acta de entrega.",
    mensajeVacio: "El acta no contiene páginas.",
  });
  const nombre = nombreDocumento("Acta de entrega", [acta?.id, acta?.direccionObra, acta?.contratante]);
  return { blob, nombre: `${nombre}.pdf` };
}

export async function descargarActaPdf(acta, opciones = {}) {
  const { blob, nombre } = await generarActaPdf(acta, opciones);
  // El acta firmada sale en una sola hoja: la firma del cliente y el QR de
  // verificacion ya van en su recuadro «Recibe conforme», asi que la hoja de
  // constancia al final repetia lo mismo y hacia de dos hojas lo que es un
  // formato de una.
  //
  // El detalle de respaldo -IP, navegador, veces que abrio el enlace y la
  // huella SHA-256 del PDF- no se pierde: sigue a un clic en «PDF con
  // constancia», en el panel de firma de la obra, y detras del QR.
  const firmada = opciones.firmaCliente?.estado === "firmado";
  const nombreFinal = firmada ? nombre.replace(/\.pdf$/i, " - firmada.pdf") : nombre;
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreFinal;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
