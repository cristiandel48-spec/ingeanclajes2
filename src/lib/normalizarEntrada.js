// Normalizacion de lo que la gente escribe en los formularios.
//
// Los datos que se capturan aqui salen impresos en cotizaciones, informes y
// certificados que ve el cliente. "juan PEREZ  gomez" o " CORREO@X.COM " se
// ven mal en un documento formal, y ademas ensucian las busquedas y los
// listados: "Juan Perez" y "JUAN PEREZ" quedaban como dos personas distintas.
//
// Se aplica al SALIR del campo, no mientras se escribe: corregir tecla a tecla
// mueve el cursor de sitio y pelea con quien esta escribiendo.
//
// Sobre la ortografia: se corrige una LISTA CERRADA de palabras del oficio
// que se escriben mal siempre igual (recidencial, anclage, instalacion sin
// tilde). Lo demas lo subraya el corrector del navegador y lo decide la
// persona: un diccionario del español entero corrigiendo a ciegas haria
// destrozos con marcas y referencias tecnicas.
//
// Los NOMBRES PROPIOS no pasan por esa correccion. "Jose" y "José" no son
// intercambiables en el apellido de alguien, y un cliente que se llama
// "Recidencial S.A.S" tiene derecho a llamarse asi.

// Palabras que dentro de un nombre van en minuscula, salvo al principio.
const CONECTORES = new Set([
  "de", "del", "la", "las", "el", "los", "y", "e", "o", "u", "da", "do",
]);

// Siglas frecuentes en razones sociales, que deben quedar en mayuscula.
const SIGLAS = new Set([
  "sas", "sa", "ltda", "eu", "sca", "esp", "eps", "arl", "ips", "nit", "cc", "ce",
]);

// Preposiciones, conjunciones y artículos que en un título van en minúscula (salvo al inicio)
const MENORES_TITULO = new Set([
  "a", "al", "ante", "bajo", "con", "contra", "de", "del", "desde", "durante",
  "en", "entre", "hacia", "hasta", "para", "por", "según", "segun", "sin",
  "sobre", "tras", "y", "e", "o", "u", "el", "la", "los", "las", "un", "una", "unos", "unas",
]);

// Siglas técnicas frecuentes en títulos de cotizaciones
const SIGLAS_TITULO = new Set([
  "sas", "sa", "ltda", "eu", "sca", "esp", "eps", "arl", "ips", "nit", "cc", "ce",
  "sst", "pvc", "ansi", "osha", "nfc", "nps", "din", "iso", "led", "ac", "dc", "inox",
]);

function capitalizarPalabra(palabra) {
  return palabra.replace(/^([^\p{L}]*)(\p{L})(.*)$/u, (_, previo, primera, resto) => {
    return previo + primera.toLocaleUpperCase("es-CO") + resto.toLocaleLowerCase("es-CO");
  });
}

const limpiarEspacios = (valor) => String(valor ?? "").trim().replace(/\s+/g, " ");

import { corregirOrtografiaLocal } from "./correctorTexto";

// ── Correccion de palabras del oficio y ortografía general ─────────────────
export function corregirPalabras(valor) {
  return corregirOrtografiaLocal(valor);
}

/**
 * Nombres de persona, clientes, ciudades, razones sociales.
 * "  juan   PEREZ gomez " -> "Juan Perez Gomez"
 * "constructora velez sas" -> "Constructora Velez SAS"
 */
/**
 * Títulos formales (portada de cotización, propuestas comerciales):
 * Mayúsculas iniciales por palabra ("Title Case"), dejando conectores y preposiciones
 * en minúscula excepto al inicio. Respeta siglas técnicas (ANSI, OSHA, SST, S.A.S.)
 * y números romanos (II, III, IV).
 *
 * "Sistema de ESCALERAS CertificadAS para Trabajo en Alturas" ->
 * "Sistema de Escaleras Certificadas para Trabajo en Alturas"
 */
export function normalizarTituloFormal(valor) {
  const texto = corregirPalabras(limpiarEspacios(valor));
  if (!texto) return "";

  return texto
    .split(" ")
    .map((palabra, i) => {
      if (!palabra) return "";

      // Si contiene puntos o siglas técnicas explícitas (S.A.S, ANSI, etc.)
      if (palabra.includes(".")) return palabra.toUpperCase();
      const limpia = palabra.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
      if (SIGLAS_TITULO.has(limpia)) return palabra.toUpperCase();

      // Si es número romano ("II", "III", "IV")
      if (/^(?=[MDCLXVI])M*(C[MD]|D?C{0,3})(X[CL]|L?X{0,3})(I[XV]|V?I{0,3})$/i.test(limpia) && limpia.length > 0) {
        return palabra.toUpperCase();
      }

      // Si es conector o preposición menor y NO es la primera palabra
      if (i > 0 && MENORES_TITULO.has(limpia)) {
        return palabra.toLowerCase();
      }

      // Guiones internos: "contra-caídas" -> "Contra-Caídas"
      if (palabra.includes("-")) {
        return palabra
          .split("-")
          .map((sub, j) => {
            const subLimpia = sub.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
            if (j > 0 && MENORES_TITULO.has(subLimpia)) return sub.toLowerCase();
            return capitalizarPalabra(sub);
          })
          .join("-");
      }

      return capitalizarPalabra(palabra);
    })
    .join(" ");
}

export function normalizarNombrePropio(valor) {
  const texto = limpiarEspacios(valor);
  if (!texto) return "";

  return texto
    .split(" ")
    .map((palabra, i) => {
      const plano = palabra.toLowerCase();

      // S.A.S, E.U., iniciales: se respetan en mayuscula.
      if (palabra.includes(".")) return palabra.toUpperCase();
      if (SIGLAS.has(plano.replace(/[^a-z]/g, ""))) return palabra.toUpperCase();
      // Los conectores van en minuscula, pero nunca de primeros.
      if (i > 0 && CONECTORES.has(plano)) return plano;
      // Guiones internos: "maria-jose" -> "Maria-Jose".
      return plano
        .split("-")
        .map((parte) => (parte ? parte[0].toUpperCase() + parte.slice(1) : parte))
        .join("-");
    })
    .join(" ");
}

/**
 * Frases y descripciones: primera letra en mayuscula, el resto como lo
 * escribio la persona. No se toca el interior porque ahi puede haber nombres
 * propios, medidas y referencias que no se deben alterar.
 */
export function normalizarFrase(valor) {
  const texto = corregirPalabras(limpiarEspacios(valor));
  if (!texto) return "";
  // Si viene TODO gritado se baja a minuscula; si no, se respeta.
  const base = texto === texto.toUpperCase() && texto.length > 3 ? texto.toLowerCase() : texto;
  return base[0].toUpperCase() + base.slice(1);
}

/**
 * Textos largos de varios parrafos: corrige las palabras del oficio pero
 * RESPETA los saltos de linea.
 *
 * `normalizarFrase` no sirve para estos campos: aplasta todos los espacios en
 * blanco -saltos incluidos- a un solo espacio, asi que un texto escrito en dos
 * bloques quedaba en un parrafo corrido en cuanto se salia del campo. Tampoco
 * baja a minuscula los renglones que van en mayuscula a proposito, como los
 * encabezados de "ACTIVIDADES REALIZADAS" o "DESCRIPCION".
 */
export function normalizarParrafos(valor) {
  const texto = String(valor ?? "");
  if (!texto.trim()) return "";

  const lineas = texto
    .split("\n")
    .map((linea) => {
      let l = corregirPalabras(linea);
      // Limpiar puntos accidentales repetidos ("..", "...")
      l = l.replace(/\.{2,}/g, ".");
      // Limpiar espacios indebidos antes de signos
      l = l.replace(/\s+([.,;:])(?!\d)/g, "$1");
      // Espacio después de coma o punto y coma
      l = l.replace(/([,;:])([A-Za-zÁÉÍÓÚáéíóúñÑ])/g, "$1 $2");
      return l.replace(/[ \t]+/g, " ").trim();
    });

  return lineas
    .join("\n")
    // Varias lineas en blanco seguidas se quedan en una: separan parrafos, y
    // mas de una solo abre huecos en el documento impreso.
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const NUMS_FEM = {
  1: "una (1)",
  2: "dos (2)",
  3: "tres (3)",
  4: "cuatro (4)",
  5: "cinco (5)",
  6: "seis (6)",
  7: "siete (7)",
  8: "ocho (8)",
  9: "nueve (9)",
  10: "diez (10)",
  12: "doce (12)",
  15: "quince (15)",
  20: "veinte (20)",
};

const NUMS_MASC = {
  1: "un (1)",
  2: "dos (2)",
  3: "tres (3)",
  4: "cuatro (4)",
  5: "cinco (5)",
  6: "seis (6)",
  7: "siete (7)",
  8: "ocho (8)",
  9: "nueve (9)",
  10: "diez (10)",
  12: "doce (12)",
  15: "quince (15)",
  20: "veinte (20)",
};

function numTexto(n, fem = true) {
  const num = parseInt(n, 10);
  const mapa = fem ? NUMS_FEM : NUMS_MASC;
  return mapa[num] || String(num);
}

/**
 * Elimina conectores y cláusulas huérfanas o repetidas en textos de certificación
 * (por ejemplo "a solicitud, a solicitud, a solicitud de ...", "; más más ...", "(NIT: X) (NIT: X)").
 */
export function limpiarConectoresRepetidosCertificacion(valor) {
  let s = String(valor || "");
  if (!s) return s;

  let previo = "";
  let guard = 0;
  while (s !== previo && guard < 12) {
    previo = s;
    guard++;

    // Verbo inicial duplicado ("CERTIFICA que CERTIFICA que ...")
    s = s.replace(/^(CERTIFICA|RECERTIFICA)\s+que\s+(?:(?:CERTIFICA|RECERTIFICA)\s+que\s+)+/i, "$1 que ");

    // Prefijo "los sistemas de protección contra caídas consistentes en:" duplicado
    s = s.replace(
      /(los\s+sistemas\s+de\s+protecci[oó]n\s+contra\s+ca[ií]das\s*(?:instalados,?\s*)?consistentes\s+en:\s*)(?:los\s+sistemas\s+de\s+protecci[oó]n\s+contra\s+ca[ií]das\s*(?:instalados,?\s*)?consistentes\s+en:\s*)+/gi,
      "$1"
    );

    // Conector "a solicitud" / "a solicitud de" / "por encargo de" huérfano antes de otro "a solicitud" / "por encargo"
    s = s.replace(
      /(?:,\s*|\s+)(?:a\s+solicitud(?:\s+de)?|por\s+encargo(?:\s+de)?)\s*(?=,\s*(?:a\s+solicitud|por\s+encargo)\b)/gi,
      ""
    );
    s = s.replace(
      /\b(?:a\s+solicitud(?:\s+de)?|por\s+encargo(?:\s+de)?)\s+(?=(?:a\s+solicitud|por\s+encargo)\b)/gi,
      ""
    );
    s = s.replace(
      /,\s*solicitud(?:\s+de)?\s*(?=,\s*a\s+solicitud\b)/gi,
      ""
    );

    // Conector "a solicitud" / "a solicitud de" huérfano sin cliente justo antes de otra cláusula o cierre
    s = s.replace(
      /(?:,\s*|\s+)a\s+solicitud(?:\s+de)?\s*(?=(?:,\s*(?:instalad[ao]s?\s+en|con\s+NIT|con\s+direcci[oó]n|ubicad[ao]\s+en|fueron\s+inspeccionados|cumplen\s+a\s+cabalidad)\b)|$)/gi,
      ""
    );

    // Conector "instalados en (la obra/sede)" huérfano antes de otro "instalados en"
    s = s.replace(
      /(?:,\s*|\s+)instalad[ao]s?\s+en(?:\s+(?:la\s+(?:obra|sede)|el\s+proyecto|las\s+instalaciones(?:\s+de)?))?\s*(?=,\s*instalad[ao]s?\s+en\b)/gi,
      ""
    );

    // Conector "con dirección (en)" huérfano antes de otro "con dirección"
    s = s.replace(
      /,\s*con\s+direcci[oó]n(?:\s+en)?\s*(?=,\s*con\s+direcci[oó]n\b)/gi,
      ""
    );

    // "; más más ..." -> "; más "
    s = s.replace(/(?<![\p{L}\p{N}])(?:m[aá]s\s+){2,}/giu, "más ");

    // "adicionales adicionales" -> "adicionales"
    s = s.replace(/(?<![\p{L}\p{N}])(?:adicionales\s+)+adicionales(?![\p{L}\p{N}])/giu, "adicionales");

    // "(NIT: X) (NIT: X)" repetido
    s = s.replace(/(\(\s*NIT\s*:\s*[^)]+\))(?:\s*\1)+/gi, "$1");

    // Preposiciones / artículos repetidos accidentalmente ("de de", "en en", "con con", "la la")
    s = s.replace(/(?<![\p{L}\p{N}])(de|en|la|el|los|las|con|por|para|que|y)\s+\1(?![\p{L}\p{N}])/giu, "$1");

    // Signos de puntuación repetidos (", ,", "; ;")
    s = s.replace(/(?:,\s*){2,}/g, ", ");
    s = s.replace(/(?:;\s*){2,}/g, "; ");
  }

  return s;
}

function quitarParentesisEnvolventes(valor) {
  let s = String(valor || "").trim();
  if (/^\([^()]+\)$/.test(s)) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

/**
 * Embellece y sintetiza técnicamente las descripciones de actividades de obra
 * para convertirlas en un alcance de certificación impecable e idempotente.
 */
function embellecerDetalleCertificacion(raw) {
  let str = String(raw || "").trim();
  if (!str) return str;

  // Quitar prefijo repetido si llega envuelto varias veces
  str = str
    .replace(
      /^(?:los\s+sistemas\s+de\s+protecci[oó]n\s+contra\s+ca[ií]das\s*(?:instalados,?\s*)?(?:consistentes\s+en:?\s*)?)+/i,
      ""
    )
    .trim();

  if (!str) return "los sistemas de protección contra caídas";

  // Limpiar prefijos comerciales redundantes de recertificación / certificación anual cuando se colaron en el detalle
  // Ej: "once (11) recertificación anual puntos de anclaje" -> "once (11) puntos de anclaje"
  // Ej: "un (1) recertificación anual puntos de anclaje" -> "puntos de anclaje"
  str = str.replace(
    /^([a-záéíóúñ]+(?:\s+y\s+[a-záéíóúñ]+)?\s*\(\s*\d+\s*\)\s*|\d+\s*)?(?:servicio\s+de\s+)?(?:(?:inspecci[oó]n|reinspecci[oó]n|mantenimiento(?:\s+preventivo)?)\s*(?:,\s*|\s+y\s+|\s+e\s+))*(?:recertificaci[oó]n|certificaci[oó]n)(?:\s+t[eé]cnica)?(?:\s+anual)?(?:\s+de)?\s+(?=[\p{L}\p{N}])/iu,
    (match, cant) => {
      const c = String(cant || "").trim();
      if (/^un[oa]?\s*\(\s*1\s*\)$/i.test(c)) return "";
      return c ? `${c} ` : "";
    }
  ).trim();

  // Limpiar frases repetitivas de notas de campo ("Instalación de líneas de vida...", "Instalación de puntos de anclaje...")
  str = str.replace(/(?:^|[.;])\s*instalaci[oó]n\s+(?:de\s+)?(?:l[ií]neas?\s+de\s+vida|puntos?\s+de\s+anclaje[s]?|sistemas?\s+antica[ií]das?)[.:]?\s*/gi, "; ");

  // Normalizar unidades y metros: "10ml" -> "10 m", "32ml" -> "32 m"
  str = str.replace(/(\d+)\s*(?:ml|mts?|metros?(?:\s+lineales)?)(?!\w)/gi, "$1 m");
  // Número corto suelto tras "de" antes de "y", coma o punto: "de 45 y" -> "de 45 m y" (evita años como 2021)
  str = str.replace(/\bde\s+(\d{1,3})\s+(y|,|\.)/gi, (m, num, sig) => (Number(num) <= 500 ? `de ${num} m ${sig}` : m));

  // Estandarizar "puntos de anclajes" -> "puntos de anclaje"
  str = str.replace(/\bpuntos?\s+de\s+anclajes\b/gi, "puntos de anclaje");

  // Limpiar punto y coma inicial si quedó
  str = str.replace(/^[;,\s]+|[;,\s]+$/g, "").trim();

  // Dividir por bloques/tramos (punto y coma, o punto seguido que no sea abreviatura)
  const rawBloques = str
    .split(/;\s+|(?<!\b(?:No|Nro|Art|Res|Cap|Num|Ref|aprox|pág|pag|S\.A|E\.U|Ltda))\.\s+/i)
    .map((s) => s.replace(/^m[aá]s\s+/i, "").trim())
    .filter(Boolean);

  // Procesar números en palabras sin duplicar si ya están formateados
  const bloques = rawBloques.map((bloque) => {
    let b = bloque;
    b = b.replace(/(?<!\(\s*)\b1\s+l[ií]nea\b/gi, "una (1) línea");
    b = b.replace(/(?<!\(\s*)\b(\d+)\s+l[ií]neas\b/gi, (m, n) => numTexto(n, true) + " líneas");
    b = b.replace(/(?<!\(\s*)\b1\s+punto\s+de\s+anclaje\b/gi, "un (1) punto de anclaje");
    b = b.replace(/(?<!\(\s*)\b(\d+)\s+puntos?\s+de\s+anclaje\b/gi, (m, n) => numTexto(n, false) + " puntos de anclaje");
    return b;
  });

  if (bloques.length === 0) return "los sistemas de protección contra caídas consistentes en: " + str;

  let finalDetalle = "";
  if (bloques.length === 4) {
    const b3SinAdicionales = bloques[3].replace(/\s+adicionales$/i, "");
    const tramo1 = `${bloques[0]} con ${bloques[1]}`;
    const tramo2 = `${bloques[2]} con ${b3SinAdicionales} adicionales`;
    finalDetalle = `${tramo1}; más ${tramo2}`;
  } else if (bloques.length === 2) {
    if (/puntos?\s+de\s+anclaje/i.test(bloques[1]) && /l[ií]nea/i.test(bloques[0])) {
      finalDetalle = `${bloques[0]} con ${bloques[1]}`;
    } else {
      finalDetalle = `${bloques[0]}; más ${bloques[1]}`;
    }
  } else {
    finalDetalle = bloques.join("; ");
  }

  return "los sistemas de protección contra caídas consistentes en: " + finalDetalle;
}

const FRONTERA_CLAUSULA_CERT =
  "(?=(?:,\\s*(?:instalad[ao]s?\\s+en\\b|a\\s+solicitud\\s+de\\b|por\\s+encargo\\s+de\\b|con\\s+NIT\\s*:|con\\s+direcci[oó]n\\b|ubicad[ao]\\s+en\\b))|$)";

/**
 * Reestructura y embellece el texto completo de una certificación de forma 100% idempotente,
 * soportando paréntesis y comas en nombres de clientes y obras (ej. "COLOMBIA (MALL SANTANA)").
 */
function embellecerTextoCompletoCertificacion(texto) {
  let t = String(texto || "").trim();
  if (!t) return t;

  t = t
    .replace(/^INGEANCLAJES\s+S\.?A\.?S\.?\s+/i, "")
    .replace(/^(CERTIFICA|RECERTIFICA)\s*:\s*(?=los\s+sistemas\b)/i, "$1 que ");

  t = limpiarConectoresRepetidosCertificacion(t);

  const mVerbo = t.match(/^(CERTIFICA|RECERTIFICA)\s+que\s+/i);
  if (!mVerbo) return t;

  const verbo = mVerbo[1].toUpperCase();
  const afterVerbo = t.slice(mVerbo[0].length);
  const mCierre = afterVerbo.match(/(,\s*(?:fueron\s+inspeccionados|cumplen\s+a\s+cabalidad)[\s\S]*)$/i);
  const cuerpo = mCierre ? afterVerbo.slice(0, mCierre.index) : afterVerbo;

  let remaining = limpiarConectoresRepetidosCertificacion(cuerpo);

  // 1. Extraer todas las cláusulas de dirección (desduplicando si había varias)
  let direccion = "";
  const reDir = new RegExp(
    `,\\s*(?:con\\s+DIRECCI[OÓ]N\\s*:\\s*|con\\s+direcci[oó]n(?:\\s+en)?\\s*(?:la\\s+|el\\s+)?|ubicad[ao]\\s+en\\s*(?:la\\s+|el\\s+)?)([\\s\\S]+?)${FRONTERA_CLAUSULA_CERT}`,
    "gi"
  );
  remaining = remaining.replace(reDir, (_, capDir) => {
    const cand = String(capDir || "").trim();
    if (cand && !direccion) direccion = cand;
    return "";
  });

  // 2. Extraer cliente y NIT (soportando paréntesis internos como "(MALL SANTANA)" y desduplicando si se repitió)
  let nit = "";
  let cliente = "";
  const reSolicitud = new RegExp(
    `,\\s*(?:a\\s+solicitud\\s+de|por\\s+encargo\\s+de)\\s+([\\s\\S]+?)${FRONTERA_CLAUSULA_CERT}`,
    "gi"
  );
  let huboSolicitud = false;
  remaining = remaining.replace(reSolicitud, (_, rawCliCap) => {
    huboSolicitud = true;
    let rawCli = String(rawCliCap || "").trim().replace(/[\s,]+$/, "");
    // Extraer uno o varios "(NIT: ...)" al final sin truncar otros paréntesis del nombre del cliente
    let mNitFinal = rawCli.match(/^(.*?)\s*\(\s*NIT\s*:\s*([^)]+)\)\s*$/i);
    while (mNitFinal) {
      rawCli = mNitFinal[1].trim();
      if (!nit) nit = mNitFinal[2].trim();
      mNitFinal = rawCli.match(/^(.*?)\s*\(\s*NIT\s*:\s*([^)]+)\)\s*$/i);
    }
    if (rawCli && !cliente) cliente = rawCli;
    return "";
  });

  if (!huboSolicitud) {
    const reSoloNit = new RegExp(
      `,\\s*con\\s+NIT\\s*:\\s*([0-9kK.\\s-]+?)(?:\\s*\\(([^)]+)\\))?${FRONTERA_CLAUSULA_CERT}`,
      "gi"
    );
    remaining = remaining.replace(reSoloNit, (_, capNit, capCli) => {
      if (capNit && !nit) nit = capNit.trim();
      if (capCli && !cliente) cliente = capCli.trim();
      return "";
    });
  }

  // 3. Extraer lugar / obra de instalación (soportando paréntesis como "COLOMBIA (MALL SANTANA)")
  let lugar = "";
  const reLugar = new RegExp(
    `(?:,\\s*|\\s+)instalad[ao]s?\\s+en\\s+(?:la\\s+(?:sede|obra)\\s+|el\\s+proyecto\\s+|las\\s+instalaciones\\s+de\\s+)?([\\s\\S]+?)${FRONTERA_CLAUSULA_CERT}`,
    "gi"
  );
  remaining = remaining.replace(reLugar, (_, capLugar) => {
    const cand = String(capLugar || "").trim().replace(/[\s,]+$/, "");
    if (cand && !lugar) lugar = cand;
    return "";
  });

  // Limpiar cualquier conector residual al final del detalle
  let rawDetalle = limpiarConectoresRepetidosCertificacion(remaining)
    .replace(/(?:,\s*|\s+)a\s+solicitud(?:\s+de)?\s*$/i, "")
    .trim()
    .replace(/[\s,]+$/, "");
  rawDetalle = rawDetalle
    .replace(
      /^(?:los\s+sistemas\s+de\s+protecci[oó]n\s+contra\s+ca[ií]das\s*(?:instalados,?\s*)?(?:consistentes\s+en:?\s*)?)+/i,
      ""
    )
    .trim();
  const detalleLindo = embellecerDetalleCertificacion(rawDetalle);

  let cleanLugar = quitarParentesisEnvolventes(lugar);
  cleanLugar = cleanLugar.replace(/^(?:la\s+|el\s+|las\s+)?(?:sede|obra|proyecto|instalaciones)\s+/i, "").trim();
  const cleanCliente = quitarParentesisEnvolventes(cliente);
  const cleanNit = nit.replace(/^NIT\s*:?\s*/i, "").trim();
  let cleanDir = direccion.trim();
  if (cleanDir && (cleanDir.toLowerCase().includes("caucasia epm") || cleanDir.toLowerCase() === cleanLugar.toLowerCase())) {
    cleanDir = "";
  }

  const partes = [detalleLindo];
  if (cleanLugar) {
    // Sin «la obra» si el lugar ya trae su articulo («LA CUBIERTA DEL
    // CUARTO DE ASCENSORES»): salia «instalados en la obra LA CUBIERTA…».
    const prefijo = /^(sede|proyecto|obra|instalaciones|edificio|planta|la|el|los|las|un|una)\b/i.test(cleanLugar) ? "" : "la obra ";
    partes.push(`instalados en ${prefijo}${cleanLugar}`);
  }
  if (cleanCliente && cleanNit) {
    partes.push(`a solicitud de ${cleanCliente} (NIT: ${cleanNit})`);
  } else if (cleanCliente) {
    partes.push(`a solicitud de ${cleanCliente}`);
  } else if (cleanNit) {
    partes.push(`con NIT: ${cleanNit}`);
  }
  if (cleanDir) {
    const dirSinPrefijo = cleanDir.replace(/^(?:con\s+direcci[oó]n(?:\s+en)?\s*(?:la\s+|el\s+)?|con\s+direcci[oó]n\s+|ubicad[ao]\s+en\s*(?:la\s+|el\s+)?|en\s*(?:la\s+|el\s+)?|la\s+|el\s+)/i, "").trim();
    partes.push(`con dirección ${dirSinPrefijo}`);
  }

  // Respetar normativa personalizada si ya venía en el cierre oficial
  let textoCierre =
    ", fueron inspeccionados y verificados técnicamente, encontrándose estructuralmente conformes, operativos y aptos para trabajo seguro en alturas, cumpliendo a cabalidad con los requisitos de la Resolución 4272 de 2021 del Ministerio del Trabajo y los estándares de ingeniería aplicables.";
  if (mCierre && /^,\s*fueron\s+inspeccionados\s+y\s+verificados\s+t[eé]cnicamente/i.test(mCierre[1])) {
    textoCierre = mCierre[1].trim();
    if (!textoCierre.endsWith(".")) textoCierre += ".";
  }

  return `${verbo} que ${partes.join(", ")}${textoCierre}`;
}

/**
 * Normaliza, reestructura y autocorrige el texto del sistema certificado.
 * Si detecta actividades de campo sin procesar, las sintetiza en un texto
 * técnico y ejecutivo sin repeticiones, estandariza unidades y cita legal.
 */
export function normalizarTextoCertificacion(valor) {
  const texto = String(valor ?? "");
  if (!texto.trim()) return "";

  let res = corregirOrtografiaLocal(texto);

  // Auto-embellecimiento de certificaciones
  res = embellecerTextoCompletoCertificacion(res);

  // Limpieza adicional de conectores repetidos (incluso en redacciones libres)
  res = limpiarConectoresRepetidosCertificacion(res);

  // 1. Limpiar dobles puntos accidentales ("..", "...")
  res = res.replace(/\.{2,}/g, ".");

  // 2. Limpiar espacios indebidos antes de signos
  res = res.replace(/\s+([.,;:])(?!\d)/g, "$1");

  // 3. Espacio después de coma, punto y coma o dos puntos si va pegado a una letra
  res = res.replace(/([,;:])([A-Za-zÁÉÍÓÚáéíóúñÑ])/g, "$1 $2");

  // 4. Espacio después de punto si no es sigla (evita alterar siglas como "S.A.S" o "E.U.")
  res = res.replace(/(?<!\b[A-Za-zÁÉÍÓÚáéíóúñÑ])\.([A-ZÁÉÍÓÚÑ])/g, ". $1");

  // 5. Limpiar punto suelto antes de "instalados en"
  res = res.replace(/\.\s+(instalad[oa]s? en)\b/gi, ", $1");

  // 6. Estandarización institucional y normativa oficial
  res = res.replace(/\bministerio de[l]? trabajo\b/gi, "Ministerio del Trabajo");
  res = res.replace(/\btrabajo en altura\b/gi, "trabajo en alturas");
  res = res.replace(/\bDIRECCION\b/g, "DIRECCIÓN");
  res = res.replace(/\bRESOLUCION\b/g, "RESOLUCIÓN");
  res = res.replace(/\bCERTIFICACION\b/g, "CERTIFICACIÓN");

  // 7. Limpieza de sede a obra y conectores indebidos en dirección
  res = res.replace(/\binstalad[ao]s?\s+en\s+la\s+sede\b/gi, "instalados en la obra");
  res = res.replace(/\bcon\s+direcci[oó]n\s+en\s+(?:la\s+|el\s+)?/gi, "con dirección ");
  res = res.replace(/\bcon\s+direcci[oó]n\s+en\b/gi, "con dirección ");

  const lineas = res.split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim());
  return lineas.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Correos: siempre en minuscula y sin espacios. */
export function normalizarCorreo(valor) {
  return String(valor ?? "").trim().toLowerCase().replace(/\s+/g, "");
}

/** Cedulas, NIT, numeros de cuenta: se quedan digitos, guiones y puntos. */
export function normalizarDocumento(valor) {
  return String(valor ?? "").trim().replace(/[^\d.\-a-zA-Z]/g, "");
}

/** Celulares: solo digitos, con el "+57" y los espacios quitados. */
export function normalizarTelefono(valor) {
  const digitos = String(valor ?? "").replace(/\D/g, "");
  return digitos.startsWith("57") && digitos.length > 10 ? digitos.slice(2) : digitos;
}

/** Referencias y codigos que por convencion van en mayuscula: "fv-2026-01" -> "FV-2026-01" */
export function normalizarCodigo(valor) {
  return limpiarEspacios(valor).toUpperCase();
}

/**
 * Todo en mayuscula, sin espacios de sobra: "Proco Inc" -> "PROCO INC".
 *
 * Se salta a proposito la regla de nombre propio. Es como se vienen
 * escribiendo a mano los datos de identificacion en los documentos de la
 * empresa: el cliente, el proyecto, la ciudad y la direccion de la obra, que
 * despues viajan tal cual a la cotizacion, al informe y al certificado.
 *
 * NO se aplica a los textos largos -descripcion del avance, observaciones,
 * recomendaciones-: un parrafo entero en mayuscula no hay quien lo lea.
 */
export function normalizarMayusculas(valor) {
  return corregirPalabras(limpiarEspacios(valor)).toUpperCase();
}

/** Nombre de la empresa cliente. Mismo criterio, nombre propio del caso. */
export const normalizarRazonSocial = normalizarMayusculas;

/** Cargo u oficio del empleado. Siempre en mayúsculas por requerimiento de la empresa. */
export const normalizarCargo = normalizarMayusculas;

// ── Avisos ────────────────────────────────────────────────────────────────
// Revisiones simples sobre datos que despues dan problemas: un correo mal
// escrito hace que la cotizacion no llegue, y un celular de 7 digitos hace
// que el WhatsApp del turno nunca salga. Se avisa, no se bloquea: puede
// haber casos raros legitimos.

export function avisoCorreo(valor) {
  const correo = normalizarCorreo(valor);
  if (!correo) return "";
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(correo)) return "Ese correo no parece completo. Revisa que tenga @ y el punto del dominio.";
  return "";
}

export function avisoCelular(valor) {
  const numero = normalizarTelefono(valor);
  if (!numero) return "";
  if (numero.length !== 10) return "Un celular colombiano tiene 10 dígitos. Sin eso no le llegará el WhatsApp del turno.";
  if (!numero.startsWith("3")) return "Los celulares en Colombia empiezan por 3. Revisa el número.";
  return "";
}

export function avisoNombre(valor) {
  const texto = limpiarEspacios(valor);
  if (!texto) return "";
  if (texto.length < 3) return "El nombre parece muy corto.";
  if (!texto.includes(" ")) return "Escribe el nombre completo, con apellido.";
  if (/\d/.test(texto)) return "El nombre tiene números. Revisa que no se haya colado algo.";
  return "";
}

export function avisoCedula(valor) {
  const doc = String(valor ?? "").replace(/\D/g, "");
  if (!doc) return "";
  if (doc.length < 6) return "La cédula parece muy corta.";
  return "";
}
