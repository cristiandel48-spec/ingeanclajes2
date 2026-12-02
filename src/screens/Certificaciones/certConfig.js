// Elementos y formulario por defecto de certificaciones
import { today } from "../../lib/format";
import { normalizarTextoCertificacion } from "../../lib/normalizarEntrada";
import { SISTEMA_ESCALERA, SISTEMA_LVH, SISTEMA_LVV, SISTEMA_PA, escaleraConLinea, sistemasDeCertificacion } from "../../lib/fichasTecnicas";

export const CERT_ELEMENTOS_DEFAULT = [
  "Perno Grado 8 B7 Ø 5/8",
  "Arandela Ø 5/8",
  "Tuerca Ø 5/8",
  "Cable diámetro 5/16\" (8mm) galvanizado",
  "Tensor cable",
  "Soportes laterales e intermedios",
];

export const RECERT_ELEMENTOS_DEFAULT = [
  "Limpieza sistema completo",
  "Verificación ajuste tuercas y pernos",
  "Laca protectora anticorrosiva en todos los puntos",
  "Tensado de cables",
];

export const CERT_ELEMENTOS_BY_SISTEMA = {
  "Líneas de vida horizontales": [
    "Perno Grado 8 B7 Ø 5/8",
    "Arandela Ø 5/8",
    "Tuerca Ø 5/8",
    "Cable diámetro 5/16\" (8mm) galvanizado",
    "Guardacables",
    "Tensor cable",
    "Soportes laterales e intermedios",
  ],
  "Puntos de anclaje": [
    "Perno Grado 8 B7 Ø 5/8",
    "Arandela Ø 5/8",
    "Tuerca Ø 5/8",
    "Punto de anclaje ARTICO acero galvanizado",
    "Epóxico ProAnchor Elite ESP",
  ],
  "Escalera fija": [
    "Peldaños en acero galvanizado antideslizante",
    "Largueros perfil estructural",
    "Pernos de anclaje estructural Grado 8",
    "Guardacuerpo de protección (jaula de seguridad)",
    "Línea de vida vertical cable de acero Ø 8mm",
    "Absorbedor de energía e impacto",
    "Dispositivo anticaídas deslizante (freno de seguridad)",
    "Tensor y anclajes superior e inferior",
  ],
  "Certificación de Escaleras": [
    "Peldaños en acero galvanizado antideslizante",
    "Largueros perfil estructural",
    "Pernos de anclaje estructural Grado 8",
    "Guardacuerpo de protección (jaula de seguridad)",
    "Línea de vida vertical cable de acero Ø 8mm",
    "Absorbedor de energía e impacto",
    "Dispositivo anticaídas deslizante (freno de seguridad)",
    "Tensor y anclajes superior e inferior",
  ],
  "Línea de vida vertical": [
    "Cable de acero Ø 8mm galvanizado",
    "Absorbedor de caída",
    "Dispositivo deslizante",
    "Anclaje superior e inferior",
    "Tensor y guardacables",
  ],
  // Ejemplo de partida para caminaderos: se ajusta en el formulario como los
  // demas. Sin cifras de carga: esas las pone quien certifica.
  "Caminaderos": [
    "Rejilla o lámina antideslizante del caminadero",
    "Soportes y apoyos sobre la estructura de la cubierta",
    "Tornillería de fijación en acero galvanizado",
    "Baranda o pasamanos lateral",
    "Placa de identificación del sistema",
  ],
  "Certificación de Caminaderos": [
    "Rejilla o lámina antideslizante del caminadero",
    "Soportes y apoyos sobre la estructura de la cubierta",
    "Tornillería de fijación en acero galvanizado",
    "Baranda o pasamanos lateral",
    "Placa de identificación del sistema",
  ],
};

// ── Caminaderos ──────────────────────────────────────────────────────────────
//
// Certificacion de caminaderos: va en el formato general de una hoja (no en
// el de escaleras, que es por pruebas ANSI), con su propio titulo, parrafo,
// elementos y recomendaciones. El parrafo sale de la cotizacion de la obra si
// la hay; si no, del material, la longitud y si lleva baranda.
export const TIPO_CERT_CAMINADEROS = "Certificación de Caminaderos";
export const SISTEMA_CAMINADERO = "Caminaderos";
export const MATERIALES_CAMINADERO = [
  "REJILLA GALVANIZADA",
  "LÁMINA ALFAJOR ANTIDESLIZANTE",
  "REJILLA EN FIBRA DE VIDRIO (PRFV)",
];

export function esCertificacionCaminadero(cert) {
  if (!cert) return false;
  const t = `${cert.tipo || ""} ${cert.tipoSistema || ""}`.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return /caminader|pasarel/.test(t);
}

/** «30 m de caminadero en rejilla galvanizada con baranda lateral». */
export function descripcionCaminadero({ material = "", longitud = "", baranda = true } = {}) {
  const largo = String(longitud || "").trim();
  const metros = largo ? (/[a-z]/i.test(largo) ? largo : `${largo} m`) : "";
  const mat = String(material || "").trim().toLowerCase();
  return [
    metros ? `${metros} de caminadero` : "el caminadero",
    mat ? `en ${mat}` : "",
    baranda ? "con baranda lateral" : "",
  ].filter(Boolean).join(" ");
}

export const PRUEBAS_ESCALERAS_ANSI = [
  { numeral: "8.3.1", descripcion: "Prueba de flexión horizontal", resultado: "Conforme" },
  { numeral: "8.3.2", descripcion: "Prueba de deflexión", resultado: "Conforme" },
  { numeral: "8.3.3", descripcion: "Prueba de carga en escalera inclinada", resultado: "Conforme" },
  { numeral: "8.3.4", descripcion: "Prueba de componentes", resultado: "Conforme" },
  { numeral: "8.3.5", descripcion: "Prueba de flexión de peldaño", resultado: "Conforme" },
  { numeral: "8.3.6", descripcion: "Prueba de unión de peldaño y larguero", resultado: "Conforme" },
  { numeral: "8.3.7", descripcion: "Prueba de torque a peldaño", resultado: "Conforme" },
  { numeral: "8.3.8", descripcion: "Prueba de balanceo lateral", resultado: "Conforme" },
  { numeral: "8.3.9", descripcion: "Prueba de flexión de riel en voladizo", resultado: "Conforme" },
  { numeral: "8.3.10", descripcion: "Prueba de torsión a sección de escalera", resultado: "Conforme" },
  { numeral: "8.3.11", descripcion: "Prueba de deslizamiento de pie de apoyo", resultado: "Conforme" },
  { numeral: "8.3.12", descripcion: "Prueba de extensión de cuerpo de escalera", resultado: "Conforme" },
  { numeral: "8.7.2.1", descripcion: "Prueba cíclica de flexión horizontal", resultado: "Conforme" },
  { numeral: "8.7.2.2", descripcion: "Prueba de desplazamiento relativo de riel lateral", resultado: "Conforme" },
  { numeral: "8.7.3", descripcion: "Prueba cíclica de carga a rieles laterales", resultado: "Conforme" },
];

export const CAPACIDAD_CARGA_ESCALERA = {
  tipo: "TIPO GATO",
  prueba: "Capacidad de carga",
  requisito: "300 lb – 136 kg",
  cargaPrueba: "1200 lb – 544,3 kg",
};

export function esCertificacionEscalera(cert) {
  if (!cert) return false;
  const tipo = String(cert.tipo || "").toLowerCase();
  const tipoSis = String(cert.tipoSistema || "").toLowerCase();
  if (tipo.includes("escalera") || tipoSis.includes("escalera")) return true;
  if (cert.formatoEscalera === true) return true;
  if (cert.formatoEscalera === false) return false;
  const sis = String(cert.sistema || "").toLowerCase();
  if (sis.includes("escalera") && (sis.includes("ansi") || sis.includes("a14.5") || sis.includes("gato") || sis.includes("artico") || sis.includes("metro"))) return true;
  return false;
}

/**
 * La recomendacion de cuantas personas conectar, segun lo certificado.
 *
 * Decia siempre «dos personas por cada linea de vida o tramo entre soportes
 * laterales e intermedios», tambien en certificaciones de solo puntos de
 * anclaje o de escaleras, que no tienen ni linea horizontal ni soportes.
 * Las frases salen de los propios documentos de la empresa: la ficha del
 * punto de anclaje («cada punto atiende a una sola persona a la vez») y la
 * placa de identificacion, que lleva grabado el maximo de usuarios.
 */
export function recomendacionesDeConexion(cert = {}) {
  const sistemas = sistemasDeCertificacion(cert);
  const frases = [];
  // En un caminadero no hay a que conectarse: lo que se pide es transitar
  // solo por el y mantenerlo limpio y despejado.
  if (esCertificacionCaminadero(cert)) {
    frases.push("Transitar únicamente sobre el caminadero, sin salirse a la cubierta, y no apoyar en él cargas o equipos que no correspondan a su uso.");
    frases.push("Mantener la superficie libre de objetos, grasa o agua estancada que la vuelvan resbalosa.");
  }
  if (sistemas.includes(SISTEMA_PA)) {
    frases.push("Conectar una sola persona a la vez por cada punto de anclaje.");
  }
  if (sistemas.includes(SISTEMA_LVH)) {
    frases.push("Conectar como máximo dos personas por cada línea de vida o en cada tramo entre soportes laterales e intermedios.");
  }
  // En una escalera, solo si lleva linea de vida: a una tipo gato sola o con
  // jaula no se le puede pedir que use «la linea de vida vertical».
  if (sistemas.includes(SISTEMA_LVV) || (sistemas.includes(SISTEMA_ESCALERA) && escaleraConLinea(cert))) {
    frases.push("Usar la línea de vida vertical solo con su dispositivo anticaídas deslizante y respetar el número máximo de usuarios grabado en la placa de identificación.");
  }
  if (!frases.length) {
    frases.push("Respetar el número máximo de usuarios grabado en la placa de identificación de cada sistema.");
  }
  return frases;
}

export const getCertDefaultElements = (tipo="Certificación", tipoSistema="", fallback=[])=>{
  if (Array.isArray(fallback) && fallback.length) return [...fallback];
  if (tipo === "Recertificación") return [...RECERT_ELEMENTOS_DEFAULT];
  if (tipo === "Certificación de Escaleras") return [...CERT_ELEMENTOS_BY_SISTEMA["Certificación de Escaleras"]];
  if (tipo === TIPO_CERT_CAMINADEROS) return [...CERT_ELEMENTOS_BY_SISTEMA[TIPO_CERT_CAMINADEROS]];
  if (tipoSistema && CERT_ELEMENTOS_BY_SISTEMA[tipoSistema]) return [...CERT_ELEMENTOS_BY_SISTEMA[tipoSistema]];
  return [...CERT_ELEMENTOS_DEFAULT];
};

// ── Texto del sistema certificado ──────────────────────────────────────────
//
// Se escribia a mano, y en la practica se copiaba del certificado anterior:
// quedaban certificaciones que decian "recertificacion", con el cliente y la
// direccion de otra obra. Ahora el parrafo se arma con lo que se elige en el
// encabezado y se puede retocar despues.

// Como se nombra cada sistema y en que se mide.
const SISTEMAS = {
  "Puntos de anclaje": {
    nombra: (n)=> n === 1 ? "un punto de anclaje" : `${n} puntos de anclaje`,
    cadaUno: "cada punto de anclaje",
    remate: "para su acabado final se pintaron con anticorrosivo y se instalaron las placas de identificación correspondientes a cada punto",
  },
  "Líneas de vida horizontales": {
    nombra: (n)=> n === 1 ? "un metro de línea de vida horizontal" : `${n} metros de línea de vida horizontal`,
    cadaUno: "cada anclaje estructural",
    remate: "se tensionó el cable y se verificó el ajuste de todos los soportes laterales e intermedios",
  },
  "Línea de vida vertical": {
    nombra: (n)=> n === 1 ? "un metro de línea de vida vertical" : `${n} metros de línea de vida vertical`,
    cadaUno: "cada anclaje superior e inferior",
    remate: "se verificó el desplazamiento del dispositivo deslizante y el estado del absorbedor de caída",
  },
  "Escalera fija": {
    nombra: (n)=> n === 1 ? "una escalera fija con línea de vida vertical" : `${n} escaleras fijas con línea de vida vertical`,
    cadaUno: "cada punto de fijación",
    remate: "se verificó el ajuste de peldaños, largueros y guardacuerpo lateral",
  },
  "Caminaderos": {
    nombra: (n)=> !n ? "el caminadero" : n === 1 ? "un metro de caminadero" : `${n} metros de caminadero`,
    cadaUno: "cada soporte",
    remate: "se verificó la fijación de la superficie de tránsito a sus soportes y el estado de la baranda",
  },
};

const SISTEMA_GENERICO = {
  // Sin numero -que es lo normal desde que la cantidad no se escribe a mano-
  // se habla del sistema en singular y sin cifra. El detalle exacto ya va en
  // el "Alcance certificado", que sale de la cotizacion.
  nombra: (n)=> !n
    ? "el sistema de protección contra caídas"
    : n === 1 ? "un sistema de protección contra caídas" : `${n} sistemas de protección contra caídas`,
  cadaUno: "cada punto de anclaje",
  remate: "se verificó el estado general de todos los componentes",
};

const enMayuscula = (texto)=>String(texto || "").trim().toUpperCase();

// ── Escaleras ────────────────────────────────────────────────────────────────
//
// El parrafo de una certificacion de escaleras decia siempre «escalera fija
// con su respectiva linea de vida vertical», aunque en el formulario se
// eligiera tipo gato sin linea, con jaula o marinera. Ahora sale del tipo
// elegido y de la longitud.

const NUMEROS = ["", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"];

/**
 * «una (1) escalera tipo gato de 6 m con su respectiva línea de vida
 * vertical», a partir del tipo de escalera del formulario.
 */
export function descripcionEscalera({ tipoEscalera = "", longitud = "", cantidad = 1 } = {}) {
  const n = Math.max(1, Number(cantidad) || 1);
  const tipo = String(tipoEscalera || "TIPO GATO").trim().toLowerCase().replace(/\s+/g, " ");
  // Lo que va despues de «con» (la linea, la jaula) va al final, despues de
  // la longitud: «escalera tipo gato de 6 m con jaula de seguridad».
  const [nombre, ...resto] = tipo.split(/\s+con\s+/);
  let clase = nombre.startsWith("escalera") ? nombre.replace(/^escalera\s*/, "") : nombre;
  clase = clase.trim();
  const sustantivo = n === 1 ? "escalera" : "escaleras";
  const cuantas = NUMEROS[n] ? `${n === 1 ? "una" : NUMEROS[n]} (${n})` : String(n);
  const largo = String(longitud || "").trim();
  let complemento = resto.join(" con ").trim();
  if (/^l[ií]nea de vida/.test(complemento)) {
    complemento = `${n === 1 ? "su respectiva" : "sus respectivas"} ${complemento.replace(/^l[ií]nea/, n === 1 ? "línea" : "líneas")}`
      .replace(/vertical$/, n === 1 ? "vertical" : "verticales");
  }
  return [
    `${cuantas} ${sustantivo}${clase ? ` ${clase}` : ""}`,
    largo ? `de ${largo}` : "",
    complemento ? `con ${complemento}` : "",
  ].filter(Boolean).join(" ");
}

/** El tipo de escalera que describe un texto (un item de la cotizacion). */
export function tipoEscaleraDesdeTexto(texto = "") {
  const t = String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (/marinera/.test(t)) return "ESCALERA MARINERA";
  if (/gato/.test(t) && /jaula/.test(t)) return "TIPO GATO CON JAULA DE SEGURIDAD";
  if (/linea de vida/.test(t)) return "TIPO GATO CON LÍNEA DE VIDA VERTICAL";
  if (/gato/.test(t)) return "TIPO GATO";
  if (/fija/.test(t)) return "ESCALERA FIJA VERTICAL";
  return "";
}

/** «dos (2) años» de garantia. */
export function textoGarantia(anos) {
  const n = Math.max(1, Math.round(Number(anos) || 2));
  const palabra = NUMEROS[n] === "una" ? "un" : NUMEROS[n];
  return `${palabra ? `${palabra} (${n})` : n} ${n === 1 ? "año" : "años"}`;
}


/**
 * Arma el parrafo del sistema certificado con los datos del encabezado.
 * Devuelve "" si falta lo minimo para que la frase tenga sentido.
 */
/**
 * El cuerpo de la frase que certifica.
 *
 * El documento lo envuelve: "CERTIFICA que ___ cumplen a cabalidad con la
 * Resolucion 4272...". Aqui se arma solo lo del medio, con los datos que ya
 * estan en el sistema:
 *
 *   5 puntos de anclaje NACIONALES ARTICO SAFE WORK instalados en EL CUARTO DE
 *   ASCENSORES con NIT: 901204204-0 (SRP CONSTRUCCIONES S.A.S) con DIRECCION:
 *   CALLE 11 SUR #29D 27 TERRAZAS DE SAN MICHEL
 *
 * De donde sale cada parte:
 *   cantidad y descripcion → los items de la cotizacion de la obra
 *   donde se instalo       → las observaciones del informe de actividades
 *   NIT y cliente          → la ficha del cliente o la obra
 *   direccion              → la obra
 *
 * Lo que no haya, simplemente no sale: la frase se arma con lo que hay en vez
 * de dejar huecos o poner "sin datos".
 */
/**
 * El cuerpo de la frase que certifica.
 *
 * El documento lo envuelve: "CERTIFICA que ___ cumplen a cabalidad con la
 * Resolucion 4272...". Aqui va solo lo del medio:
 *
 *   5 puntos de anclaje NACIONALES ARTICO SAFE WORK instalados en EL CUARTO DE
 *   ASCENSORES con NIT: 901204204-0 (SRP CONSTRUCCIONES S.A.S) con DIRECCION:
 *   CALLE 11 SUR #29D 27 TERRAZAS DE SAN MICHEL
 *
 * OJO CON `detalle`: tiene que llegar limpio, solo la descripcion de lo
 * instalado. Un primer intento le paso el detalle tal cual de la cotizacion,
 * con sus cantidades y unidades dentro, y salio esto:
 *
 *   "4 1 Global · CERTIFICACION SISTEMA ANTICAIDAS SAN BLAS; 1 Global · ..."
 *
 * La cantidad iba dos veces y "Global" -que es una unidad de cotizar, no algo
 * que se instale- se colaba en un certificado. Por eso la cantidad se pone
 * aqui una sola vez y el detalle llega ya sin cifras ni unidades.
 */
export const construirTextoSistema = ({
  tipo = "Certificación",
  tipoSistema = "",
  cantidad = 0,
  cliente = "",
  nit = "",
  direccion = "",
  fecha = "",
  fechaLarga = "",
  normativa = "Resolución 4272 de 2021",
  // Donde se instalo. Lo escribe quien hace el certificado: "el cuarto de
  // ascensores", "la cubierta del bloque 2". No se adivina de otro documento.
  lugar = "",
  // Que se instalo, ya en limpio.
  detalle = "",
  // En escaleras, el tipo y la longitud del formulario: { tipo, longitud }.
  escalera = null,
  // En caminaderos, { material, longitud, baranda } del formulario.
  caminadero = null,
} = {})=>{
  if(!cliente.trim() && !nit.trim()) return "";

  const n = Number(cantidad) || 0;
  const sistema = SISTEMAS[tipoSistema] || SISTEMA_GENERICO;

  // Sin anteponer la cantidad: lo que llega ya la lleva escrita dentro
  // ("1 linea de vida horizontal de 7 m perimetral"). Ponerla otra vez daba
  // cosas como "4 1 linea de vida...".
  const loInstalado = String(detalle || "").trim().replace(/[.\s]+$/, "");
  // Sin detalle de la cotizacion, una escalera se nombra con el tipo y la
  // longitud elegidos en el formulario.
  const esEscalera = tipoSistema === SISTEMA_ESCALERA || /escalera/i.test(String(tipo));
  const esCaminadero = esCertificacionCaminadero({ tipo, tipoSistema });
  let que = loInstalado
    || (esEscalera && escalera
      ? descripcionEscalera({ tipoEscalera: escalera.tipo, longitud: escalera.longitud, cantidad: n || 1 })
      : esCaminadero && caminadero
        ? descripcionCaminadero(caminadero)
        : sistema.nombra(n));

  if (!/^los sistemas de protecci[oó]n contra ca[ií]das/i.test(que)) {
    que = `los sistemas de protección contra caídas consistentes en: ${que}`;
  }

  const partes = [que];

  const donde = String(lugar || "").trim().replace(/[.\s]+$/, "");
  if (donde) {
    // Sin «la obra» delante si el lugar ya dice que es o trae su articulo:
    // «la cubierta del bloque 2» -> «instalados en LA CUBIERTA DEL BLOQUE 2».
    const prefijo = /^(sede|proyecto|obra|instalaciones|edificio|planta|la|el|los|las|un|una)\b/i.test(donde) ? "" : "la obra ";
    partes.push(`instalados en ${prefijo}${enMayuscula(donde)}`);
  }

  const cli = String(cliente || "").trim();
  const nroNit = String(nit || "").trim();
  if (cli && nroNit) {
    partes.push(`a solicitud de ${enMayuscula(cli)} (NIT: ${nroNit})`);
  } else if (cli) {
    partes.push(`a solicitud de ${enMayuscula(cli)}`);
  } else if (nroNit) {
    partes.push(`con NIT: ${nroNit}`);
  }

  const dirLimpia = String(direccion || "").trim().replace(/[.\s]+$/, "");
  if (dirLimpia) {
    const dirSinPrefijo = dirLimpia.replace(/^(?:con\s+direcci[oó]n(?:\s+en)?\s*(?:la\s+|el\s+)?|con\s+direcci[oó]n\s+|ubicad[ao]\s+en\s*(?:la\s+|el\s+)?|en\s*(?:la\s+|el\s+)?|la\s+|el\s+)/i, "").trim();
    partes.push(`con dirección ${enMayuscula(dirSinPrefijo)}`);
  }

  void fecha; void fechaLarga;

  // El verbo lo decide el tipo: lo que se instala se CERTIFICA y lo que ya
  // estaba se RECERTIFICA.
  const verbo = tipo === "Recertificación" ? "RECERTIFICA" : "CERTIFICA";
  const norm = normativa ? normativa.trim() : "Resolución 4272 de 2021";

  const textoGenerado = `${verbo} que ${partes.join(", ")}, fueron inspeccionados y verificados técnicamente, ` +
    `encontrándose estructuralmente conformes, operativos y aptos para trabajo seguro en alturas, ` +
    `cumpliendo a cabalidad con los requisitos de la ${norm} del Ministerio del Trabajo ` +
    `y los estándares de ingeniería aplicables.`;

  return normalizarTextoCertificacion(textoGenerado);
};

/**
 * Un año justo despues de la fecha dada, en formato YYYY-MM-DD.
 *
 * Es la fecha del proximo mantenimiento, y no se la inventa nadie: el propio
 * certificado dice que debe hacerse «maximo dentro de un año contado a partir
 * de la expedicion del presente documento». Aqui solo se escribe en el campo
 * lo que el documento ya promete.
 *
 * El 29 de febrero se echa un dia atras -al 28- en vez de pasarse al 1 de
 * marzo: el documento dice MAXIMO un año, no un año y un dia.
 */
export const unAnoDespues = (fecha)=>{
  const texto = String(fecha || "").trim();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return "";
  const [ano,mes,dia] = texto.split("-").map(Number);
  const destino = new Date(ano+1, mes-1, dia, 12);
  // Si el dia se desbordo de mes -del 29/02 al 01/03- se retrocede al ultimo
  // dia que si existe.
  if(destino.getMonth() !== mes-1) destino.setDate(0);
  const dos = (n)=>String(n).padStart(2,"0");
  return `${destino.getFullYear()}-${dos(destino.getMonth()+1)}-${dos(destino.getDate())}`;
};

export const buildCertForm = (overrides={})=>{
  const tipo = overrides.tipo || "Certificación";
  const esTipoCaminadero = tipo === TIPO_CERT_CAMINADEROS;
  const tipoSistema = overrides.tipoSistema || (esTipoCaminadero ? SISTEMA_CAMINADERO : "");
  const fecha = overrides.fecha || today();
  const esTipoEscalera =
    String(tipo).toLowerCase().includes("escalera") ||
    String(tipoSistema).toLowerCase().includes("escalera");
  const formatoEscalera = esTipoEscalera ? true : Boolean(overrides.formatoEscalera);
  return {
    // Antes venia fijo en "OB-001": si esa obra no existia, el desplegable
    // mostraba otra pero se guardaba un id inexistente, y el cliente y la
    // direccion quedaban vacios. Ahora lo define quien abre el formulario.
    obraId: overrides.obraId ?? "",
    // Donde se instalo, con sus palabras. No sale de ningun otro documento.
    lugar: overrides.lugar ?? "",
    tipo,
    tipoSistema,
    formatoEscalera,
    tipoEscalera: overrides.tipoEscalera || "TIPO GATO",
    longitudEscalera: overrides.longitudEscalera || "",
    cargaPrueba: overrides.cargaPrueba || "1200 lb – 544,3 kg",
    requisitoCarga: overrides.requisitoCarga || "300 lb – 136 kg",
    garantiaAnos: overrides.garantiaAnos || 2,
    // Caminaderos: alimentan el parrafo cuando la obra no trae cotizacion.
    materialCaminadero: overrides.materialCaminadero || MATERIALES_CAMINADERO[0],
    longitudCaminadero: overrides.longitudCaminadero || "",
    barandaCaminadero: overrides.barandaCaminadero ?? true,
    numero: "",
    fecha,
    cliente: "",
    nit: "",
    direccion: "",
    sistema: "",
    // Cuantos elementos se certifican: alimenta el parrafo automatico.
    cantidad: "",
    // Mientras nadie retoque el parrafo a mano, se rehace solo al cambiar el
    // encabezado. Si ya viene un sistema redactado (como al editar un certificado),
    // manda lo escrito para que no se pierdan las modificaciones del usuario.
    sistemaAuto: overrides.sistema ? false : (overrides.sistemaAuto ?? true),
    normativa: formatoEscalera
      ? (overrides.normativa || "ANSI ASC A14.5-2017 & Resolución 4272 de 2021")
      : (overrides.normativa || "Resolución 4272 de 2021"),
    ingeniero: "ING. JHON JAIME SEPÚLVEDA LONDOÑO",
    cargo: overrides.cargo || "Gerente General",
    matricula: "MP. 05256-409949",
    // Este campo es el que alimenta las alertas de Vencimientos y del
    // Dashboard. Nacia vacio y habia que acordarse de llenarlo: el que se
    // olvidaba dejaba el certificado invisible, y la recertificacion del año
    // siguiente se perdia sin que nadie se enterara. Ahora viene propuesto.
    proxMant: unAnoDespues(fecha),
    // Mientras nadie lo toque a mano se rehace al cambiar la fecha, igual que
    // el parrafo del sistema con `sistemaAuto`.
    proxMantAuto: true,
    elementos: getCertDefaultElements(tipo, tipoSistema, overrides.elementos),
    ...overrides,
    ...(esTipoEscalera ? { formatoEscalera: true } : {}),
    // Al editar una de caminaderos guardada, el tipo de sistema no viaja a la
    // base: sale del tipo de certificacion.
    ...(esTipoCaminadero ? { tipoSistema: SISTEMA_CAMINADERO, formatoEscalera: false } : {}),
  };
};
