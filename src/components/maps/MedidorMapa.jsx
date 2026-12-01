import LBL from "../ui/LBL";
import { useEffect, useMemo, useRef, useState } from "react";
import { B, SI, ST } from "../../styles/tokens";
import { loadLeafletAssets, parseLatLngValue, measurementTypeLabel } from "../../lib/maps";
import { distanciaEnMetros } from "../../lib/mapaEstatico";
import {
  ajustarAngulo,
  limitesDeTramos,
  metrosPorTipo,
  moverVertice,
  tramoEntre,
  tramoQueLlegaA,
  verticesDeTramos,
} from "../../lib/tramosMapa";
import {
  LETRAS_MINIMAS,
  hayBuscadorGoogle,
  nuevaSesionBusqueda,
  sugerirDirecciones,
  ubicarConOpenStreetMap,
  ubicarLugar,
} from "../../lib/buscarDireccion";
import { TIPOS_ESCALERA } from "../../lib/medicionesAItems";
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
  const [pistaRueda, setPistaRueda] = useState(false);
  const pistaRuedaRef = useRef(null);
  const quitarRuedaRef = useRef(null);
  // Mapa en pantalla completa, para cubiertas grandes.
  const [ampliado, setAmpliado] = useState(false);
  // Tramo resaltado: el de la fila bajo el mouse o la linea tocada en el mapa.
  const [resaltado, setResaltado] = useState(null);
  const lineasRef = useRef(new Map());
  const filasRef = useRef(new Map());
  // Sugerencias de direcciones mientras se escribe. `para` es el texto al
  // que responden: con Enter no se elige una de un texto anterior.
  const [sugerencias, setSugerencias] = useState({ para: "", lista: [] });
  const [listaAbierta, setListaAbierta] = useState(false);
  const [activa, setActiva] = useState(-1);
  const sesionBusquedaRef = useRef(null);
  const pedidoRef = useRef(null);
  const esperaBusquedaRef = useRef(null);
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
        // La rueda sola no acerca ni aleja: al bajar por la pagina con el
        // puntero encima del mapa, la foto se alejaba y habia que volver a
        // ubicar la cubierta. Se acerca con Ctrl + rueda (o pellizcando en el
        // touchpad, que llega igual) y con los botones + y −, como en Google
        // Maps.
        const mapa = L.map(nodoRef.current, { zoomControl: true, attributionControl: true, maxZoom: 22, scrollWheelZoom: false })
          .setView([centro.lat, centro.lng], mapView?.zoom || (inicial ? 19 : 13));

        const nodo = nodoRef.current;
        let acumulado = 0;
        let reinicio = null;
        const alGirarRueda = (e) => {
          if (!e.ctrlKey && !e.metaKey) {
            // Sigue bajando la pagina; solo se recuerda como acercar.
            setPistaRueda(true);
            clearTimeout(pistaRuedaRef.current);
            pistaRuedaRef.current = setTimeout(() => setPistaRueda(false), 1600);
            return;
          }
          // Sin esto el navegador agranda toda la pagina.
          e.preventDefault();
          setPistaRueda(false);
          // Un clic de rueda trae ~100 px; el touchpad, muchos pasos pequeños:
          // se suman y cada 50 px se sube o baja un nivel.
          acumulado += e.deltaY;
          clearTimeout(reinicio);
          reinicio = setTimeout(() => { acumulado = 0; }, 220);
          if (Math.abs(acumulado) < 50) return;
          const paso = acumulado > 0 ? -1 : 1;
          acumulado = 0;
          mapa.setZoomAround(mapa.mouseEventToContainerPoint(e), mapa.getZoom() + paso);
        };
        nodo.addEventListener("wheel", alGirarRueda, { passive: false });
        quitarRuedaRef.current = () => {
          nodo.removeEventListener("wheel", alGirarRueda);
          clearTimeout(reinicio);
          clearTimeout(pistaRuedaRef.current);
        };

        mapa.on("moveend", () => {
          ultimoRef.current?.guardarVista();
          ultimoRef.current?.actualizarDatosGoogle();
        });
        // Un clic fuera de las lineas quita el resaltado.
        mapa.on("click", () => setResaltado(null));
        mapaRef.current = mapa;
        setEstado("listo");
        // El contenedor puede montarse con el alto todavia en cero.
        setTimeout(() => mapa.invalidateSize(), 120);
      })
      .catch((e) => { if (vivo) { setEstado("error"); setError(e.message); } });

    return () => {
      vivo = false;
      quitarRuedaRef.current?.();
      clearTimeout(esperaBusquedaRef.current);
      pedidoRef.current?.abort();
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
      // Fuera de «Medir» el reborde se puede tocar: marca el tramo en la
      // lista. Midiendo no, para que el clic ponga el punto.
      const borde = L.polyline(puntos, { color: "#fff", weight: 8, opacity: .85, interactive: !midiendo, bubblingMouseEvents: false }).addTo(mapa);
      const linea = L.polyline(puntos, { color: COLOR(seg.tipo), weight: 4, interactive: false }).addTo(mapa);
      if (!midiendo) {
        borde.on("click", () => {
          setResaltado(i);
          filasRef.current.get(i)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        });
      }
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
    lineasRef.current = lineasDe;
  }, [tramos, estado, midiendo]);

  // El tramo resaltado se engruesa y los demas se aclaran. Va despues del
  // efecto que dibuja: cuando cambian los tramos, se aplica a las lineas nuevas.
  useEffect(() => {
    lineasRef.current.forEach(([borde, linea], i) => {
      const activo = resaltado === i;
      const atenuado = resaltado !== null && !activo;
      borde.setStyle({ weight: activo ? 13 : 8, opacity: atenuado ? 0.35 : 0.85 });
      linea.setStyle({ weight: activo ? 7 : 4, opacity: atenuado ? 0.45 : 1 });
      if (activo) { borde.bringToFront(); linea.bringToFront(); }
    });
  }, [resaltado, tramos, estado, midiendo]);

  // Pantalla completa: el medidor cubre la ventana. Esc la cierra, salvo
  // que ese Esc ya haya cortado una linea o cerrado la lista de direcciones.
  useEffect(() => {
    const mapa = mapaRef.current;
    setTimeout(() => mapa?.invalidateSize(), 60);
    if (!ampliado) return undefined;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const alTeclear = (e) => {
      if (e.key === "Escape" && !e.defaultPrevented) setAmpliado(false);
    };
    window.addEventListener("keydown", alTeclear);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener("keydown", alTeclear);
    };
  }, [ampliado]);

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

    // Con Shift la linea queda recta: a 90° o 45° del tramo anterior (o
    // horizontal / vertical si es el primero). La guia y el clic usan el mismo
    // punto ajustado, asi que se pone donde se ve.
    const puntoDelCursor = (e) => {
      const a = primerPuntoRef.current;
      const cursor = { lat: e.latlng.lat, lng: e.latlng.lng };
      if (!a || !e.originalEvent?.shiftKey) return { punto: cursor, recto: false, angulo: null };
      const anterior = tramoQueLlegaA(ultimoRef.current.tramos, a);
      return { ...ajustarAngulo(a, cursor, anterior), recto: true };
    };

    const alHacerClic = (e) => agregarPunto(puntoDelCursor(e).punto);

    const alMover = (e) => {
      const a = primerPuntoRef.current;
      if (!a) { quitarGuia(); return; }
      const { punto, recto, angulo } = puntoDelCursor(e);
      const pts = [[a.lat, a.lng], [punto.lat, punto.lng]];
      const extra = !recto ? "" : angulo === null || angulo === 180 ? " · recta" : ` · ${angulo}°`;
      const texto = `${distanciaEnMetros(a, punto).toFixed(2)} m${extra}`;
      if (!guia) {
        guia = L.polyline(pts, { color: "#3B82F6", weight: 3, dashArray: "6 6", interactive: false }).addTo(mapa);
        etiquetaGuia = L.marker(punto, {
          interactive: false,
          icon: L.divIcon({
            className: "",
            html: `<div style="position:absolute;left:14px;top:-26px;width:max-content;background:#1d4ed8;color:#fff;border-radius:6px;padding:2px 7px;font:600 11px system-ui;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.3)">${texto}</div>`,
            iconSize: [0, 0],
          }),
        }).addTo(mapa);
      } else {
        guia.setLatLngs(pts);
        etiquetaGuia.setLatLng(punto);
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

  const irA = (p, zoom) => {
    const mapa = mapaRef.current;
    if (!mapa) return;
    mapa.setView([p.lat, p.lng], Math.min(zoom, mapa.getMaxZoom()));
    guardarVista();
  };

  const cerrarSugerencias = () => {
    setListaAbierta(false);
    setActiva(-1);
  };

  // Sugerencias de Google mientras se escribe: despues de una pausa, desde
  // pocas letras y no para coordenadas. La consulta anterior se cancela.
  const pedirSugerencias = (texto) => {
    clearTimeout(esperaBusquedaRef.current);
    pedidoRef.current?.abort();
    const limpio = String(texto || "").trim();
    if (!hayBuscadorGoogle() || limpio.length < LETRAS_MINIMAS || parseLatLngValue(limpio)) {
      setSugerencias({ para: "", lista: [] });
      cerrarSugerencias();
      return;
    }
    esperaBusquedaRef.current = setTimeout(async () => {
      const control = new AbortController();
      pedidoRef.current = control;
      if (!sesionBusquedaRef.current) sesionBusquedaRef.current = nuevaSesionBusqueda();
      const c = mapaRef.current?.getCenter();
      try {
        const lista = await sugerirDirecciones(limpio, {
          sesion: sesionBusquedaRef.current,
          centro: c ? { lat: c.lat, lng: c.lng } : null,
          senal: control.signal,
        });
        setSugerencias({ para: limpio, lista });
        setActiva(-1);
        setListaAbierta(lista.length > 0);
      } catch (e) {
        if (e?.name === "AbortError") return;
        // Sin sugerencias se sigue pudiendo buscar con «Ubicar».
        console.warn("Sugerencias de Google no disponibles:", e);
        setSugerencias({ para: "", lista: [] });
        cerrarSugerencias();
      }
    }, 300);
  };

  // Lleva el mapa a la direccion elegida en la lista.
  const elegirSugerencia = async (s) => {
    clearTimeout(esperaBusquedaRef.current);
    cerrarSugerencias();
    setSugerencias({ para: "", lista: [] });
    onQueryChange?.(s.texto);
    setBuscando(true);
    setError("");
    try {
      irA(await ubicarLugar(s.id, { sesion: sesionBusquedaRef.current }), 19);
    } catch (e) {
      console.warn("Google no ubicó el lugar:", e);
      const r = await ubicarConOpenStreetMap(s.texto).catch(() => null);
      if (r) irA(r, 18);
      else setError("No se pudo ubicar esa dirección. Pega las coordenadas y sigue.");
    } finally {
      // Elegir un lugar cierra la busqueda: la siguiente es otra sesion.
      sesionBusquedaRef.current = null;
      setBuscando(false);
    }
  };

  // «Ubicar» o Enter: coordenadas pegadas, la sugerencia marcada, la primera
  // de Google, y si no hay Google, el buscador libre de OpenStreetMap.
  const buscar = async () => {
    const texto = String(queryValue || "").trim();
    if (!texto || !mapaRef.current) return;

    const directo = parseLatLngValue(texto);
    if (directo) {
      cerrarSugerencias();
      irA(directo, 19);
      return;
    }

    if (sugerencias.para === texto && sugerencias.lista.length) {
      elegirSugerencia(sugerencias.lista[Math.max(activa, 0)]);
      return;
    }

    clearTimeout(esperaBusquedaRef.current);
    pedidoRef.current?.abort();
    setBuscando(true);
    setError("");
    try {
      if (hayBuscadorGoogle()) {
        try {
          if (!sesionBusquedaRef.current) sesionBusquedaRef.current = nuevaSesionBusqueda();
          const c = mapaRef.current.getCenter();
          const lista = await sugerirDirecciones(texto, { sesion: sesionBusquedaRef.current, centro: { lat: c.lat, lng: c.lng } });
          if (lista.length) {
            setBuscando(false);
            elegirSugerencia(lista[0]);
            return;
          }
        } catch (e) {
          console.warn("Búsqueda de Google no disponible:", e);
        }
      }
      const r = await ubicarConOpenStreetMap(texto);
      if (!r) {
        setError("No se encontró esa dirección. Prueba con el barrio y la ciudad, o pega las coordenadas.");
        return;
      }
      irA(r, 18);
    } catch {
      setError("No se pudo buscar la dirección. Pega las coordenadas y sigue.");
    } finally {
      setBuscando(false);
    }
  };

  // Flechas para recorrer la lista, Enter para elegir y Esc para cerrarla.
  const teclaBuscador = (e) => {
    const lista = listaAbierta ? sugerencias.lista : [];
    if (e.key === "ArrowDown" && lista.length) {
      e.preventDefault();
      setActiva((i) => (i + 1) % lista.length);
    } else if (e.key === "ArrowUp" && lista.length) {
      e.preventDefault();
      setActiva((i) => (i <= 0 ? lista.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (lista.length && activa >= 0) elegirSugerencia(lista[activa]);
      else buscar();
    } else if (e.key === "Escape" && listaAbierta) {
      // Que no cierre tambien la pantalla completa.
      e.preventDefault();
      cerrarSugerencias();
    }
  };

  // Vuelve a encuadrar todos los tramos medidos, por si el mapa se movio lejos.
  const volverALasLineas = () => {
    const mapa = mapaRef.current, L = LRef.current;
    const l = limitesDeTramos(tramos);
    if (!mapa || !L || !l) return;
    mapa.fitBounds(L.latLngBounds([l.sur, l.oeste], [l.norte, l.este]), {
      padding: [48, 48],
      // Un tramo corto no se acerca mas alla de la foto real.
      maxZoom: Math.max(mapa.getMaxZoom() - 1, 18),
    });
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
  const porTipo = metrosPorTipo(tramos);
  const hayLineasEnMapa = tramos.some((t) => t?.start && t?.end);
  const listaVisible = listaAbierta && sugerencias.lista.length > 0;

  return (
    <div
      style={ampliado ? {
        position: "fixed", inset: 0, zIndex: 2300, background: "var(--surface, #ffffff)",
        padding: "12px 16px", overflowY: "auto", boxSizing: "border-box",
      } : undefined}
    >
      <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 220, position: "relative" }}>
          <LBL>Dirección o coordenadas</LBL>
          <input
            value={queryValue || ""}
            onChange={(e) => {
              onQueryChange?.(e.target.value);
              pedirSugerencias(e.target.value);
            }}
            onKeyDown={teclaBuscador}
            onFocus={() => { if (sugerencias.lista.length) setListaAbierta(true); }}
            // Espera un instante: el clic en una sugerencia llega despues.
            onBlur={() => setTimeout(cerrarSugerencias, 150)}
            placeholder="Calle 30 # 45-12, Medellín — o 6.2442, -75.5812"
            role="combobox"
            aria-expanded={listaVisible}
            aria-controls="sugerencias-direccion"
            aria-autocomplete="list"
            aria-activedescendant={listaVisible && activa >= 0 ? `sugerencia-direccion-${activa}` : undefined}
            autoComplete="off"
            style={SI}
          />
          {listaVisible && (
            <ul
              id="sugerencias-direccion"
              role="listbox"
              style={{
                position: "absolute", left: 0, right: 0, top: "100%", zIndex: 1200, margin: "4px 0 0", padding: 4,
                listStyle: "none", background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 10,
                boxShadow: "0 10px 30px -8px rgba(15, 23, 42, 0.25)",
              }}
            >
              {sugerencias.lista.map((s, i) => (
                <li
                  key={s.id}
                  id={`sugerencia-direccion-${i}`}
                  role="option"
                  aria-selected={i === activa}
                  // mousedown y no click: el clic llega despues de que el
                  // campo pierde el foco y la lista ya se habria cerrado.
                  onMouseDown={(e) => { e.preventDefault(); elegirSugerencia(s); }}
                  onMouseEnter={() => setActiva(i)}
                  style={{
                    padding: "7px 10px", borderRadius: 7, cursor: "pointer", fontSize: 13, lineHeight: 1.35,
                    background: i === activa ? "#eff6ff" : "transparent",
                  }}
                >
                  <div style={{ fontWeight: 600, color: "#0f172a" }}>{s.principal}</div>
                  {s.secundario && <div style={{ fontSize: 12, color: "#64748b" }}>{s.secundario}</div>}
                </li>
              ))}
              {/* Google pide decir de donde salen las sugerencias. */}
              <li aria-hidden="true" style={{ padding: "4px 10px 2px", fontSize: 10.5, color: "#94a3b8", textAlign: "right" }}>
                Sugerencias de Google Maps
              </li>
            </ul>
          )}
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
        {hayLineasEnMapa && (
          <button
            type="button"
            onClick={volverALasLineas}
            title="Lleva el mapa de vuelta a los tramos medidos"
            style={{ ...B("#f1f5f9", "#475569"), alignSelf: "flex-end" }}
          >
            Volver a mis líneas
          </button>
        )}
        <button
          type="button"
          onClick={() => setAmpliado((v) => !v)}
          title={ampliado ? "Volver a la cotización (Esc)" : "El mapa ocupa toda la pantalla"}
          style={{ ...B(ampliado ? "#142840" : "#f1f5f9", ampliado ? "#ffffff" : "#475569"), alignSelf: "flex-end" }}
        >
          {ampliado ? "Salir de pantalla completa" : "Pantalla completa"}
        </button>
      </div>

      {midiendo && (
        <div style={{ background: "#fff7ed", border: "1px solid #fde3c4", color: "#b54708", borderRadius: 8, padding: "8px 12px", fontSize: 12, marginBottom: 8, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ flex: "1 1 320px" }}>
            {enCurso.punto
              ? <>Haz clic en la <strong>siguiente esquina</strong>: cada clic sigue la línea desde el punto anterior. Mantén <strong>Shift</strong> para que quede recta (90° o 45°). <strong>Esc</strong> corta la línea y <strong>Ctrl+Z</strong> deshace el último punto.</>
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

      <div style={{ position: "relative" }}>
        <div
          ref={nodoRef}
          style={{
            width: "100%", height: ampliado ? "calc(100dvh - 190px)" : 420, minHeight: 320,
            borderRadius: 10, overflow: "hidden", border: "1px solid #e2e8f0", background: "#eef0f3",
          }}
        />
        {/* No tapa el mapa para los clics: solo se ve un momento. */}
        <div
          aria-hidden={!pistaRueda}
          style={{
            position: "absolute", inset: 0, zIndex: 1000, borderRadius: 10, pointerEvents: "none",
            display: "flex", alignItems: "center", justifyContent: "center",
            background: "rgba(15, 23, 42, 0.45)", color: "#ffffff",
            fontSize: 15, fontWeight: 600, textAlign: "center", padding: 16,
            opacity: pistaRueda ? 1 : 0, transition: "opacity 0.25s ease",
          }}
        >
          Para acercar o alejar el mapa, usa Ctrl + rueda o los botones + y −
        </div>
      </div>
      {estado === "cargando" && <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 6 }}>Cargando el mapa…</div>}

      <div style={{ marginTop: 12 }}>
        {tramos.length > 0 && (
          <>
            <div style={{ ...ST, marginBottom: 8 }}>
              Tramos medidos · {tramos.length} · {totalMetros.toFixed(2)} m en total
            </div>
            {/* Total por tipo de linea, que es como se cotiza. */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, marginBottom: 10 }}>
              {TIPOS.map(([v, l]) => (
                <div key={v} style={{ background: "#f8fafc", border: "1px solid #eef2f6", borderLeft: `3px solid ${COLOR(v)}`, borderRadius: 0, padding: "6px 10px" }}>
                  <div style={{ fontSize: 11, color: "#64748b" }}>{l}</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: porTipo[v] ? "#0f172a" : "#94a3b8" }}>{porTipo[v].toFixed(2)} m</div>
                </div>
              ))}
            </div>
            {tramos.map((t, i) => {
              const enMapa = medidoEnMapa(t);
              const corregido = enMapa !== null && t.ml !== "" && Math.abs(Number(t.ml || 0) - enMapa) >= 0.01;
              const marcado = resaltado === i;
              return (
                <div
                  key={t.id || i}
                  ref={(nodo) => { if (nodo) filasRef.current.set(i, nodo); else filasRef.current.delete(i); }}
                  // Pasar el mouse por la fila resalta su linea en el mapa.
                  onMouseEnter={() => setResaltado(i)}
                  onMouseLeave={() => setResaltado(null)}
                  style={{
                    marginBottom: 6, padding: "4px 6px", borderRadius: 0,
                    borderLeft: `3px solid ${COLOR(t.tipo)}`,
                    background: marcado ? `${COLOR(t.tipo)}1f` : "transparent",
                    transition: "background 0.15s ease",
                  }}
                >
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
                      onClick={() => { setResaltado(null); onChange(tramos.filter((_, j) => j !== i)); }}
                      title={`Quitar ${t.label || measurementTypeLabel(t.tipo)}`}
                      style={{ background: "#fee2e2", border: "none", color: "#ef4444", borderRadius: 6, cursor: "pointer", fontSize: 14, height: 30 }}
                    >×</button>
                  </div>
                  {/* Cada clase de escalera tiene su servicio y su precio en
                      el catalogo: se elige aqui para que «Jalar mediciones»
                      la pase bien al detalle. */}
                  {t.tipo === "ESC" && (
                    <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 5, fontSize: 12, color: "#475569" }}>
                      Tipo de escalera
                      <select
                        value={t.escalera || TIPOS_ESCALERA[0].id}
                        onChange={(e) => actualizarTramo(i, "escalera", e.target.value)}
                        style={{ ...SI, fontSize: 12, width: "auto", minWidth: 220, padding: "5px 8px" }}
                      >
                        {TIPOS_ESCALERA.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                      </select>
                    </label>
                  )}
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
