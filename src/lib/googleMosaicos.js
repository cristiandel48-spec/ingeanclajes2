// Foto satelital de Google para el medidor de la cotizacion (Map Tiles API).
//
// POR QUE: la foto de Esri, la que se usa sin clave, llega solo hasta el
// nivel 19 en Medellin: desde el 20 devuelve un recuadro de «sin imagen». No
// alcanza para marcar con precision el borde de una cubierta. Google tiene
// foto mas cercana (hasta el nivel 21 o 22, segun la zona).
//
// QUE NO HACE: no reemplaza a Esri. Si no hay clave, o Google la rechaza -ya
// paso una vez, cuando se cerro la facturacion del proyecto-, el medidor
// vuelve solo a Esri y se sigue midiendo. Y la imagen que se guarda con la
// cotizacion se sigue armando con Esri: las reglas de Google no permiten
// guardar imagenes hechas con su foto.
//
// Funciona asi: se pide una «sesion» (vale dos semanas, se guarda en el
// navegador) y con ella se piden los mosaicos de 256 px, igual que los de
// Esri. Ver https://developers.google.com/maps/documentation/tile

const CLAVE = import.meta.env.VITE_GOOGLE_MAPS_KEY || "";
const ALMACEN_SESION = "ingeanclajes_google_mosaicos_sesion";
// Una sesion que vence en menos de un dia se renueva antes de usarla: si
// vence a mitad de la medicion, los mosaicos dejan de llegar.
const MARGEN_VENCIMIENTO_SEG = 24 * 60 * 60;
const BASE = "https://tile.googleapis.com";

export const hayClaveGoogle = () => Boolean(CLAVE);

/** La sesion guardada sirve si existe y le queda mas de un dia. */
export function sesionVigente(guardada, ahoraSeg) {
  return Boolean(guardada?.session) && Number(guardada.expiry) - ahoraSeg > MARGEN_VENCIMIENTO_SEG;
}

function leerSesionGuardada() {
  try {
    return JSON.parse(localStorage.getItem(ALMACEN_SESION) || "null");
  } catch {
    return null;
  }
}

/** Se olvida la sesion: cuando Google deja de entregar mosaicos con ella. */
export function olvidarSesionGoogle() {
  try {
    localStorage.removeItem(ALMACEN_SESION);
  } catch {
    // Sin almacenamiento del navegador: no hay nada que olvidar.
  }
}

// Si dos mapas piden sesion a la vez, se hace una sola solicitud.
let solicitudEnCurso = null;

/** Devuelve el codigo de sesion para pedir mosaicos satelitales. */
export function sesionSatelitalGoogle() {
  if (!CLAVE) return Promise.reject(new Error("No hay clave de Google configurada"));
  const guardada = leerSesionGuardada();
  if (sesionVigente(guardada, Math.floor(Date.now() / 1000))) return Promise.resolve(guardada.session);
  if (solicitudEnCurso) return solicitudEnCurso;

  solicitudEnCurso = fetch(`${BASE}/v1/createSession?key=${encodeURIComponent(CLAVE)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mapType: "satellite", language: "es-419", region: "CO" }),
  })
    .then(async (respuesta) => {
      if (!respuesta.ok) throw new Error(`Google rechazó la sesión (${respuesta.status})`);
      const datos = await respuesta.json();
      if (!datos?.session) throw new Error("Google no devolvió la sesión");
      try {
        localStorage.setItem(ALMACEN_SESION, JSON.stringify({ session: datos.session, expiry: Number(datos.expiry) }));
      } catch {
        // Sin almacenamiento: se pedira otra sesion la proxima vez.
      }
      return datos.session;
    })
    .finally(() => {
      solicitudEnCurso = null;
    });
  return solicitudEnCurso;
}

/** Plantilla de mosaicos para Leaflet. Google usa el orden z/x/y. */
export const plantillaMosaicosGoogle = (sesion) =>
  `${BASE}/v1/2dtiles/{z}/{x}/{y}?session=${encodeURIComponent(sesion)}&key=${encodeURIComponent(CLAVE)}`;

/**
 * Hasta que nivel hay foto en un punto. Google devuelve rectangulos con su
 * nivel maximo; vale el mayor de los que contienen el punto.
 */
export function zoomMaximoEn(rectangulos, punto, porDefecto = 20) {
  const contienen = (rectangulos || []).filter((r) =>
    Number.isFinite(Number(r?.maxZoom)) &&
    punto.lat <= Number(r.north) && punto.lat >= Number(r.south) &&
    punto.lng <= Number(r.east) && punto.lng >= Number(r.west));
  if (!contienen.length) return porDefecto;
  return Math.max(...contienen.map((r) => Number(r.maxZoom)));
}

/**
 * Credito y nivel maximo de foto para lo que se ve en pantalla. Google exige
 * mostrar ese credito, y cambia segun la zona. Esta consulta no se cobra.
 */
export async function datosDeLaVistaGoogle(sesion, limites, zoom, centro) {
  const params = new URLSearchParams({
    session: sesion,
    key: CLAVE,
    zoom: String(Math.round(zoom)),
    north: String(limites.north),
    south: String(limites.south),
    east: String(limites.east),
    west: String(limites.west),
  });
  const respuesta = await fetch(`${BASE}/tile/v1/viewport?${params}`);
  if (!respuesta.ok) throw new Error(`Google no devolvió el crédito (${respuesta.status})`);
  const datos = await respuesta.json();
  return {
    credito: String(datos?.copyright || "").trim(),
    zoomMaximo: zoomMaximoEn(datos?.maxZoomRects, centro),
  };
}
