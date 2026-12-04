import { normalizarTextoCertificacion } from "../../lib/normalizarEntrada";

const STRONG_STYLE = { fontWeight: 700, color: "#0f172a" };

function partesConNegritasFallback(texto, datos) {
  const trozos = [...new Set((datos || []).map((d) => String(d || "").trim()).filter((d) => d.length > 2))]
    .sort((a, b) => b.length - a.length);
  if (!trozos.length) return null;

  const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patron = new RegExp(`(${trozos.map(escapar).join("|")})`, "gi");

  return String(texto || "")
    .split(patron)
    .map((parte) => [parte, trozos.some((t) => t.toLowerCase() === parte.toLowerCase())]);
}

/**
 * El párrafo de certificación partido en trozos [texto, negrita]: en negrita
 * van exactamente el verbo oficial y los 4 datos variables de la certificación:
 * 1. Sistema / actividad certificada
 * 2. Obra / lugar de instalación
 * 3. Cliente y NIT
 * 4. Dirección del cliente
 *
 * Lo usan el documento en pantalla (renderTextoSistema) y el Word, para que
 * los dos resalten lo mismo. Devuelve [] si no hay texto y `{ texto }` cuando
 * no hay nada que resaltar.
 */
export function partesTextoSistema(cert) {
  const raw = String(cert?.sistema || "").trim();
  if (!raw) return [];

  // Normalizar variantes como "INGEANCLAJES S.A.S CERTIFICA: los sistemas..." -> "CERTIFICA que los sistemas..."
  const preNormalizado = raw
    .replace(/^INGEANCLAJES\s+S\.?A\.?S\.?\s+/i, "")
    .replace(/^(CERTIFICA|RECERTIFICA)\s*:\s*(?=los\s+sistemas\b)/i, "$1 que ");

  const textoLimpio = normalizarTextoCertificacion(preNormalizado);

  const mVerbo = textoLimpio.match(/^(CERTIFICA|RECERTIFICA)(\s+que\s+)([\s\S]*)$/i);
  if (!mVerbo) {
    return partesConNegritasFallback(textoLimpio, [
      "CERTIFICA",
      "RECERTIFICA",
      cert?.detalle,
      cert?.lugar,
      cert?.cliente,
      cert?.nit,
      cert?.direccion,
      ...(textoLimpio.match(/\(NIT:\s*[^)]+\)/gi) || []),
    ]) || { texto: textoLimpio };
  }

  const verbo = mVerbo[1].toUpperCase();
  const conectorQue = mVerbo[2];
  const cuerpo = mVerbo[3];

  // Rango exacto de cada cláusula variable dentro del párrafo estándar
  const CLAUSULA_RE =
    /(los\s+sistemas\s+de\s+protecci[oó]n\s+contra\s+ca[ií]das\s+consistentes\s+en:\s*)([\s\S]+?)(?=,\s*(?:instalad[ao]s?\s+en|a\s+solicitud\s+de|con\s+NIT|con\s+direcci[oó]n|ubicad[ao]\s+en|fueron\s+inspeccionados)\b|$)|(,\s*instalad[ao]s?\s+en\s+(?:la\s+obra\s+|la\s+sede\s+|el\s+proyecto\s+|las\s+instalaciones\s+de\s+)?)([\s\S]+?)(?=,\s*(?:a\s+solicitud\s+de|con\s+NIT|con\s+direcci[oó]n|ubicad[ao]\s+en|fueron\s+inspeccionados)\b|$)|(,\s*a\s+solicitud\s+de\s+)([\s\S]+?)(?=,\s*(?:con\s+direcci[oó]n|ubicad[ao]\s+en|fueron\s+inspeccionados|cumplen\s+a\s+cabalidad)\b|$)|(,\s*con\s+NIT:\s*)([\s\S]+?)(?=,\s*(?:con\s+direcci[oó]n|ubicad[ao]\s+en|fueron\s+inspeccionados|cumplen\s+a\s+cabalidad)\b|$)|(,\s*(?:con\s+direcci[oó]n(?:\s+en)?|ubicad[ao]\s+en)\s*(?:la\s+|el\s+)?)([\s\S]+?)(?=,\s*(?:fueron\s+inspeccionados|cumplen\s+a\s+cabalidad)\b|$)/gi;

  const partes = [[verbo, true], [conectorQue, false]];

  let cursor = 0;
  let match;
  let clausulas = 0;

  while ((match = CLAUSULA_RE.exec(cuerpo)) !== null) {
    if (match.index > cursor) {
      partes.push([cuerpo.slice(cursor, match.index), false]);
    }

    // Pares (prefijo normal, valor en negrita): [1,2], [3,4], [5,6], [7,8], [9,10]
    for (let g = 1; g <= 9; g += 2) {
      if (match[g] !== undefined) {
        partes.push([match[g], false]);
        partes.push([match[g + 1], true]);
        clausulas++;
        break;
      }
    }

    cursor = match.index + match[0].length;
  }

  if (cursor < cuerpo.length) {
    partes.push([cuerpo.slice(cursor), false]);
  }

  // Si el cuerpo no coincidió con ninguna cláusula estándar (redacción libre tras "CERTIFICA que"), usar fallback
  if (clausulas === 0) {
    return partesConNegritasFallback(textoLimpio, [
      verbo,
      cert?.detalle,
      cert?.lugar,
      cert?.cliente,
      cert?.nit,
      cert?.direccion,
      ...(textoLimpio.match(/\(NIT:\s*[^)]+\)/gi) || []),
    ]) || { texto: textoLimpio };
  }

  return partes;
}

/**
 * Formatea de manera unificada el párrafo de certificación resaltando en negrita
 * exactamente el verbo oficial y los 4 datos variables de la certificación.
 */
export function renderTextoSistema(cert) {
  const partes = partesTextoSistema(cert);
  if (!Array.isArray(partes)) return partes.texto;
  if (!partes.length) return null;
  return partes.map(([texto, negrita], i) =>
    negrita ? (
      <strong key={i} style={STRONG_STYLE}>
        {texto}
      </strong>
    ) : (
      <span key={i}>{texto}</span>
    )
  );
}
