// Certificacion en Word (.docx) editable: el mismo texto del documento en
// pantalla (CertificacionDocumento / CertificacionEscalerasDocumento) con un
// formato sencillo. No lleva la franja lateral, la marca de agua ni el sello
// dibujado; si lleva la firma y el QR de verificacion. Las fichas tecnicas
// (PDF anexos) no se pueden meter en un Word.
import QRCode from "qrcode";
import { fmtL, today as hoy } from "../format";
import { selloDe } from "../controlDocumental";
import { enlaceVerificacion } from "../verificacionCertificados";
import { nombreDocumento } from "../nombreArchivo";
import { LOGO_INGEANCLAJES } from "../../assets/embeddedImages";
import { sanitizarCertificado } from "../../screens/Certificaciones/certSanitizer";
import {
  CAPACIDAD_CARGA_ESCALERA,
  PRUEBAS_ESCALERAS_ANSI,
  construirTextoSistema,
  descripcionEscalera,
  esCertificacionCaminadero,
  esCertificacionEscalera,
  recomendacionesDeConexion,
  textoGarantia,
  unAnoDespues,
} from "../../screens/Certificaciones/certConfig";
import { partesTextoSistema } from "../../screens/Certificaciones/renderTextoSistema";
import {
  EMPRESA, COLOR_SUAVE, armarDocx, cargarDocx, cargarImagen, imagenDePngDataUrl, nombreDocx, piezas,
} from "./documentoWord";

const VERDE = "166534";
const FONDO_VERDE = "EEF8F0";
const BORDE_VERDE = "BBF7D0";

/** El QR de verificacion como imagen para Word (null si no se pudo). */
async function qrDe(link) {
  try {
    const dataUrl = await QRCode.toDataURL(link, {
      width: 320, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f172a", light: "#ffffff" },
    });
    return imagenDePngDataUrl(dataUrl);
  } catch {
    return null;
  }
}

/**
 * Arma la certificacion en Word. Devuelve { blob, nombre }.
 * `clientes` y `obras` sirven para limpiar el certificado igual que en
 * pantalla (sanitizarCertificado).
 */
export async function generarCertificacionWord(certRaw, { empresaConfig, firmaImg = "", clientes = [], obras = [] } = {}) {
  const cert = sanitizarCertificado(certRaw, { clientes, obras }) || certRaw || {};
  const d = await cargarDocx();
  const w = piezas(d);
  const { ExternalHyperlink, Paragraph, TextRun } = d;

  const escalera = esCertificacionEscalera(cert);
  const caminadero = !escalera && esCertificacionCaminadero(cert);
  const recert = cert.tipo === "Recertificación";
  const folio = cert.numero || cert.id || (escalera ? "C-2026-ESC" : "C-2026");
  const fechaDoc = cert.fecha || hoy();
  const proxMant = escalera ? (cert.proxMant || unAnoDespues(fechaDoc)) : cert.proxMant;
  const link = enlaceVerificacion({ codigoVerificacion: cert.codigoVerificacion, numero: folio, cliente: cert.cliente });

  const [logo, firma, qr] = await Promise.all([
    cargarImagen(LOGO_INGEANCLAJES, { maxLado: 600 }),
    cargarImagen(firmaImg, { maxLado: 600, transparente: true }),
    qrDe(link),
  ]);

  const titulo = escalera
    ? "Certificación oficial de escaleras"
    : caminadero
      ? (recert ? "Recertificación oficial de caminaderos" : "Certificación oficial de caminaderos")
      : (recert ? "Recertificación oficial de sistemas anticaídas" : "Certificación oficial de sistemas anticaídas");
  const norma = escalera
    ? "En estricto cumplimiento con la Norma ANSI ASC A14.5-2017 · NTC 17025-2017 & Resolución 4272 de 2021"
    : caminadero
      ? "En estricto cumplimiento con la Resolución 4272 de 2021 del Ministerio del Trabajo"
      : "En estricto cumplimiento con la Resolución 4272 de 2021 del Ministerio del Trabajo & Norma ANSI Z359";

  const hijos = [];
  hijos.push(...w.encabezado({
    logo,
    empresa: EMPRESA,
    tituloDoc: titulo,
    numero: `Folio ${folio}`,
    fecha: `Envigado, ${fmtL(fechaDoc)}`,
    control: selloDe(empresaConfig, "certificacion"),
  }));
  hijos.push(w.parrafo(norma, { tam: 9, color: COLOR_SUAVE, despues: 200 }));

  // Destinatario.
  hijos.push(w.parrafo("SEÑORES:", { negrita: true, despues: 0 }));
  hijos.push(w.parrafo(String(cert.cliente || "").toUpperCase(), { negrita: true, tam: 12, despues: 20 }));
  if (cert.nit) hijos.push(w.parrafoMixto([["NIT: "], [cert.nit, { negrita: true }]], { despues: 0 }));
  if (cert.direccion) hijos.push(w.parrafoMixto([["DIRECCIÓN: "], [String(cert.direccion).toUpperCase(), { negrita: true }]], { despues: 0 }));
  hijos.push(w.parrafo("INGEANCLAJES S.A.S.", { negrita: true, tam: 13, alinear: "centro", antes: 200, despues: 120 }));

  // Texto del sistema, con las mismas negritas de la pantalla.
  let sistema = cert.sistema;
  if (escalera && (!sistema || sistema.toLowerCase().includes("consistentes en: treinta"))) {
    sistema = construirTextoSistema({
      tipo: recert ? "Recertificación" : "Certificación",
      tipoSistema: "Escalera fija",
      cantidad: 1,
      cliente: cert.cliente || "",
      nit: cert.nit || "",
      direccion: cert.direccion || "",
      normativa: "Resolución 4272 de 2021",
      lugar: cert.lugar || "",
      detalle: descripcionEscalera({ tipoEscalera: cert.tipoEscalera, longitud: cert.longitudEscalera || "5.5 metros", cantidad: cert.cantidad || 1 }),
    });
  }
  const partes = partesTextoSistema({ ...cert, sistema });
  if (Array.isArray(partes) ? partes.length : partes?.texto) {
    hijos.push(w.parrafoMixto(
      Array.isArray(partes) ? partes.map(([texto, negrita]) => [texto, { negrita }]) : [[partes.texto]],
      { alinear: "justificado", despues: 160 },
    ));
  }

  const elementos = (Array.isArray(cert.elementos) ? cert.elementos.filter(Boolean) : []).slice(0, escalera ? 8 : undefined);
  const bloqueElementos = () => {
    if (!elementos.length) return;
    hijos.push(w.parrafo("Componentes y elementos utilizados en dicha labor:", { negrita: true, antes: 80, despues: 40 }));
    elementos.forEach((el) => hijos.push(w.vineta(String(el))));
  };
  const cierreComponentes = caminadero
    ? "Dichos componentes garantizan un tránsito seguro y estable sobre la cubierta durante la ejecución de labores con riesgo de caída en alturas. Todos los elementos que componen el caminadero certificado se encuentran en excelente estado técnico y operativo."
    : "Dichos componentes garantizan la fijación, retención y detención segura de los trabajadores durante la ejecución de labores con riesgo de caída en alturas. Todos los elementos que componen los sistemas certificados se encuentran en excelente estado técnico y operativo.";
  const justo = { alinear: "justificado", despues: 100 };
  const n = (t) => [t, { negrita: true }];

  const vigencia = () => w.recuadro([
    [
      w.parrafo("✓ Certificación vigente y homologada", { negrita: true, color: VERDE, despues: 0 }),
      w.parrafo("Apta para auditorías SST, visitas de ARL e inspección de trabajo en alturas.", { tam: 9, color: VERDE, despues: 0 }),
    ],
    [
      w.parrafo("Próxima inspección anual", { negrita: true, tam: 9, color: VERDE, alinear: "derecha", despues: 0 }),
      w.parrafo(proxMant ? `Antes del ${fmtL(proxMant)}` : "Plazo máximo: 12 meses", { negrita: true, alinear: "derecha", despues: 0 }),
    ],
  ], { fondo: FONDO_VERDE, borde: BORDE_VERDE, anchos: [0.62, 0.38] });

  const recomendaciones = (objeto, primera, modificar) => {
    hijos.push(w.seccion("Recomendaciones para tener en cuenta"));
    hijos.push(w.parrafo(`A continuación, se realizan algunas recomendaciones para preservar en buen estado ${objeto} en dicha obra:`, justo));
    [
      primera,
      ...recomendacionesDeConexion(cert),
      modificar,
      "Limpiar de inmediato las estructuras u otros elementos que entren en contacto con químicos en el área.",
    ].forEach((frase) => hijos.push(w.vineta(frase)));
    hijos.push(w.parrafo(
      `Estas recomendaciones son de carácter técnico; su cumplimiento es obligatorio para minimizar el riesgo en trabajo en alturas. Se debe realizar el próximo mantenimiento preventivo de todo el sistema máximo dentro de un (1) año contado a partir de la expedición del presente documento${proxMant ? ` (antes del ${fmtL(proxMant)}).` : "."}`,
      { tam: 9.5, color: COLOR_SUAVE, alinear: "justificado", antes: 60, despues: 100 },
    ));
  };

  if (!escalera) {
    bloqueElementos();
    hijos.push(w.parrafo(cierreComponentes, { ...justo, antes: 60 }));
    hijos.push(vigencia());
    recomendaciones(
      caminadero ? "el caminadero certificado" : "los sistemas anticaídas certificados",
      "Dar aviso de inmediato en caso de registrarse algún evento de caída o impacto para su valoración y diagnóstico.",
      "No modificar ningún elemento del sistema, ya que puede perder sus funciones y generar riesgo para los usuarios.",
    );
  } else {
    const tipoEscalera = String(cert.tipoEscalera || "TIPO GATO").toUpperCase();

    hijos.push(w.seccion("1. Materiales y componentes"));
    hijos.push(w.parrafoMixto([["Las escaleras "], n("ARTICO"), [" son fabricadas con materiales y componentes de alta calidad, los cuales han sido previamente seleccionados y validados para dar cumplimiento a los requisitos de calidad exigidos en la norma "], n("ANSI ASC A14.5-2017"), ["."]], justo));
    hijos.push(w.parrafoMixto([["La validación de los rieles utilizados en estas escaleras se realiza en laboratorios acreditados de acuerdo con lo establecido en planes de calidad internos y las Normas "], n("ASTM D229 – ASTM D790"), [". Los resultados de los ensayos aplicados a los rieles; de tensión, compresión, flexión e impacto cumplen a cabalidad con los requisitos exigidos."]], justo));
    hijos.push(w.parrafoMixto([["Los resultados de las pruebas de rigidez dieléctrica superan ampliamente los "], n("25 kV"), [" efectuada bajo la norma "], n("ASTM D149-2004"), ["."]], justo));
    bloqueElementos();
    hijos.push(w.parrafo(cierreComponentes, { ...justo, antes: 60 }));

    hijos.push(w.seccion("2. Inspecciones de fabricación"));
    hijos.push(w.parrafoMixto([["El producto fue inspeccionado y liberado en cada una de las etapas de fabricación de acuerdo con el plan de calidad interno "], n("PC-CH-003"), [", donde se definen los criterios de conformidad del producto en cada etapa. "], n("INGEANCLAJES S.A.S."), [" verifica cada unidad conforme a los requisitos de la norma "], n("NTC 17025-2017"), [" y la "], n("Resolución 4272 de 2021"), ["."]], justo));

    hijos.push(w.seccion("3. Validación del producto terminado y ensayos de desempeño"));
    hijos.push(w.parrafoMixto([["De acuerdo con los requisitos de la norma "], n("NTC 17025-2017"), ["."]], { despues: 60 }));
    hijos.push(w.parrafoMixto([["Las escaleras "], n("ARTICO"), [" han sido sometidas a pruebas de desempeño exigentes de acuerdo con la norma "], n("ANSI ASC A14.5-2017"), [". Los requisitos de las pruebas han sido especificados con un amplio factor de seguridad para asegurar la capacidad de carga de acuerdo con su clasificación así:"]], justo));
    hijos.push(w.tabla(
      [
        { titulo: "Tipo de escalera", ancho: 0.28 },
        { titulo: "Prueba", ancho: 0.24, alinear: "centro" },
        { titulo: "Requisito", ancho: 0.24, alinear: "centro" },
        { titulo: "Carga de prueba", ancho: 0.24, alinear: "centro" },
      ],
      [[tipoEscalera, CAPACIDAD_CARGA_ESCALERA.prueba, cert.requisitoCarga || CAPACIDAD_CARGA_ESCALERA.requisito, cert.cargaPrueba || CAPACIDAD_CARGA_ESCALERA.cargaPrueba]],
    ));
    hijos.push(w.parrafo("Pruebas aplicadas a este tipo de escaleras:", { negrita: true, antes: 200, despues: 60 }));
    hijos.push(w.tabla(
      [
        { titulo: "Numeral de la norma", ancho: 0.22 },
        { titulo: "Descripción de la prueba", ancho: 0.58 },
        { titulo: "Resultado", ancho: 0.2, alinear: "centro" },
      ],
      PRUEBAS_ESCALERAS_ANSI.map((p) => [p.numeral, p.descripcion, `✓ ${p.resultado}`]),
    ));
    hijos.push(w.parrafo("* No todas las pruebas se aplican a cada lote de fabricación; su periodicidad está definida en el plan de calidad interno.", { tam: 8.5, color: COLOR_SUAVE, cursiva: true, antes: 60 }));

    hijos.push(w.seccion("4. Resultados de conformidad"));
    hijos.push(w.parrafoMixto([["Este producto cumple plenamente con los requisitos de conformidad de acuerdo con la norma "], n("ANSI ASC A14.5-2017"), ["."]], justo));

    hijos.push(w.seccion("5. Garantía de fabricación"));
    hijos.push(w.parrafoMixto([["La garantía por defectos de fabricación de las escaleras "], n("ARTICO"), [" es de "], n(textoGarantia(cert.garantiaAnos)), [" a partir de la fecha de facturación; dicha garantía no cubre daños por el uso inadecuado, desgaste natural no atribuible a falla de materiales ni modificaciones no autorizadas de la escalera."]], justo));

    hijos.push(w.seccion("6. Vigencia técnica y recomendaciones"));
    recomendaciones(
      "los sistemas anticaídas y escaleras certificados",
      "Dar aviso de inmediato en caso de registrarse algún evento de caída o impacto para su respectiva valoración y diagnóstico.",
      "No modificar ningún elemento del sistema ni de la escalera, ya que puede perder sus funciones y generar riesgo para los usuarios.",
    );
    hijos.push(w.parrafoMixto([n("Nota técnica: "), ["Si la línea de vida o la estructura es impactada, ya sea de manera intencional o accidental, la revisión y reparación del sistema tendrá un costo adicional para garantizar su correcto funcionamiento y la seguridad de los usuarios."]], justo));
    hijos.push(vigencia());
    hijos.push(w.parrafo("", { despues: 120 }));
    hijos.push(w.tabla(
      [
        { titulo: "Folio oficial", ancho: 0.2 },
        { titulo: "Clasificación equipo", ancho: 0.22 },
        { titulo: "Normativa de conformidad", ancho: 0.34 },
        { titulo: "Fecha de expedición", ancho: 0.24, alinear: "derecha" },
      ],
      [[folio, tipoEscalera, "ANSI ASC A14.5 · NTC 17025 · Res. 4272/2021", fmtL(fechaDoc)]],
    ));
  }

  // Cierre: firma a la izquierda y QR de verificacion a la derecha.
  hijos.push(w.parrafo("Cordialmente,", { antes: 360, despues: 60 }));
  const bloqueQr = qr ? [
    w.imagen(qr, { maxAncho: 80, maxAlto: 80, alinear: "derecha", despues: 20 }),
    w.parrafo("Verificación digital", { negrita: true, tam: 9, alinear: "derecha", despues: 0 }),
    w.parrafo("Escanea para validar autenticidad y vigencia", { tam: 8, color: COLOR_SUAVE, alinear: "derecha", despues: 0 }),
    w.parrafo(`FOLIO: ${folio}`, { negrita: true, tam: 9, color: "C8102E", alinear: "derecha", despues: 0 }),
    new Paragraph({
      alignment: d.AlignmentType.RIGHT,
      children: [new ExternalHyperlink({
        link,
        children: [new TextRun({ text: "Verificar en línea", style: "Hyperlink", size: 16 })],
      })],
    }),
  ] : [w.parrafo(`FOLIO: ${folio}`, { negrita: true, tam: 9, alinear: "derecha" })];
  hijos.push(w.columnasLibres([
    w.bloqueFirma({ img: firma, nombre: cert.ingeniero || " ", cargo: cert.cargo || "Gerente General", etiqueta: cert.matricula || "" }),
    bloqueQr,
  ], [0.6, 0.4]));

  // El mismo nombre que el PDF (Certificaciones.jsx, tituloDe).
  const c = certRaw || cert;
  const base = nombreDocumento(c.tipo || "Certificación", [c.numero || c.id, c.lugar, c.cliente]);
  const blob = await armarDocx(d, hijos, {
    titulo: base,
    piePagina: `Ingeanclajes S.A.S. · ${recert ? "Recertificación" : "Certificación"} ${folio}`,
  });
  return { blob, nombre: nombreDocx(base) };
}
