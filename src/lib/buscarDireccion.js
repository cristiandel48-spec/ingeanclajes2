// Buscador de direcciones del medidor de la cotizacion.
//
// POR QUE: el buscador libre de OpenStreetMap (Nominatim) entiende mal las
// direcciones colombianas -«Calle 30 # 45-12» casi nunca la encontraba- y
// tocaba pegar coordenadas. Google (Places API, la nueva) sugiere direcciones
// mientras se escribe, como en Google Maps.
//
// Si no hay clave o Google falla, se sigue buscando con Nominatim: buscar una
// direccion nunca puede dejar de funcionar del todo.
//
// Cobro: Google agrupa en una «sesion» las sugerencias que se piden mientras
// se escribe y el detalle del lugar elegido, y cobra el grupo como una sola
// busqueda. Por eso cada busqueda lleva su codigo de sesion, y se pide poco:
// desde 4 letras y despues de una pausa al escribir.

const CLAVE = import.meta.env.VITE_GOOGLE_MAPS_KEY || "";
const BASE = "https://places.googleapis.com/v1";

export const LETRAS_MINIMAS = 4;

/** Codigo de sesion de Google: uno por busqueda, se cambia al elegir un lugar. */
export function nuevaSesionBusqueda() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `s${Date.now()}${Math.random().toString(16).slice(2)}`;
}

/** Lo que devuelve Google, en la forma que usa la lista de sugerencias. */
export function opcionesDeAutocompletar(respuesta) {
  return (respuesta?.suggestions || [])
    .map((s) => s?.placePrediction)
    .filter((p) => p?.placeId)
    .map((p) => ({
      id: p.placeId,
      principal: p.structuredFormat?.mainText?.text || p.text?.text || "",
      secundario: p.structuredFormat?.secondaryText?.text || "",
      texto: p.text?.text || p.structuredFormat?.mainText?.text || "",
    }));
}

/**
 * Sugerencias de Google para lo que se lleva escrito, solo en Colombia y
 * cerca de donde esta el mapa (las obras casi siempre son en la misma zona).
 */
export async function sugerirDirecciones(texto, { sesion, centro, senal } = {}) {
  if (!CLAVE) throw new Error("No hay clave de Google configurada");
  const cuerpo = {
    input: texto,
    includedRegionCodes: ["co"],
    languageCode: "es",
    sessionToken: sesion,
  };
  if (centro) {
    cuerpo.locationBias = { circle: { center: { latitude: centro.lat, longitude: centro.lng }, radius: 50000 } };
  }
  const respuesta = await fetch(`${BASE}/places:autocomplete`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": CLAVE },
    body: JSON.stringify(cuerpo),
    signal: senal,
  });
  if (!respuesta.ok) throw new Error(`Google no devolvió sugerencias (${respuesta.status})`);
  return opcionesDeAutocompletar(await respuesta.json());
}

/** Coordenadas del lugar elegido en la lista. Cierra la sesion de busqueda. */
export async function ubicarLugar(id, { sesion } = {}) {
  if (!CLAVE) throw new Error("No hay clave de Google configurada");
  const params = sesion ? `?sessionToken=${encodeURIComponent(sesion)}` : "";
  const respuesta = await fetch(`${BASE}/places/${encodeURIComponent(id)}${params}`, {
    headers: { "X-Goog-Api-Key": CLAVE, "X-Goog-FieldMask": "location,formattedAddress" },
  });
  if (!respuesta.ok) throw new Error(`Google no devolvió el lugar (${respuesta.status})`);
  const datos = await respuesta.json();
  const lat = Number(datos?.location?.latitude);
  const lng = Number(datos?.location?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error("Google no devolvió la ubicación");
  return { lat, lng, direccion: String(datos?.formattedAddress || "") };
}

/** Respaldo sin Google: el buscador libre de OpenStreetMap. */
export async function ubicarConOpenStreetMap(texto) {
  const r = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=co&q=${encodeURIComponent(texto)}`,
    { headers: { Accept: "application/json" } }
  );
  const datos = await r.json();
  if (!datos?.length) return null;
  return { lat: Number(datos[0].lat), lng: Number(datos[0].lon) };
}

export const hayBuscadorGoogle = () => Boolean(CLAVE);
