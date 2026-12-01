// Fichas tecnicas que se anexan al PDF de una certificacion.
//
// Son los PDF de producto que Ingeanclajes entrega con cada sistema (punto
// de anclaje, soportes, tensor, escalera...). Estan en public/fichas-tecnicas
// y salen de la carpeta «2. FICHAS TÉCNICAS» de la empresa. Para cambiar una
// ficha se reemplaza el archivo ahi y se publica.
//
// QUE FICHAS VAN CON CADA CERTIFICACION. La certificacion no guarda en la base
// el «tipo de sistema» que se elige en el formulario, asi que se deduce de lo
// que si guarda: el texto del sistema certificado, los elementos instalados y
// si es de escaleras. Una certificacion puede llevar varios sistemas (puntos
// de anclaje y linea de vida): se juntan las fichas de todos. Antes de
// descargar se pueden quitar o agregar.

export const SISTEMA_PA = "Puntos de anclaje";
export const SISTEMA_LVH = "Líneas de vida horizontales";
export const SISTEMA_LVV = "Línea de vida vertical";
export const SISTEMA_ESCALERA = "Escalera fija";

const RUTA = "/fichas-tecnicas/";

/**
 * Catalogo. `sistemas`: con cuales sale marcada sola. Sin sistemas, es
 * opcional: aparece en la lista para marcarla a mano.
 * `vence`: los certificados de calibracion valen un año; vencidos no se
 * marcan solos y se avisa.
 */
export const FICHAS_TECNICAS = [
  { id: "punto-de-anclaje", nombre: "Punto de anclaje Ø 5/8\"", archivo: "punto-de-anclaje.pdf", sistemas: [SISTEMA_PA] },
  { id: "equipo-enerpac", nombre: "Equipo de prueba ENERPAC", archivo: "equipo-enerpac.pdf", sistemas: [SISTEMA_PA] },
  // Validez de un año desde la calibracion (asi lo dice el de KLÜG).
  { id: "calibracion-klug", nombre: "Calibración manómetro KLÜG", archivo: "calibracion-klug-2025.pdf", sistemas: [SISTEMA_PA], vence: "2026-10-22" },
  { id: "calibracion-smart", nombre: "Calibración manómetro SMART", archivo: "calibracion-smart-2025.pdf", sistemas: [SISTEMA_PA], vence: "2026-02-05" },
  { id: "soporte-lateral", nombre: "Soporte lateral", archivo: "soporte-lateral.pdf", sistemas: [SISTEMA_LVH] },
  { id: "soporte-intermedio", nombre: "Soporte intermedio", archivo: "soporte-intermedio.pdf", sistemas: [SISTEMA_LVH] },
  { id: "soporte-intermedio-pitillo", nombre: "Soporte intermedio tipo pitillo", archivo: "soporte-intermedio-pitillo.pdf", sistemas: [SISTEMA_LVH] },
  { id: "tensor", nombre: "Tensor", archivo: "tensor.pdf", sistemas: [SISTEMA_LVH] },
  { id: "carro-deslizador", nombre: "Carro deslizador", archivo: "carro-deslizador.pdf", sistemas: [SISTEMA_LVH] },
  { id: "arandela-plana", nombre: "Arandela plana", archivo: "arandela-plana.pdf", sistemas: [SISTEMA_PA, SISTEMA_LVH] },
  { id: "tuerca-hexagonal", nombre: "Tuerca hexagonal", archivo: "tuerca-hexagonal.pdf", sistemas: [SISTEMA_PA, SISTEMA_LVH] },
  { id: "varilla-roscada", nombre: "Varilla roscada", archivo: "varilla-roscada.pdf", sistemas: [SISTEMA_PA, SISTEMA_LVH] },
  { id: "linea-de-vida-vertical", nombre: "Línea de vida vertical", archivo: "linea-de-vida-vertical.pdf", sistemas: [SISTEMA_LVV] },
  { id: "escalera-con-lvv", nombre: "Escalera con línea de vida vertical", archivo: "escalera-con-lvv.pdf", sistemas: [SISTEMA_ESCALERA] },
  { id: "escalera-vertical", nombre: "Escalera vertical (sin línea de vida)", archivo: "escalera-vertical.pdf", sistemas: [] },
  { id: "absorbedor-artico-diag", nombre: "Absorbedor de energía ARTICO DIAG", archivo: "absorbedor-artico-diag.pdf", sistemas: [] },
  { id: "absorbedor-reporte-1", nombre: "Reporte de prueba absorbedor · extremo 1", archivo: "absorbedor-reporte-extremo-1.pdf", sistemas: [] },
  { id: "absorbedor-reporte-2", nombre: "Reporte de prueba absorbedor · extremo 2", archivo: "absorbedor-reporte-extremo-2.pdf", sistemas: [] },
];

export const urlFicha = (ficha) => `${RUTA}${ficha.archivo}`;

/** ¿El documento ya vencio en esa fecha (YYYY-MM-DD)? */
export function fichaVencida(ficha, hoy) {
  return Boolean(ficha?.vence) && String(hoy) > String(ficha.vence);
}

const sinTildes = (texto) =>
  String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Sistemas que abarca una certificacion, deducidos de lo que guarda.
 * El tipo de sistema del formulario manda si llega (al crearla); si no, se
 * buscan en el texto del sistema certificado y en los elementos.
 */
export function sistemasDeCertificacion(cert = {}) {
  const sistemas = new Set();
  const tipoSistema = String(cert.tipoSistema || "");
  if ([SISTEMA_PA, SISTEMA_LVH, SISTEMA_LVV, SISTEMA_ESCALERA].includes(tipoSistema)) sistemas.add(tipoSistema);

  const texto = sinTildes([
    cert.tipo,
    cert.tipoSistema,
    cert.sistema,
    ...(Array.isArray(cert.elementos) ? cert.elementos : []),
  ].join(" \n "));

  if (/escalera/.test(texto) || cert.formatoEscalera === true) sistemas.add(SISTEMA_ESCALERA);
  if (/puntos? de anclaje|punto de anclaje artico|anclajes? artico/.test(texto)) sistemas.add(SISTEMA_PA);
  if (/linea(s)? de vida horizontal|soportes? (laterales|intermedi)|carro deslizador/.test(texto)) sistemas.add(SISTEMA_LVH);
  // La vertical que va en una escalera ya la cubre la ficha de escalera con LVV.
  if (/linea(s)? de vida vertical|dispositivo deslizante|absorbedor de caida/.test(texto) && !sistemas.has(SISTEMA_ESCALERA)) {
    sistemas.add(SISTEMA_LVV);
  }
  return [...sistemas];
}

/**
 * ¿La escalera certificada lleva linea de vida vertical? Lo dice el tipo de
 * escalera elegido («Tipo gato con linea de vida vertical»). Las
 * certificaciones de antes no tenian ese dato y todas se hacian con su linea.
 */
export function escaleraConLinea(cert = {}) {
  const tipo = sinTildes(cert?.tipoEscalera).trim();
  if (!tipo) return true;
  return /linea de vida/.test(tipo);
}

/**
 * Las fichas con su estado para una certificacion: cuales van marcadas solas
 * y cuales estan vencidas. En el orden del catalogo, que es el orden en que
 * se anexan al PDF.
 */
export function fichasParaCertificacion(cert = {}, hoy = "") {
  const sistemas = sistemasDeCertificacion(cert);
  const conEscalera = sistemas.includes(SISTEMA_ESCALERA);
  const conLinea = escaleraConLinea(cert);
  return FICHAS_TECNICAS.map((ficha) => {
    const vencida = fichaVencida(ficha, hoy);
    let aplica = ficha.sistemas.some((s) => sistemas.includes(s));
    // Una escalera sin linea de vida lleva la ficha de la escalera vertical,
    // no la de la escalera con linea.
    if (ficha.id === "escalera-con-lvv") aplica = aplica && conLinea;
    if (ficha.id === "escalera-vertical") aplica = conEscalera && !conLinea;
    return { ...ficha, aplica, vencida, marcada: aplica && !vencida };
  });
}
