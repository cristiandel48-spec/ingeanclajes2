import LBL from "../ui/LBL";
import { useEffect, useMemo, useRef, useState } from "react";
import { B, SI, ST } from "../../styles/tokens";
import { loadLeafletAssets, parseLatLngValue, measurementTypeLabel } from "../../lib/maps";
import { distanciaEnMetros } from "../../lib/mapaEstatico";
import { moverVertice, tramoEntre, verticesDeTramos } from "../../lib/tramosMapa";
import {
  datosDeLaVistaGoogle,
  hayClaveGoogle,
  olvidarSesionGoogle,
  plantillaMosaicosGoogle,
  sesionSatelitalGoogle,
} from "../../lib/googleMosaicos";

// Medicion sobre foto satelital.
//
// El mapa es Leaflet. La foto satelital es la de Google cuando hay clave
// (VITE_GOOGLE_MAPS_KEY): acerca hasta el nivel 21-22, lo justo para marcar el
// borde de una cubierta. Sin clave, o si Google la rechaza, se usa la foto
// publica de Esri, que llega hasta el 19: se mide igual, con menos detalle.
// Ese respaldo existe porque una vez se cerro la facturacion de Google, la
// clave se bloqueo y la medicion dejo de funcionar del todo.
//
// La distancia se calcula aqui con la formula del semiverseno, que da lo mismo
// que daba Google: se comprobo contra las mismas referencias.

// Foto publica de Esri. Su ultimo nivel con imagen en Medellin es el 19; se
// deja acercar uno mas, ampliando ese, para poder hacer clic con precision.
const ESRI = {
  proveedor: "esri",
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  zoomFoto: 19,
  credito: "Imágenes: Esri, Maxar, Earthstar Geographics",
};
const CALLES = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  zoomFoto: 19,
  credito: "© OpenStreetMap",
};
const AVISO_SIN_GOOGLE =
  "No se pudo cargar la foto de Google (revisa la clave o la facturación en Google Cloud). Se muestra la de Esri, que acerca menos.";

const TIPOS = [
  ["LVH", "Línea horizontal"],
  ["LVV", "Línea vertical"],
  ["CON", "Conexión"],
  ["ESC", "Escalera"],
];

// El nombre del tramo lo escribe la persona y va dentro del HTML de la
// etiqueta: un «<» o un «&» lo rompian.
const escaparHtml = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const COLOR = (tipo) =>
  tipo === "CON" ? "#EAB308" : tipo === "LVV" ? "#22C55E" : tipo === "ESC" ? "#F97316" : "#3B82F6";

export default function MedidorMapa({
  queryValue, onQueryChange, measurements, onChange, mapView, onMapViewChange,
}) {
  const nodoRef = useRef(null);
  const mapaRef = useRef(null);
  const LRef = useRef(null);
  const dibujosRef = useRef([]);
  const provisionalRef = useRef([]);
  const primerPuntoRef = useRef(null);

  const [estado, setEstado] = useState("cargando");
  const [error, setError] = useState("");
  const [midiendo, setMidiendo] = useState(false);
  const [capa, setCapa] = useState("satelite");
  const [buscando, setBuscando] = useState(false);
  // De donde sale la foto satelital: null mientras se pide la sesion de Google.
  const [fuente, setFuente] = useState(() => (hayClaveGoogle() ? null : ESRI));
  const [aviso, setAviso] = useState("");
  const capaFotoRef = useRef(null);
  // Linea en curso al medir: ids de los tramos que lleva (para deshacer), y
  // lo que se muestra en los botones.
  const cadenaRef = useRef([]);
  const [enCurso, setEnCurso] = useState({ punto: false, tramos: 0 });
  // Lo que exponen las acciones de medicion a los botones y a las esquinas.
  const clicMedirRef = useRef(null);
  const accionesMedirRef = useRef(null);

  // La lista vacia se memoriza para que sea siempre la misma: si no, cuando la
  // propuesta llega sin mediciones, cada render daria un array nuevo y el
  // efecto que redibuja los tramos se creeria que cambiaron.
  const tramos = useMemo(() => (Array.isArray(measurements) ? measurements : []), [measurements]);

  // Se avisa donde quedo el mapa: si aun no hay tramos, al reabrir la
  // propuesta el mapa vuelve a ese mismo sitio.
  const guardarVista = () => {
    const mapa = mapaRef.current;
    if (!mapa || !onMapViewChange) return null;
    const c = mapa.getCenter();
    const vista = {
      center: { lat: c.lat, lng: c.lng },
      zoom: mapa.getZoom(),
      width: Math.min(640, Math.max(320, Math.round(nodoRef.current?.clientWidth || 640))),
      height: Math.min(640, Math.max(240, Math.round(nodoRef.current?.clientHeight || 420))),
    };
    onMapViewChange(vista);
    return vista;
  };

  // Credito de Google (obligatorio, cambia segun la zona) y hasta que nivel
  // hay foto donde se esta mirando, para no pedir mosaicos que no existen.
  const actualizarDatosGoogle = () => {
    const mapa = mapaRef.current;
    const capaFoto = capaFotoRef.current;
    const f = capaFoto?.options?.fuente;
    if (!mapa || !capaFoto || f?.proveedor !== "google") return;
    const b = mapa.getBounds();
    const c = mapa.getCenter();
    // Por encima del ultimo nivel con foto se amplia la del ultimo, asi que el
    // credito se pide para ese nivel: para uno mas alto Google lo devuelve vacio.
    const zoomConsulta = Math.min(mapa.getZoom(), capaFoto.options.maxNativeZoom || mapa.getZoom());
    datosDeLaVistaGoogle(f.sesion, { north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() }, zoomConsulta, { lat: c.lat, lng: c.lng })
      .then(({ credito, zoomMaximo }) => {
        if (capaFotoRef.current !== capaFoto) return;
        // Si no llega credito se deja el que habia, que es de esta misma zona.
        const texto = credito ? `Google Maps · ${credito}` : capaFoto.options.attribution;
        if (capaFoto.options.attribution !== texto) {
          mapa.attributionControl.removeAttribution(capaFoto.options.attribution);
          capaFoto.options.attribution = texto;
          mapa.attributionControl.addAttribution(texto);
        }
        if (zoomMaximo !== capaFoto.options.maxNativeZoom) {
          capaFoto.options.maxNativeZoom = zoomMaximo;
          capaFoto.options.maxZoom = zoomMaximo + 1;
          mapa.setMaxZoom(zoomMaximo + 1);
          capaFoto.redraw();
        }
      })
      // Sin credito actualizado se sigue midiendo: queda «Google Maps».
      .catch(() => {});
  };

  // Lo ultimo que llego del padre, para que los manejadores de eventos del
  // mapa lo lean al vuelo. Los eventos se enganchan una vez, al crear el mapa:
  // si llamaran a la funcion de ese momento, verian los tramos de cuando se
  // abrio la propuesta. Asi, al mover el mapa despues de medir, la imagen del
  // documento se rehacia sin los tramos nuevos o se borraba.
  // Va antes que los demas efectos: React los corre en orden, y los de abajo
  // ya la usan.
  const ultimoRef = useRef(null);
  useEffect(() => { ultimoRef.current = { tramos, onChange, guardarVista, actualizarDatosGoogle }; });

  // Foto de Google si hay clave; si no hay sesion, la de Esri.
  useEffect(() => {
    if (!hayClaveGoogle()) return undefined;
    let vivo = true;
    sesionSatelitalGoogle()
      .then((sesion) => {
        if (!vivo) return;
        setFuente({ proveedor: "google", sesion, url: plantillaMosaicosGoogle(sesion), zoomFoto: 20, credito: "Google Maps" });
      })
      .catch((e) => {
        if (!vivo) return;
        console.warn("Foto satelital de Google no disponible:", e);
        setFuente(ESRI);
        setAviso(AVISO_SIN_GOOGLE);
      });
    return () => { vivo = false; };
  }, []);

  useEffect(() => {
    let vivo = true;
    loadLeafletAssets()
      .then((L) => {
        if (!vivo || !nodoRef.current || mapaRef.current) return;
        LRef.current = L;

        const inicial = parseLatLngValue(queryValue || "");
        const centro = mapView?.center || (inicial ? { lat: inicial.lat, lng: inicial.lng } : { lat: 6.2442, lng: -75.5812 });

        // La foto la pone el efecto de las capas, cuando se sabe si es la de
        // Google o la de Esri. El techo de 22 es el de Google; cada capa lo
        // baja a lo que de verdad tiene.
        const mapa = L.map(nodoRef.current, { zoomControl: true, attributionControl: true, maxZoom: 22 })
          .setView([centro.lat, centro.lng], mapView?.zoom || (inicial ? 19 : 13));

        mapa.on("moveend", () => {
          ultimoRef.current?.guardarVista();
          ultimoRef.current?.actualizarDatosGoogle();
        });
        mapaRef.current = mapa;
        setEstado("listo");
        // El contenedor puede montarse con el alto todavia en cero.
        setTimeout(() => mapa.invalidateSize(), 120);
      })
      .catch((e) => { if (vivo) { setEstado("error"); setError(e.message); } });

    return () => {
      vivo = false;
      if (mapaRef.current) { mapaRef.current.remove(); mapaRef.current = null; }
    };
    // Se monta una sola vez: el resto se sincroniza en los efectos de abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Capa visible: satelital para medir sobre la cubierta, calles para
  // ubicarse. Se rehace al cambiar de capa, al saberse la fuente de la foto y
  // cuando el mapa termina de cargar.
  useEffect(() => {
    const mapa = mapaRef.current, L = LRef.current;
    if (!mapa || !L || (capa === "satelite" && !fuente)) return;
    mapa.eachLayer((capaActual) => { if (capaActual instanceof L.TileLayer) mapa.removeLayer(capaActual); });

    const f = capa === "calles" ? CALLES : fuente;
    const nueva = L.tileLayer(f.url, {
      maxNativeZoom: f.zoomFoto,
      maxZoom: f.zoomFoto + 1,
      attribution: f.credito,
      fuente: f,
    });

    // Si Google deja de entregar mosaicos -clave bloqueada, facturacion
    // cerrada-, el mapa no puede quedar gris: se pasa a Esri y se avisa.
    if (f.proveedor === "google") {
      let cargados = 0;
      let fallidos = 0;
      nueva.on("tileload", () => { cargados += 1; });
      nueva.on("tileerror", () => {
        fallidos += 1;
        if (cargados === 0 && fallidos >= 4) {
          olvidarSesionGoogle();
          setFuente(ESRI);
          setAviso(AVISO_SIN_GOOGLE);
        }
      });
    }

    nueva.addTo(mapa);
    mapa.setMaxZoom(f.zoomFoto + 1);
    capaFotoRef.current = nueva;
    ultimoRef.current?.actualizarDatosGoogle();
  }, [capa, fuente, estado]);

  // Redibuja los tramos cada vez que cambian, y tambien cuando el mapa termina
  // de cargar: Leaflet llega despues del primer render, y sin esperar a
  // «listo» los tramos guardados no se pintaban al reabrir la cotizacion.
  // Tambien al entrar o salir de «Medir»: las esquinas se arrastran fuera de
  // la medicion y, durante ella, un clic en una esquina une la linea a ella.
  useEffect(() => {
    const mapa = mapaRef.current, L = LRef.current;
    if (!mapa || !L) return;
    dibujosRef.current.forEach((d) => mapa.removeLayer(d));
    dibujosRef.current = [];
    // Las dos lineas (reborde y color) de cada tramo, para moverlas en vivo
    // mientras se arrastra una esquina.
    const lineasDe = new Map();

    tramos.forEach((seg, i) => {
      if (!seg?.start || !seg?.end) return;
      const puntos = [[seg.start.lat, seg.start.lng], [seg.end.lat, seg.end.lng]];
      // Reborde blanco debajo: sobre una foto aerea el color solo se pierde.
      const borde = L.polyline(puntos, { color: "#fff", weight: 8, opacity: .85, interactive: false }).addTo(mapa);
      const linea = L.polyline(puntos, { color: COLOR(seg.tipo), weight: 4, interactive: false }).addTo(mapa);
      lineasDe.set(i, [borde, linea]);
      dibujosRef.current.push(borde, linea);
      const medio = [(seg.start.lat + seg.end.lat) / 2, (seg.start.lng + seg.end.lng) / 2];
      // El icono mide 0 x 0 y la etiqueta cuelga de el: sin un ancho propio
      // (max-content) el recuadro se encogia a una letra y el texto se salia
      // sin fondo. Se centra sobre la mitad del tramo con el translate.
      dibujosRef.current.push(L.marker(medio, {
        interactive: false,
        icon: L.divIcon({
          className: "",
          html: `<div style="position:absolute;left:0;top:0;transform:translate(-50%,-50%);width:max-content;background:#fff;border:1px solid ${COLOR(seg.tipo)};border-radius:6px;padding:2px 7px;font:600 11px system-ui;color:#1a1a2e;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.3)">${escaparHtml(seg.label || `Tramo ${i + 1}`)} · ${Number(seg.ml || 0).toFixed(2)} m</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(mapa));
    });

    // Esquinas: un circulo blanco en cada una, compartido por los tramos que
    // la usan.
    verticesDeTramos(tramos).forEach((v) => {
      const esquina = L.marker([v.lat, v.lng], {
        draggable: !midiendo,
        keyboard: false,
        zIndexOffset: 500,
        title: midiendo ? "Clic para seguir la línea desde este punto" : "Arrastra para mover este punto",
        icon: L.divIcon({
          className: "",
          html: `<div style="position:absolute;left:0;top:0;transform:translate(-50%,-50%);width:13px;height:13px;border-radius:50%;background:#fff;border:2.5px solid #1d4ed8;box-shadow:0 1px 4px rgba(0,0,0,.45);cursor:${midiendo ? "crosshair" : "grab"}"></div>`,
          iconSize: [0, 0],
        }),
      });
      // Midiendo, un clic en la esquina usa sus coordenadas exactas: la linea
      // nueva queda unida a ella y no a un pixel al lado.
      esquina.on("click", () => { clicMedirRef.current?.({ lat: v.lat, lng: v.lng }); });
      esquina.on("drag", () => {
        const p = esquina.getLatLng();
        v.usos.forEach(({ i, extremo }) => {
          (lineasDe.get(i) || []).forEach((capaLinea) => {
            const [ini, fin] = capaLinea.getLatLngs();
            capaLinea.setLatLngs(extremo === "start" ? [p, fin] : [ini, p]);
          });
        });
      });
      esquina.on("dragend", () => {
        const p = esquina.getLatLng();
        const { tramos: actuales, onChange: emitir } = ultimoRef.current;
        emitir(moverVertice(actuales, v, { lat: p.lat, lng: p.lng }));
      });
      esquina.addTo(mapa);
      dibujosRef.current.push(esquina);
    });
  }, [tramos, estado, midiendo]);

  // Modo medicion, en linea continua: el primer clic pone el punto de
  // partida y cada clic siguiente cierra un tramo desde el punto anterior y
  // sigue desde ahi. Asi una linea con quiebres se mide con un clic por
  // esquina, en vez de dos clics -y el segundo encima del anterior- por tramo.
  //
  // El manejador lee al vuelo lo ultimo del padre (ultimoRef, arriba). Se
  // engancha UNA vez por sesion de medicion y no depende de
  // onChange ni de los tramos: las dos pantallas que usan el medidor escriben
  // esa funcion dentro del JSX, o sea que llega distinta en cada render. Si el
  // efecto se rehiciera por eso, su limpieza borraria el punto de partida
  // entre clic y clic y el tramo no se cerraria nunca.
  useEffect(() => {
    const mapa = mapaRef.current, L = LRef.current;
    if (!mapa || !L || !midiendo) return undefined;

    // Linea punteada del ultimo punto al cursor, con los metros que llevaria.
    let guia = null;
    let etiquetaGuia = null;
    const quitarGuia = () => {
      if (guia) { mapa.removeLayer(guia); guia = null; }
      if (etiquetaGuia) { mapa.removeLayer(etiquetaGuia); etiquetaGuia = null; }
    };

    const ponerPunto = (punto) => {
      provisionalRef.current.forEach((d) => mapa.removeLayer(d));
      provisionalRef.current = [];
      primerPuntoRef.current = punto;
      if (punto) {
        provisionalRef.current.push(
          L.circleMarker([punto.lat, punto.lng], { radius: 7, color: "#3B82F6", fillColor: "#fff", fillOpacity: 1, weight: 3, interactive: false }).addTo(mapa)
        );
      } else {
        quitarGuia();
      }
      setEnCurso({ punto: Boolean(punto), tramos: cadenaRef.current.length });
    };

    // Corta la linea: el siguiente clic empieza una nueva.
    const cortar = () => {
      cadenaRef.current = [];
      ponerPunto(null);
    };

    const agregarPunto = (punto) => {
      const a = primerPuntoRef.current;
      if (!a) { ponerPunto(punto); return; }
      // Un doble clic, o un clic encima del punto anterior, no es un tramo.
      if (distanciaEnMetros(a, punto) < 0.05) return;
      const { tramos: actuales, onChange: emitir, guardarVista: guardarEncuadre } = ultimoRef.current;
      const nuevo = tramoEntre(a, punto, actuales.length + 1);
      emitir([...actuales, nuevo]);
      cadenaRef.current = [...cadenaRef.current, nuevo.id];
      ponerPunto(punto);
      guardarEncuadre();
    };

    // Deshace el ultimo punto: quita el ultimo tramo de esta linea y vuelve
    // al punto anterior para seguir desde ahi.
    const deshacer = () => {
      const ultimoId = cadenaRef.current[cadenaRef.current.length - 1];
      if (ultimoId) {
        const { tramos: actuales, onChange: emitir } = ultimoRef.current;
        const quitado = actuales.find((t) => t.id === ultimoId);
        cadenaRef.current = cadenaRef.current.slice(0, -1);
        emitir(actuales.filter((t) => t.id !== ultimoId));
        ponerPunto(quitado?.start || null);
        return;
      }
      if (primerPuntoRef.current) ponerPunto(null);
    };

    const alHacerClic = (e) => agregarPunto({ lat: e.latlng.lat, lng: e.latlng.lng });

    const alMover = (e) => {
      const a = primerPuntoRef.current;
      if (!a) { quitarGuia(); return; }
      const pts = [[a.lat, a.lng], [e.latlng.lat, e.latlng.lng]];
      const texto = `${distanciaEnMetros(a, e.latlng).toFixed(2)} m`;
      if (!guia) {
        guia = L.polyline(pts, { color: "#3B82F6", weight: 3, dashArray: "6 6", interactive: false }).addTo(mapa);
        etiquetaGuia = L.marker(e.latlng, {
          interactive: false,
          icon: L.divIcon({
            className: "",
            html: `<div style="position:absolute;left:14px;top:-26px;width:max-content;background:#1d4ed8;color:#fff;border-radius:6px;padding:2px 7px;font:600 11px system-ui;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.3)">${texto}</div>`,
            iconSize: [0, 0],
          }),
        }).addTo(mapa);
      } else {
        guia.setLatLngs(pts);
        etiquetaGuia.setLatLng(e.latlng);
        const caja = etiquetaGuia.getElement()?.firstElementChild;
        if (caja) caja.textContent = texto;
      }
    };

    // Esc corta la linea; Ctrl+Z deshace el ultimo punto. No se toman si se
    // esta escribiendo en un campo (el nombre o los metros de un tramo).
    const alTeclear = (e) => {
      const enCampo = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "") || e.target?.isContentEditable;
      if (enCampo) return;
      if (e.key === "Escape" && primerPuntoRef.current) {
        e.preventDefault();
        e.stopPropagation();
        cortar();
      } else if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === "z") {
        e.preventDefault();
        deshacer();
      }
    };

    clicMedirRef.current = agregarPunto;
    accionesMedirRef.current = { deshacer, cortar };
    mapa.on("click", alHacerClic);
    mapa.on("mousemove", alMover);
    // El doble clic acercaba el mapa y ademas ponia dos puntos encima.
    mapa.doubleClickZoom.disable();
    window.addEventListener("keydown", alTeclear, true);
    if (mapa.getContainer()) mapa.getContainer().style.cursor = "crosshair";

    return () => {
      mapa.off("click", alHacerClic);
      mapa.off("mousemove", alMover);
      mapa.doubleClickZoom.enable();
      window.removeEventListener("keydown", alTeclear, true);
      if (mapa.getContainer()) mapa.getContainer().style.cursor = "";
      clicMedirRef.current = null;
      accionesMedirRef.current = null;
      cadenaRef.current = [];
      provisionalRef.current.forEach((d) => mapa.removeLayer(d));
      provisionalRef.current = [];
      primerPuntoRef.current = null;
      quitarGuia();
    };
  }, [midiendo]);

  // Busca una direccion con el buscador libre de OpenStreetMap.
  const buscar = async () => {
    const texto = String(queryValue || "").trim();
    if (!texto || !mapaRef.current) return;

    const directo = parseLatLngValue(texto);
    if (directo) {
      mapaRef.current.setView([directo.lat, directo.lng], 19);
      guardarVista();
      return;
    }

    setBuscando(true);
    setError("");
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=co&q=${encodeURIComponent(texto)}`,
        { headers: { Accept: "application/json" } }
      );
      const datos = await r.json();
      if (!datos?.length) {
        setError("No se encontró esa dirección. Prueba con el barrio y la ciudad, o pega las coordenadas.");
        return;
      }
      mapaRef.current.setView([Number(datos[0].lat), Number(datos[0].lon)], 18);
      guardarVista();
    } catch {
      setError("No se pudo buscar la dirección. Pega las coordenadas y sigue.");
    } finally {
      setBuscando(false);
    }
  };

  const actualizarTramo = (i, campo, valor) =>
    onChange(tramos.map((t, j) => (j === i ? { ...t, [campo]: valor } : t)));

  // Metros escritos a mano. Desde arriba una linea vertical mide casi cero, y
  // a veces lo medido en la foto hay que corregirlo con lo medido en obra.
  // Mientras se escribe se deja el texto tal cual («12.», vacio) para no
  // pelear con el cursor; en el resto del sistema se lee con Number(ml || 0).
  const escribirMetros = (i, texto) => {
    const limpio = String(texto).replace(",", ".");
    actualizarTramo(i, "ml", limpio === "" ? "" : Math.max(0, Number(limpio) || 0));
  };

  // Tramo sin puntos en el mapa: para lo que no se ve desde arriba (una
  // vertical, una escalera) o lo que se midio en obra. Sale como linea
  // vertical, que es el caso mas comun, con los metros por escribir.
  const agregarTramoAMano = () => {
    onChange([...tramos, {
      id: `m${Date.now()}`,
      tipo: "LVV",
      label: `LÍNEA ${tramos.length + 1}`,
      ml: "",
    }]);
  };

  // Lo que mide en el mapa un tramo con puntos, para ofrecer volver a ese
  // valor si se escribio otro a mano.
  const medidoEnMapa = (t) =>
    t?.start && t?.end ? Number(distanciaEnMetros(t.start, t.end).toFixed(2)) : null;

  const totalMetros = tramos.reduce((s, t) => s + Number(t.ml || 0), 0);

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <LBL>Dirección o coordenadas</LBL>
          <input
            value={queryValue || ""}
            onChange={(e) => onQueryChange && onQueryChange(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && buscar()}
            placeholder="Calle 30 # 45-12, Medellín — o 6.2442, -75.5812"
            style={SI}
          />
        </div>
        <button onClick={buscar} disabled={buscando} style={{ ...B("#f47c20"), alignSelf: "flex-end" }}>
          {buscando ? "Buscando…" : "Ubicar"}
        </button>
        <button
          onClick={() => { setMidiendo((v) => !v); setEnCurso({ punto: false, tramos: 0 }); }}
          style={{ ...B(midiendo ? "#cc0000" : "#142840"), alignSelf: "flex-end" }}
        >
          {midiendo ? "Terminar medición" : "Medir"}
        </button>
        <button
          onClick={() => setCapa((c) => (c === "satelite" ? "calles" : "satelite"))}
          style={{ ...B("#f1f5f9", "#475569"), alignSelf: "flex-end" }}
        >
          {capa === "satelite" ? "Ver calles" : "Ver satélite"}
        </button>
      </div>

      {midiendo && (
        <div style={{ background: "#fff7ed", border: "1px solid #fde3c4", color: "#b54708", borderRadius: 8, padding: "8px 12px", fontSize: 12, marginBottom: 8, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ flex: "1 1 320px" }}>
            {enCurso.punto
              ? <>Haz clic en la <strong>siguiente esquina</strong>: cada clic sigue la línea desde el punto anterior. <strong>Esc</strong> corta la línea y <strong>Ctrl+Z</strong> deshace el último punto.</>
              : <>Haz clic donde <strong>empieza</strong> la línea. Para seguir desde un punto que ya existe, haz clic sobre él.</>}
          </span>
          <button
            type="button"
            onClick={() => accionesMedirRef.current?.deshacer()}
            disabled={!enCurso.punto && !enCurso.tramos}
            style={{ ...B("#ffffff", "#b54708"), padding: "5px 12px", fontSize: 12, opacity: !enCurso.punto && !enCurso.tramos ? 0.5 : 1 }}
          >
            Deshacer punto
          </button>
          <button
            type="button"
            onClick={() => accionesMedirRef.current?.cortar()}
            disabled={!enCurso.punto}
            style={{ ...B("#ffffff", "#b54708"), padding: "5px 12px", fontSize: 12, opacity: enCurso.punto ? 1 : 0.5 }}
          >
            Cortar línea
          </button>
        </div>
      )}
      {!midiendo && tramos.some((t) => t?.start && t?.end) && (
        <div style={{ fontSize: 11.5, color: "#64748b", marginBottom: 6 }}>
          Para corregir un punto, arrástralo en el mapa: los metros se vuelven a medir solos.
        </div>
      )}
      {error && (
        <div style={{ background: "#fef2f2", border: "1px solid #fecdca", color: "#b42318", borderRadius: 8, padding: "8px 12px", fontSize: 12, marginBottom: 8 }}>
          {error}
        </div>
      )}
      {aviso && (
        <div style={{ background: "#fffaeb", border: "1px solid #fedf89", color: "#b54708", borderRadius: 8, padding: "8px 12px", fontSize: 12, marginBottom: 8 }}>
          {aviso}
        </div>
      )}

      <div
        ref={nodoRef}
        style={{ width: "100%", height: 420, borderRadius: 10, overflow: "hidden", border: "1px solid #e2e8f0", background: "#eef0f3" }}
      />
      {estado === "cargando" && <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 6 }}>Cargando el mapa…</div>}

      <div style={{ marginTop: 12 }}>
        {tramos.length > 0 && (
          <>
            <div style={{ ...ST, marginBottom: 8 }}>
              Tramos medidos · {tramos.length} · {totalMetros.toFixed(2)} m en total
            </div>
            {tramos.map((t, i) => {
              const enMapa = medidoEnMapa(t);
              const corregido = enMapa !== null && t.ml !== "" && Math.abs(Number(t.ml || 0) - enMapa) >= 0.01;
              return (
                <div key={t.id || i} style={{ marginBottom: 6 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 112px 28px", gap: 8, alignItems: "center" }}>
                    <input value={t.label || ""} onChange={(e) => actualizarTramo(i, "label", e.target.value)} placeholder="Nombre del tramo" style={{ ...SI, fontSize: 12 }} />
                    <select value={t.tipo || "LVH"} onChange={(e) => actualizarTramo(i, "tipo", e.target.value)} style={{ ...SI, fontSize: 12 }}>
                      {TIPOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                    <div style={{ position: "relative" }}>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        value={t.ml ?? ""}
                        onChange={(e) => escribirMetros(i, e.target.value)}
                        placeholder="0.00"
                        aria-label={`Metros de ${t.label || `tramo ${i + 1}`}`}
                        title="Metros del tramo. Se pueden escribir a mano"
                        style={{ ...SI, fontSize: 12.5, fontWeight: 600, textAlign: "right", paddingRight: 24 }}
                      />
                      <span style={{ position: "absolute", right: 9, top: "50%", transform: "translateY(-50%)", fontSize: 12, color: "#64748b", pointerEvents: "none" }}>m</span>
                    </div>
                    <button
                      onClick={() => onChange(tramos.filter((_, j) => j !== i))}
                      title={`Quitar ${t.label || measurementTypeLabel(t.tipo)}`}
                      style={{ background: "#fee2e2", border: "none", color: "#ef4444", borderRadius: 6, cursor: "pointer", fontSize: 14, height: 30 }}
                    >×</button>
                  </div>
                  {enMapa === null && (
                    <div style={{ fontSize: 11, color: "#64748b", marginTop: 3 }}>
                      Sin mapa: metros escritos a mano.
                    </div>
                  )}
                  {corregido && (
                    <div style={{ fontSize: 11, color: "#b54708", marginTop: 3 }}>
                      Corregido a mano · en el mapa mide {enMapa.toFixed(2)} m.{" "}
                      <button
                        type="button"
                        onClick={() => actualizarTramo(i, "ml", enMapa)}
                        style={{ background: "none", border: "none", padding: 0, color: "#b54708", textDecoration: "underline", cursor: "pointer", fontSize: 11, fontFamily: "inherit" }}
                      >
                        Usar lo del mapa
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
        <button
          type="button"
          onClick={agregarTramoAMano}
          title="Para lo que no se ve desde arriba, como una línea vertical o una escalera, o lo medido en obra"
          style={{ ...B("#f1f5f9", "#475569"), marginTop: 4 }}
        >
          + Agregar tramo a mano
        </button>
      </div>
    </div>
  );
}
