import { useEffect, useRef, useState, useMemo } from "react";
import BotonCorregir from "../../components/ui/BotonCorregir";
import BotonDictado from "../../components/ui/BotonDictado";
import MedidorMapa from "../../components/maps/MedidorMapa";
import { imagenDelMapa } from "../../lib/mapaEstatico";
import LBL from "../../components/ui/LBL";
import { Button, Icono } from "../../components/ui";
import ZonaArchivos from "../../components/ZonaArchivos";
import { corregirOrtografiaLocal } from "../../lib/correctorTexto";
import { leerImagenComprimida, rotarImagen90 } from "../../lib/imagenes";
import { normalizarFrase } from "../../lib/normalizarEntrada";
import { B, SI } from "../../styles/tokens";
import { agruparCatalogo } from "../../lib/catalogo";
import { useAppData } from "../../context/AppDataContext";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { encuadrarTramos } from "../../lib/maps";
import { fusionarMediciones } from "../../lib/medicionesAItems";
import { fmt } from "../../lib/format";
import { DEFAULT_COT_INCLUYE } from "../../data/seed";
import { TIPO_MANUAL, TIPO_CAMIONERA, calcularTotales, fotoDefaultDeTipo, fotosParaTipo, isFotoPuntoAnclajeDefault, getTipoCotizacionLabel, tipoCotizacionCanonico } from "../../lib/cotizaciones";
import { avisar, confirmar } from "../../lib/dialogos";
import PanelCosteoInterno from "./PanelCosteoInterno";
import TituloPaso from "../../components/TituloPaso";
import { ROTULO_CON_BOTONES } from "../../styles/designTokens";

// Indice de la categoria del catalogo que corresponde al tipo, o -1 si no
// tiene. Solo la que significa lo mismo: antes se buscaba «la mas parecida»
// y, si el tipo no tenia categoria, se mostraba otra -Obra blanca abria
// Servicios, Estructuras metalicas abria Lineas de Vida-. «Ninguno» no tiene.
function indiceCategoriaDeTipo(catalogo, tipo) {
  const canon = tipoCotizacionCanonico(tipo);
  if (!canon || canon === TIPO_MANUAL) return -1;
  return (catalogo || []).findIndex((cat) => tipoCotizacionCanonico(cat?.categoria) === canon);
}

// Editor de UNA propuesta. Todas las propuestas se muestran abiertas, una
// debajo de otra, igual que salen en el documento.
//
// El mapa se monta solo en la propuesta marcada como activa: cada
// instancia carga la API y consume cuota, asi que tener tres a la vez pondria
// lenta la pantalla sin aportar nada.
export default function PropuestaEditor({
  propuesta,
  indice,
  total: totalPropuestas,
  onChange,
  onEliminar,
  mapaHabilitado,
  onPedirMapa,
  cl,
  setCl,
  tituloCotizacion = "",
  saludoCotizacion = "",
  observacionesCot = "",
}) {
  const p = propuesta;
  const [showDB, setShowDB] = useState(() => {
    // La camionera sin categoria propia arranca con el catalogo cerrado.
    if (tipoCotizacionCanonico(propuesta?.tipoCotizacion) === TIPO_CAMIONERA) return false;
    return Array.isArray(propuesta?.items) ? propuesta.items.length === 0 : true;
  });
  // El catalogo sale de la base; si todavia no hay nada guardado, del codigo.
  const { catalogoItems } = useAppData();
  const isMobile = useIsMobile();
  const catalogo = useMemo(() => agruparCatalogo(catalogoItems), [catalogoItems]);
  // -1: ninguna categoria elegida (la propuesta esta en «Ninguno» o su tipo
  // todavia no tiene categoria en el catalogo).
  const [dbCat, setDbCat] = useState(() => indiceCategoriaDeTipo(catalogo, p?.tipoCotizacion));
  const categoria = dbCat >= 0 ? (catalogo[dbCat] || null) : null;
  const fotosRef = useRef();
  // Lo guardado puede venir con el id de siempre -"puntos_anclaje"- o con el
  // que salia del nombre de la categoria del catalogo -"anclajes"-. Aqui
  // dentro se compara siempre contra el mismo valor.
  const tipoCanon = tipoCotizacionCanonico(p?.tipoCotizacion);

  // Sincronizar automáticamente la categoría del catálogo y mostrar el catálogo al cambiar el tipo de propuesta
  const tipoCotizacionAnteriorRef = useRef(p?.tipoCotizacion);
  useEffect(() => {
    if (catalogo.length && p?.tipoCotizacion) {
      const idx = indiceCategoriaDeTipo(catalogo, p.tipoCotizacion);
      // Sin categoria propia no se muestra ninguna: mostrar otra seria
      // ofrecer items de un sistema distinto.
      setDbCat(idx);
      if (idx < 0) {
        tipoCotizacionAnteriorRef.current = p.tipoCotizacion;
        return;
      }
      if (tipoCotizacionAnteriorRef.current !== p.tipoCotizacion) {
        setShowDB(true);
        tipoCotizacionAnteriorRef.current = p.tipoCotizacion;
      }
    }
  }, [p?.tipoCotizacion, catalogo]);


  // Lista dinámica de tipos de trabajo / sistemas obtenida directamente de las categorías del catálogo
  const tiposTrabajo = useMemo(() => {
    const list = [];
    const vistos = new Set();

    // 1. Cada categoría real que exista en el catálogo de servicios de Ingeanclajes
    (catalogo || []).forEach((cat, idx) => {
      const nombre = String(cat.categoria || "").trim();
      if (!nombre) return;
      // El id que se guarda es el de siempre -«Anclajes» queda como
      // "puntos_anclaje"-, no el nombre de la categoria normalizado: de lo
      // contrario la propuesta quedaba marcada con un tipo que el resto del
      // programa no reconocia y perdia la foto del punto de anclaje, el campo
      // de especificaciones y las definiciones del documento.
      const key = tipoCotizacionCanonico(nombre);
      if (!vistos.has(key)) {
        vistos.add(key);
        list.push({
          id: key,
          // Una categoria escrita toda en minuscula en el Catalogo
          // -«caminaderos»- sale con su inicial en mayuscula, como las demas.
          label: nombre === nombre.toLowerCase() ? nombre.charAt(0).toUpperCase() + nombre.slice(1) : nombre,
          catIndex: idx,
          rawCategoria: nombre,
        });
      }
    });

    // 2. Si no están en el catálogo, asegurar las opciones base
    const estandares = [
      { id: "linea_vida", label: "Líneas de vida", rawCategoria: "Lineas de Vida" },
      { id: "puntos_anclaje", label: "Puntos de anclaje", rawCategoria: "Anclajes" },
      { id: "estructuras_metalicas", label: "Estructuras metálicas", rawCategoria: "Estructuras Metálicas" },
      { id: "obra_blanca", label: "Obra blanca", rawCategoria: "Obra blanca" },
      // Caminaderos: tiene su titulo, saludo y definiciones propias, asi que
      // se ofrece aunque el Catalogo todavia no tenga la categoria.
      { id: "caminaderos", label: "Caminaderos", rawCategoria: "caminaderos" },
    ];

    estandares.forEach((est) => {
      // Los ids de arriba ya son los de siempre, asi que una categoria del
      // catalogo equivalente -«Anclajes»- ya ocupo esta misma clave.
      const key = tipoCotizacionCanonico(est.id);
      if (!vistos.has(key)) {
        vistos.add(key);
        // No tiene categoria en el catalogo (la de arriba la habria
        // encontrado): -1, y el catalogo rapido lo dice en vez de mostrar otra.
        list.push({
          id: est.id,
          label: est.label,
          catIndex: -1,
          rawCategoria: est.rawCategoria,
        });
      }
    });

    // 3. «Línea de vida camionera»: su propio sistema. No toma la categoria
    // «Lineas de Vida» del catalogo -la de cubierta-, asi que no le salen por
    // defecto los componentes de la linea horizontal (postes, tensores,
    // soportes); los items se agregan a mano o desde el catalogo.
    // Si el catalogo ya tiene una categoria camionera, se usa esa (paso 1).
    if (!vistos.has(TIPO_CAMIONERA)) {
      vistos.add(TIPO_CAMIONERA);
      list.push({ id: TIPO_CAMIONERA, label: "Línea de vida camionera", catIndex: -1, rawCategoria: "" });
    }

    // 4. «Ninguno»: para lo que no es de ningun sistema del catalogo -una
    // linea de vida camionera, un trabajo especial-. La propuesta no lleva
    // textos, definiciones ni fichas de ningun tipo: solo lo que se escriba.
    list.push({ id: TIPO_MANUAL, label: "Ninguno (manual)", catIndex: -1, rawCategoria: "" });

    return list;
  }, [catalogo]);

  // Un boton queda marcado cuando significa lo mismo que lo guardado, aunque
  // se haya guardado con otra escritura: la lista de casos que habia aqui la
  // resuelve ahora tipoCotizacionCanonico.
  const esTipoActivo = (tipo) => {
    // Sin tipo no se marca ninguno: antes se marcaba el primero y parecia
    // elegido aunque nadie lo hubiera escogido.
    if (!tipoCanon) return false;
    return tipoCanon === tipoCotizacionCanonico(tipo.id);
  };

  const labelTipoActual = useMemo(() => {
    if (!p.tipoCotizacion) return "Línea de vida";
    const act = tiposTrabajo.find((t) => esTipoActivo(t));
    if (act) return act.label;
    return getTipoCotizacionLabel(p.tipoCotizacion);
  }, [p.tipoCotizacion, tiposTrabajo]);

  const seleccionarTipoTrabajo = (tipo, { desdeCatalogo = false } = {}) => {
    // Pulsar otra vez el que ya esta marcado lo desmarca: queda en «Ninguno».
    const desmarcar = !desdeCatalogo && tipo.id !== TIPO_MANUAL && esTipoActivo(tipo);
    if (tipo.id === TIPO_MANUAL || desmarcar) {
      // En «Ninguno» no queda ninguna categoria marcada en el catalogo.
      setDbCat(-1);
      onChange({ tipoCotizacion: TIPO_MANUAL, fotos: fotosParaTipo(p.fotos, TIPO_MANUAL) });
      return;
    }
    const idx = tipo.catIndex >= 0 && tipo.catIndex < catalogo.length
      ? tipo.catIndex
      : indiceCategoriaDeTipo(catalogo, tipo.id);
    // Sin categoria propia queda en -1: el catalogo rapido avisa que ese
    // tipo no tiene items, en vez de abrir el de otro sistema.
    setDbCat(idx >= 0 && idx < catalogo.length ? idx : -1);
    setShowDB(true);

    // La foto automatica del tipo (punto de anclaje, linea camionera) entra
    // sola, y sale la del tipo anterior.
    onChange({ tipoCotizacion: tipo.id, fotos: fotosParaTipo(p.fotos, tipo.id) });
  };

  const set = (campo, valor) => onChange({ [campo]: valor });

  const items = Array.isArray(p.items) ? p.items : [];
  const fotos = Array.isArray(p.fotos) ? p.fotos : [];

  const aplicar = (actual, siguiente) =>
    typeof siguiente === "function" ? siguiente(actual) : siguiente;
  // Con una funcion se aplica sobre la propuesta VIGENTE, no sobre la de este
  // render: rotar una foto tarda, y si mientras tanto terminaban de cargar
  // otras, al guardar la rotacion se escribia la lista vieja y se perdian.
  const sobreVigente = (campo, siguiente) => (
    typeof siguiente === "function"
      ? onChange((vigente) => ({ [campo]: siguiente(Array.isArray(vigente?.[campo]) ? vigente[campo] : []) }))
      : set(campo, aplicar(campo === "items" ? items : fotos, siguiente))
  );
  const setItems = (siguiente) => sobreVigente("items", siguiente);
  const setFotos = (siguiente) => sobreVigente("fotos", siguiente);

  // Fotos que llegan del selector, arrastradas o pegadas en el recuadro. Una
  // que no se puede abrir (HEIC en Chrome, archivo de iCloud sin bajar) no
  // frena a las demas, pero se avisa cual fue y que hacer. Se agregan todas
  // juntas al final: setFotos parte de la lista que habia al empezar, y
  // llamarlo una vez por foto dejaba solo la ultima cuando se escogian varias.
  const agregarArchivosFoto = async (archivos) => {
    const lista = Array.from(archivos || []);
    if (!lista.length) return;
    const nuevas = [];
    const fallos = [];
    for (const file of lista) {
      try {
        const src = await leerImagenComprimida(file, { ladoMax: 2400, calidad: 0.90 });
        nuevas.push({ id: Date.now() + Math.random(), src, label: "" });
      } catch (err) {
        console.error("No se pudo cargar la foto:", file?.name, err);
        fallos.push(err?.message || `No se pudo cargar «${file?.name || "la foto"}».`);
      }
    }
    // Sobre la propuesta vigente, no sobre la de cuando se escogieron.
    if (nuevas.length) onChange((vigente) => ({ fotos: [...(Array.isArray(vigente.fotos) ? vigente.fotos : []), ...nuevas] }));
    if (fallos.length) {
      await avisar({
        titulo: fallos.length === 1 ? "No se pudo agregar la foto" : `No se pudieron agregar ${fallos.length} fotos`,
        mensaje: fallos.join("\n\n"),
      });
    }
  };

  useEffect(() => {
    const listaFotos = Array.isArray(p.fotos) ? p.fotos : [];
    const siguientes = fotosParaTipo(listaFotos, p.tipoCotizacion);
    const cambio = siguientes.length !== listaFotos.length || siguientes.some((f, i) => f !== listaFotos[i]);
    if (cambio) set("fotos", siguientes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.tipoCotizacion]);

  const [rotandoId, setRotandoId] = useState(null);
  const [fotoModal, setFotoModal] = useState(null);
  const [zoomModal, setZoomModal] = useState(false);

  const rotarFoto = async (fId) => {
    const foto = fotos.find((item) => item.id === fId);
    if (!foto || !foto.src) return;
    setRotandoId(fId);
    try {
      const nuevoSrc = await rotarImagen90(foto.src, 90);
      setFotos((prev) =>
        prev.map((item) => (item.id === fId ? { ...item, src: nuevoSrc } : item))
      );
      setFotoModal((prev) => (prev && prev.id === fId ? { ...prev, src: nuevoSrc } : prev));
    } catch (err) {
      console.error("Error al rotar imagen:", err);
    } finally {
      setRotandoId(null);
    }
  };

  const moverFoto = (index, direccion) => {
    const nuevoIndex = index + direccion;
    if (nuevoIndex < 0 || nuevoIndex >= fotos.length) return;
    const nuevasFotos = [...fotos];
    const temp = nuevasFotos[index];
    nuevasFotos[index] = nuevasFotos[nuevoIndex];
    nuevasFotos[nuevoIndex] = temp;
    setFotos(nuevasFotos);
  };

  // Se calcula sobre la lista que llega al actualizador, no sobre la del
  // render: dos clics seguidos en el catalogo se resolvian con la misma lista
  // y salia el mismo id dos veces, asi que una de las dos lineas se perdia.
  const siguienteId = (lista) =>
    (Array.isArray(lista) ? lista : []).reduce((max, item) => Math.max(max, Number(item?.id) || 0), 0) + 1;

  // Lo que dibuja la imagen del mapa de cada tramo: sus puntos y su tipo.
  const trazadoDe = (lista) => JSON.stringify(
    (Array.isArray(lista) ? lista : [])
      .filter((t) => t?.start && t?.end)
      .map((t) => [t.tipo || "LVH", t.start.lat, t.start.lng, t.end.lat, t.end.lng]),
  );

  const medicionActiva = Boolean(p.medicionAutomatica);
  // Lo que se lleva medido, para el titulo de la seccion: «Activa · 4 tramos · 151,98 m».
  const tramosMedidos = Array.isArray(p.geoMediciones) ? p.geoMediciones : [];
  // Con varias propuestas cada una repite sus pasos 3, 4 y 5: el titulo dice
  // de cual es para no perderse al bajar.
  const prefijoPaso = totalPropuestas > 1 ? `Propuesta ${indice + 1} · ` : "";
  const metrosMedidos = tramosMedidos.reduce((s, t) => s + Number(t?.ml || 0), 0);
  const resumenMedicion = tramosMedidos.length
    ? `Activa · ${tramosMedidos.length} tramo${tramosMedidos.length === 1 ? "" : "s"} · ${metrosMedidos.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`
    : "Activa · sin tramos todavía";
  // La imagen del mapa ya no se pide a Google: se compone al medir y se guarda
  // con la propuesta. Aqui solo se lee lo guardado.
  const autoMapImg = p.mapImg || "";
  const pedidoMapaRef = useRef(0);

  // Rehace la imagen del mapa cada vez que cambian los tramos.
  //
  // La imagen se encuadra sola para que quepan todos los tramos (ver
  // encuadrarTramos): copiar la pantalla dejaba por fuera lo medido cerca de
  // los bordes, y en pantalla ahora se acerca mas de lo que da la foto con
  // que se arma la imagen. Ese encuadre se guarda como la vista de la
  // propuesta, porque el PDF lo usa para poner las medidas sobre la imagen.
  const guardarConMapa = async (patch, mediciones, { forzar = false } = {})=>{
    const encuadre = encuadrarTramos(mediciones);
    if (!encuadre) {
      onChange({ ...patch, mapImg: null });
      return;
    }
    // La imagen solo dibuja los puntos y el color de cada tramo. Escribir los
    // metros a mano o cambiar un nombre no la cambia: rehacerla en cada
    // tecla era bajar otra vez la foto del mapa por cada numero escrito.
    if (!forzar && autoMapImg && trazadoDe(mediciones) === trazadoDe(p.geoMediciones)) {
      onChange(patch);
      return;
    }
    onChange({ ...patch, geoMapView: encuadre });
    // Cada clic al medir pide una imagen nueva, y bajar la foto tarda: si la
    // de un clic anterior llegaba de ultima, pisaba a la mas reciente y el PDF
    // salia sin el ultimo tramo (con su etiqueta pero sin su linea). Solo se
    // guarda la imagen del ultimo pedido.
    const pedido = ++pedidoMapaRef.current;
    try{
      const img = await imagenDelMapa(
        mediciones,
        encuadre,
        cl.coords || `${cl.obra || ""} ${cl.ciudad || ""}`.trim(),
      );
      if(img && pedido === pedidoMapaRef.current) onChange({mapImg:img});
    }catch(e){
      // Sin imagen se sigue trabajando: los metros medidos, que es lo que se
      // cobra, ya quedaron guardados.
      console.error("No se pudo componer la imagen del mapa:",e);
    }
  };

  // Las imagenes guardadas con el encuadre de antes (techo en el nivel 18)
  // dejaban la terraza diminuta en el PDF. Si el encuadre de hoy acerca mas,
  // la imagen se rehace una vez al abrir la propuesta; despues el nivel
  // guardado ya coincide y no se vuelve a pedir la foto.
  const zoomGuardado = p.geoMapView?.zoom;
  useEffect(() => {
    if (!medicionActiva || !autoMapImg) return;
    const tramos = Array.isArray(p.geoMediciones) ? p.geoMediciones : [];
    const encuadre = encuadrarTramos(tramos);
    if (!encuadre || encuadre.zoom === zoomGuardado) return;
    guardarConMapa({}, tramos, { forzar: true });
    // Solo depende de si cambio el encuadre: guardarConMapa se arma en cada
    // render y no debe volver a disparar el efecto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medicionActiva, Boolean(autoMapImg), zoomGuardado, trazadoDe(p.geoMediciones)]);

  // Pasa los tramos del mapa al detalle economico (ver lib/medicionesAItems):
  // agrega sin borrar, no duplica al repetir y pregunta antes.
  const jalarMediciones = async () => {
    const tramos = Array.isArray(p.geoMediciones) ? p.geoMediciones : [];
    if (!tramos.length) {
      await avisar("Todavía no hay tramos medidos\n\nActiva la medición, mide sobre el mapa y vuelve a tocar «Jalar mediciones».");
      return;
    }
    const plan = fusionarMediciones(items, tramos, catalogo);
    if (!plan.agregadas && !plan.actualizadas) {
      await avisar("Las mediciones ya están en el detalle\n\nCada tramo medido ya tiene su línea, con los mismos metros.");
      return;
    }
    const partes = [];
    if (plan.agregadas) partes.push(`Se agrega${plan.agregadas === 1 ? "" : "n"} ${plan.agregadas} línea${plan.agregadas === 1 ? "" : "s"} con el precio del catálogo.`);
    if (plan.actualizadas) partes.push(`Se actualizan los metros de ${plan.actualizadas} línea${plan.actualizadas === 1 ? "" : "s"} que ya venía${plan.actualizadas === 1 ? "" : "n"} del mapa.`);
    partes.push("Los demás ítems del detalle se conservan.");
    if (plan.sinCatalogo) {
      partes.push(`${plan.sinCatalogo === 1 ? "Una línea no está" : `${plan.sinCatalogo} líneas no están`} en el catálogo y lleva${plan.sinCatalogo === 1 ? "" : "n"} un precio de referencia: revísalo.`);
    }
    const ok = await confirmar({
      titulo: "¿Pasar las mediciones al detalle económico?",
      mensaje: partes.join("\n"),
      textoConfirmar: "Pasar mediciones",
      destructivo: false,
    });
    if (!ok) return;
    // Se recalcula sobre la lista vigente: si algo cambio mientras el
    // dialogo estaba abierto, no se pisa.
    setItems((vigentes) => fusionarMediciones(vigentes, tramos, catalogo).items);
  };

  const sinAiu = Boolean(p.sinAiu);
  const { sub, ut, iva, tot } = calcularTotales(items, p.util, sinAiu);

  return (
    <div style={{ background: "var(--surface, #fff)", border: "1px solid var(--border, #e2e8f0)", borderRadius: 12, padding: 20, marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 18, paddingBottom: 12, borderBottom: "1px solid var(--border, #eaecf0)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            fontSize: 11,
            fontWeight: 700,
            color: "#B54708",
            background: "#FFFAEB",
            border: "1px solid rgba(181, 71, 8, 0.25)",
            borderRadius: 6,
            padding: "2px 8px",
            letterSpacing: ".04em",
          }}>
            Propuesta {indice + 1} de {totalPropuestas}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-main, #101828)" }}>
            {labelTipoActual}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main, #101828)", fontVariantNumeric: "tabular-nums" }}>{fmt(tot)}</div>
          {totalPropuestas > 1 && (
            <button
              type="button"
              title="Eliminar propuesta"
              onClick={onEliminar}
              style={{
                background: "transparent",
                border: "1px solid var(--border, #eaecf0)",
                color: "#98a2b3",
                borderRadius: 6,
                width: 26,
                height: 26,
                cursor: "pointer",
                fontSize: 16,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                lineHeight: 1,
              }}
              onMouseEnter={e => { e.currentTarget.style.color = "#d92d20"; e.currentTarget.style.background = "#fee2e2"; }}
              onMouseLeave={e => { e.currentTarget.style.color = "#98a2b3"; e.currentTarget.style.background = "transparent"; }}
            >×</button>
          )}
        </div>
      </div>

        {/* Título o nombre de la propuesta */}
        <div style={{ marginBottom: 18 }}>
          <div style={{ marginBottom: 6 }}>
            <LBL style={{ margin: 0 }}>Nombre de la propuesta</LBL>
          </div>
          <input
            type="text"
            value={p.nombre || ""}
            onChange={e => set("nombre", e.target.value)}
            placeholder={`Ej: PROPUESTA ${String.fromCharCode(65 + indice)}: ${p.items?.[0]?.desc || labelTipoActual}`}
            style={{ ...SI, fontWeight: 600 }}
          />
        </div>

        {/* 1. Tipo de trabajo / propuesta */}
        <div style={{ marginBottom: 18 }}>
          <div style={{ marginBottom: 6 }}>
            <LBL style={{ margin: 0 }}>Tipo de trabajo / sistema</LBL>
          </div>
          <div style={{ display: "flex", gap: 8, maxWidth: "100%", flexWrap: "wrap" }}>
            {tiposTrabajo.map((tipo) => {
              const activo = esTipoActivo(tipo);
              return (
                <button
                  key={tipo.id}
                  type="button"
                  onClick={() => seleccionarTipoTrabajo(tipo)}
                  style={{
                    flex: "0 0 auto",
                    justifyContent: "center",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "7px 14px",
                    borderRadius: 10,
                    fontSize: 12,
                    fontWeight: activo ? 700 : 500,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    transition: "all 0.16s ease",
                    background: activo ? "var(--text-main, #1d1d1f)" : "var(--surface-subtle, #f5f5f7)",
                    color: activo ? "#ffffff" : "var(--text-muted, #6e6e73)",
                    border: activo ? "1px solid var(--text-main, #1d1d1f)" : "1px solid var(--border, rgba(0,0,0,0.08))",
                    boxShadow: activo ? "0 2px 6px rgba(0,0,0,0.12)" : "none",
                  }}
                >
                  {tipo.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Se quitó de la pantalla la «descripción de la propuesta»: lo que ya
            esté escrito se sigue imprimiendo, lo que ya no se hace es
            escribirla a mano desde aquí. El «esta cotización incluye» sí volvió,
            más abajo, junto a las condiciones comerciales. */}

        {(tipoCanon === "obra_blanca" || tipoCanon === "estructuras_metalicas") && (
          <div style={{ marginBottom: 18 }}>
            <div style={ROTULO_CON_BOTONES}>
              <LBL>{tipoCanon === "estructuras_metalicas" ? "Especificaciones / Necesidad del cliente" : "Necesidad del cliente"}</LBL>
              <div style={{ display: "flex", gap: 6 }}>
                <BotonCorregir valor={p.requerimientoCliente} onChange={v => set("requerimientoCliente", v)} compacto />
                <BotonDictado valor={p.requerimientoCliente} onChange={v => set("requerimientoCliente", v)} titulo="Dictar la necesidad del cliente" compacto />
              </div>
            </div>
            <textarea
              value={p.requerimientoCliente}
              onChange={e => set("requerimientoCliente", e.target.value)}
              onBlur={e => {
                const v = normalizarFrase(e.target.value);
                if (v !== p.requerimientoCliente) set("requerimientoCliente", v);
              }}
              spellCheck
              lang="es"
              placeholder={tipoCanon === "estructuras_metalicas" ? "Detalla especificaciones técnicas de la estructura, perfilería, accesos o plataformas requeridas..." : "Detalla la necesidad o solicitud específica del cliente..."}
              style={{ ...SI, minHeight: 100, resize: "vertical", lineHeight: 1.5 }}
            />
          </div>
        )}

        {/* 3. Detalle económico. Va antes de las fotos y la medicion: se
            pidio que los items queden a la mano, justo debajo del tipo de
            trabajo, sin tener que bajar por las fotos y el mapa. */}
        <div style={{marginBottom:18}}>
          {/* Titulo y botones juntos a la izquierda: en la esquina derecha los
              botones quedaban lejos del titulo y se veian perdidos. Mismo
              estilo y orden de uso: catalogo, mediciones, ortografia. */}
          <div style={{marginBottom:12}}>
            <TituloPaso numero={3} style={{ paddingTop: 16, borderTop: "1px solid var(--border, #eaecf0)", marginBottom: 10 }}>{prefijoPaso}Detalle económico</TituloPaso>
            <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",justifyContent:"flex-start"}}>
              <Button
                variante="secondary"
                tam="sm"
                icono={showDB ? "cerrar" : "lista"}
                aria-pressed={showDB}
                onClick={()=>setShowDB(!showDB)}
                title="Muestra los servicios del catálogo para agregarlos con un clic"
              >
                {showDB ? "Cerrar catálogo" : "Catálogo"}
              </Button>
              <Button
                variante="secondary"
                tam="sm"
                icono="ubicacion"
                onClick={jalarMediciones}
                // Sin tramos medidos queda atenuado: antes se veia igual y al
                // tocarlo solo salia un aviso de que no habia nada que jalar.
                disabled={tramosMedidos.length === 0}
                title={tramosMedidos.length
                  ? "Agrega al detalle una línea por cada tramo medido en el mapa, con el precio del catálogo"
                  : "Primero mide sobre el mapa: aquí se activa cuando haya tramos medidos"}
              >
                Jalar mediciones
              </Button>
              {p.items.length > 0 && (
                <Button
                  variante="secondary"
                  tam="sm"
                  icono="lapiz"
                  title="Corrige automáticamente la ortografía y tildes de todas las descripciones de los ítems de esta propuesta"
                  onClick={() => {
                    setItems(prev => prev.map(item => ({
                      ...item,
                      desc: corregirOrtografiaLocal(item.desc || "").toUpperCase(),
                    })));
                  }}
                >
                  Corregir ortografía
                </Button>
              )}
            </div>
          </div>

          {showDB&&(
            <div style={{
              background:"var(--surface-subtle, #f5f5f7)",
              borderRadius: 14,
              padding: 16,
              marginBottom: 16,
              border:"1px solid var(--border, rgba(0,0,0,0.08))",
              boxShadow: "0 4px 16px -2px rgba(0,0,0,0.04)",
              animation: "fadeIn 0.2s ease",
            }}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                <span style={{fontSize:11.5,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em",color:"var(--text-subtle, #86868b)"}}>
                  Catálogo Rápido · 1 Clic para Insertar
                </span>
                <span style={{fontSize:11,color:"var(--text-muted, #6e6e73)"}}>
                  {dbCat >= 0 ? `Categoría ${dbCat + 1} de ${catalogo.length}` : `${catalogo.length} categorías`}
                </span>
              </div>

              <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:14}}>
                {catalogo.map((cat, i) => {
                  const esActivo = dbCat === i;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setDbCat(i);
                        const tipoCoincidente = tiposTrabajo.find(
                          (t) =>
                            t.catIndex === i ||
                            tipoCotizacionCanonico(t.id) === tipoCotizacionCanonico(cat.categoria)
                        );
                        // Mirar otra categoria del catalogo para sacar un item no
                        // cambia el tipo si la propuesta esta en «Ninguno» o es camionera.
                        if (tipoCoincidente && tipoCanon !== TIPO_MANUAL && tipoCanon !== TIPO_CAMIONERA) {
                          // Explorar otra categoria del catalogo para agregar un item auxiliar no cambia el tipo de sistema.
                          void tipoCoincidente;
                        }
                      }}
                      style={{
                        background: esActivo ? "var(--text-main, #1d1d1f)" : "var(--surface, #ffffff)",
                        color: esActivo ? "#ffffff" : "var(--text-muted, #6e6e73)",
                        border: esActivo ? "1px solid var(--text-main, #1d1d1f)" : "1px solid var(--border, rgba(0,0,0,0.1))",
                        borderRadius: 8,
                        fontSize: 11.5,
                        fontWeight: esActivo ? 700 : 500,
                        padding: "5px 12px",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                      }}
                    >
                      {cat.categoria}
                    </button>
                  );
                })}
              </div>

              {!categoria && (
                <div style={{fontSize:12.5,color:"var(--text-muted, #6e6e73)",padding:"10px 2px",lineHeight:1.5}}>
                  {tipoCanon === TIPO_MANUAL
                    ? "La propuesta está en «Ninguno»: elige una categoría para tomar ítems, o escríbelos a mano abajo."
                    : `«${labelTipoActual}» todavía no tiene ítems en el catálogo. Agrégalos en Catálogo o escríbelos a mano abajo.`}
                </div>
              )}
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill, minmax(280px, 1fr))",gap:8}}>
                {(categoria?.items||[]).map((it,i)=>(
                  <div
                    key={i}
                    style={{
                      background:"var(--surface, #ffffff)",
                      border:"1px solid var(--border, rgba(0,0,0,0.08))",
                      borderRadius: 10,
                      padding:"10px 12px",
                      display:"flex",
                      justifyContent:"space-between",
                      alignItems:"center",
                      gap:10,
                      transition: "border-color 0.15s ease",
                    }}
                  >
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:12,fontWeight:600,color:"var(--text-main, #1d1d1f)",marginBottom:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.desc}</div>
                      <div style={{fontSize:11,color:"var(--text-muted, #86868b)",fontVariantNumeric:"tabular-nums"}}>{it.unit} · {fmt(it.vu)}</div>
                    </div>
                    <button
                      type="button"
                      title="Insertar en la cotización"
                      onClick={()=>{setItems(prev=>[...prev,{id:siguienteId(prev),desc:it.desc,cant:1,unit:it.unit,vu:it.vu}]);}}
                      style={{
                        background: "#0071e3",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: 7,
                        padding: "5px 10px",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                        flexShrink: 0,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 3,
                      }}
                    >
                      + Añadir
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tabla de ítems con Data-Grid corporativo */}
          {/* En el telefono la tabla no cabia: se desarmaba en una sola columna
              con la descripcion cortada. Alli cada item es una tarjeta: la
              descripcion completa arriba y debajo cantidad, unidad y valor,
              cada uno con su rotulo porque ya no hay encabezado de columnas. */}
          <div className={isMobile ? undefined : "tabla-items"} style={{ border: "1px solid var(--border, #eaecf0)", borderRadius: 12, overflow: "hidden", marginBottom: 12, background: "var(--surface, #ffffff)" }}>
            {!isMobile && (
            <div style={{ display: "grid", gridTemplateColumns: "3fr 0.65fr 0.75fr 1.1fr 1.1fr 32px", background: "var(--surface-subtle, #f8fafc)", color: "var(--text-muted, #475467)", fontSize: 11, fontWeight: 700, textTransform: "uppercase", padding: "10px 12px", letterSpacing: ".05em", borderBottom: "1px solid var(--border, #eaecf0)" }}>
              <span>Descripción</span><span>Cant.</span><span>Unidad</span><span>Valor unit.</span><span style={{ textAlign: "right" }}>Subtotal</span><span />
            </div>
            )}
            {p.items.map((it, idx) => {
              const Descripcion = isMobile ? "textarea" : "input";
              const desc = (
                <Descripcion
                  rows={isMobile ? 2 : undefined}
                  value={it.desc}
                  onChange={e => setItems(prev => prev.map(item => item.id === it.id ? { ...item, desc: e.target.value.toUpperCase() } : item))}
                  onPaste={e => {
                    const textoPegado = e.clipboardData?.getData("text");
                    if (textoPegado) {
                      e.preventDefault();
                      const corregido = corregirOrtografiaLocal(textoPegado).toUpperCase();
                      const input = e.target;
                      const start = input.selectionStart ?? 0;
                      const end = input.selectionEnd ?? 0;
                      const actual = input.value || "";
                      const nuevo = actual.slice(0, start) + corregido + actual.slice(end);
                      const finalCorregido = corregirOrtografiaLocal(nuevo).toUpperCase();
                      setItems(prev => prev.map(item => item.id === it.id ? { ...item, desc: finalCorregido } : item));
                    }
                  }}
                  onBlur={e => {
                    const auto = corregirOrtografiaLocal(e.target.value).toUpperCase();
                    if (auto !== it.desc) {
                      setItems(prev => prev.map(item => item.id === it.id ? { ...item, desc: auto } : item));
                    }
                  }}
                  placeholder="DESCRIPCIÓN DEL ÍTEM"
                  title="Descripción del ítem (se corrige ortografía y tildes automáticamente)"
                  style={{ ...SI, fontSize: 12, padding: "5px 8px", textTransform: "uppercase",
                    ...(isMobile ? { resize: "vertical", lineHeight: 1.35, fontFamily: "inherit" } : {}) }}
                />
              );
              const cant = (
                <input
                  type="number"
                  min="0"
                  value={it.cant}
                  onChange={e => setItems(prev => prev.map(item => item.id === it.id ? { ...item, cant: Math.max(0, parseFloat(e.target.value) || 0) } : item))}
                  style={{ ...SI, fontSize: 12, padding: "5px 8px", textAlign: "center" }}
                />
              );
              const unidad = (
                <input
                  value={it.unit}
                  onChange={e => setItems(prev => prev.map(item => item.id === it.id ? { ...item, unit: e.target.value.toUpperCase() } : item))}
                  onBlur={e => {
                    const u = e.target.value.trim().toUpperCase();
                    const unNorm = u === "UN" || u === "UNIDAD" || u === "UNIDADES" ? "UND" : u === "METRO" || u === "METROS" ? "ML" : u;
                    if (unNorm !== it.unit) {
                      setItems(prev => prev.map(item => item.id === it.id ? { ...item, unit: unNorm } : item));
                    }
                  }}
                  placeholder="UN"
                  style={{ ...SI, fontSize: 12, padding: "5px 8px", textAlign: "center", textTransform: "uppercase" }}
                />
              );
              const valor = (
                <input
                  type="text"
                  inputMode="numeric"
                  value={Number(it.vu) ? Number(it.vu).toLocaleString("es-CO") : ""}
                  onChange={e => {
                    const digitos = e.target.value.replace(/\D/g, "");
                    const valor = digitos ? parseInt(digitos, 10) : 0;
                    setItems(prev => prev.map(item => item.id === it.id ? { ...item, vu: valor } : item));
                  }}
                  placeholder="0"
                  style={{ ...SI, fontSize: 12, padding: "5px 8px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}
                />
              );
              const subtotal = (
                <div style={{ textAlign: "right", fontSize: 12.5, fontWeight: 700, color: "var(--text-main, #101828)", paddingRight: 6, fontVariantNumeric: "tabular-nums" }}>
                  {fmt(it.cant * it.vu)}
                </div>
              );
              const quitar = (
                <button
                  type="button"
                  title="Quitar ítem"
                  onClick={() => setItems(prev => prev.filter(item => item.id !== it.id))}
                  style={{ background: "transparent", border: "none", color: "#98a2b3", cursor: "pointer", fontSize: 16, padding: 2, lineHeight: 1, borderRadius: 6 }}
                  onMouseEnter={e => { e.currentTarget.style.color = "#d92d20"; }}
                  onMouseLeave={e => { e.currentTarget.style.color = "#98a2b3"; }}
                >×</button>
              );
              const fondo = idx % 2 === 0 ? "var(--surface, #ffffff)" : "var(--surface-subtle, #fafbfd)";
              if (isMobile) {
                const rotulo = { display: "flex", flexDirection: "column", gap: 3, fontSize: 10.5, fontWeight: 700,
                  color: "var(--text-muted, #475467)", textTransform: "uppercase", letterSpacing: ".04em", minWidth: 0 };
                return (
                  <div key={it.id} style={{ display: "flex", flexDirection: "column", gap: 8, padding: "10px 12px",
                    background: fondo, borderTop: idx ? "1px solid var(--border, #f2f4f7)" : "none" }}>
                    {desc}
                    <div className="no-collapse-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0, .8fr) minmax(0, .8fr) minmax(0, 1.4fr)", gap: 6 }}>
                      <label style={rotulo}>Cant.{cant}</label>
                      <label style={rotulo}>Unidad{unidad}</label>
                      <label style={rotulo}>Valor unit.{valor}</label>
                    </div>
                    <div data-no-wrap style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ fontSize: 11, color: "var(--text-muted, #475467)" }}>Subtotal</span>
                      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>{subtotal}{quitar}</span>
                    </div>
                  </div>
                );
              }
              return (
                <div key={it.id} style={{ display: "grid", gridTemplateColumns: "3fr 0.65fr 0.75fr 1.1fr 1.1fr 32px", alignItems: "center", padding: "6px 10px", background: fondo, borderTop: "1px solid var(--border, #f2f4f7)" }}>
                  {desc}{cant}{unidad}{valor}{subtotal}{quitar}
                </div>
              );
            })}
            {p.items.length === 0 && (
              <div style={{ padding: "22px 14px", textAlign: "center", fontSize: 12.5, color: "var(--text-subtle, #98a2b3)" }}>
                Sin ítems en esta propuesta — agrega ítems desde el catálogo o agrega una línea manual abajo.
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => { setItems(prev => [...prev, { id: siguienteId(prev), desc: "", cant: 1, unit: "ML", vu: 0 }]); }}
            style={{ ...B("var(--surface-subtle, #f8fafc)", "var(--text-main, #101828)"), border: "1px dashed var(--border, #cbd5e1)", width: "100%", justifyContent: "center", fontSize: 12.5 }}
          >
            + Agregar ítem manual
          </button>
        </div>

        {/* Paso 4: fotos y medicion. Los rotulos y sus botones van a la
            izquierda, juntos, como en el resto del editor. */}
        <TituloPaso numero={4}style={{ paddingTop: 16, borderTop: "1px solid var(--border, #eaecf0)" }}>{prefijoPaso}Fotos y medición</TituloPaso>
        <div style={{marginBottom:18}}>
          <div style={{display:"flex",justifyContent:"flex-start",alignItems:"center",marginBottom:10,gap:12,flexWrap:"wrap"}}>
            <span style={{fontSize:12,fontWeight:600,color:"var(--text-main, #1a1a2e)"}}>Fotos de la propuesta</span>
            <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
              {fotoDefaultDeTipo("puntos_anclaje") && tipoCanon === "puntos_anclaje" && !fotos.some(isFotoPuntoAnclajeDefault) && (
                <button
                  type="button"
                  title="Adjuntar la foto oficial de punto de anclaje certificado a esta propuesta"
                  onClick={() => {
                    setFotos(prev => fotosParaTipo(prev, "puntos_anclaje"));
                  }}
                  style={{
                    background: "#FFFAEB",
                    color: "#B54708",
                    border: "1px solid rgba(181, 71, 8, 0.3)",
                    borderRadius: 6,
                    padding: "3px 8px",
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <span>📷</span>
                  <span>+ Foto oficial punto de anclaje</span>
                </button>
              )}
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill, minmax(280px, 1fr))",gap:12}}>
            {fotos.map((f, i) => (
              <div
                key={f.id}
                style={{
                  borderRadius: 10,
                  overflow: "hidden",
                  border: "1px solid var(--border, #e2e8f0)",
                  background: "var(--surface, #ffffff)",
                  display: "flex",
                  flexDirection: "column",
                  position: "relative",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
                }}
              >
                {/* Visualizador de la foto adaptable, sin barras negras oscuras y con clic para pantalla completa */}
                <div
                  onClick={() => {
                    setFotoModal({ id: f.id, src: f.src, label: f.label, index: i });
                    setZoomModal(false);
                  }}
                  title="Clic para ver en pantalla completa a máxima resolución"
                  style={{
                    position: "relative",
                    background: "var(--surface-subtle, #f8fafc)",
                    height: 240,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                    cursor: "zoom-in",
                    borderBottom: "1px solid var(--border, #eaecf0)",
                  }}
                >
                  <img
                    src={f.src}
                    alt={f.label || `Foto ${i + 1}`}
                    style={{
                      maxWidth: "100%",
                      maxHeight: "100%",
                      objectFit: "contain",
                      display: "block",
                      opacity: rotandoId === f.id ? 0.4 : 1,
                      transition: "opacity 0.2s ease",
                    }}
                  />

                  {/* Número de foto */}
                  <span
                    style={{
                      position: "absolute",
                      top: 8,
                      left: 8,
                      background: "rgba(15, 23, 42, 0.75)",
                      color: "#fff",
                      fontSize: 10.5,
                      fontWeight: 700,
                      padding: "3px 8px",
                      borderRadius: 5,
                      backdropFilter: "blur(4px)",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                    }}
                  >
                    Foto {i + 1}
                  </span>

                  {/* Botón de rotación 90° rápido */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      rotarFoto(f.id);
                    }}
                    disabled={rotandoId === f.id}
                    title="Rotar 90° en sentido horario (alinea la orientación real de la foto para el PDF)"
                    style={{
                      position: "absolute",
                      top: 8,
                      right: 8,
                      background: "rgba(15, 23, 42, 0.8)",
                      color: "#fff",
                      border: "1px solid rgba(255, 255, 255, 0.2)",
                      borderRadius: 6,
                      padding: "4px 8px",
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: rotandoId === f.id ? "wait" : "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
                      zIndex: 2,
                    }}
                  >
                    <span>{rotandoId === f.id ? "⏳" : "🔄"}</span>
                    <span style={{ fontSize: 10 }}>Rotar 90°</span>
                  </button>

                  {/* Indicador de clic para ampliar */}
                  <div
                    style={{
                      position: "absolute",
                      bottom: 8,
                      right: 8,
                      background: "rgba(15, 23, 42, 0.75)",
                      color: "#fff",
                      fontSize: 10.5,
                      fontWeight: 600,
                      padding: "3px 8px",
                      borderRadius: 5,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      boxShadow: "0 1px 4px rgba(0,0,0,0.2)",
                      pointerEvents: "none",
                    }}
                  >
                    <span>Ver completa</span>
                  </div>
                </div>

                {/* Barra inferior con reordenamiento, pie de foto y eliminar */}
                <div style={{ padding: "8px 10px", display: "flex", gap: 6, alignItems: "center", background: "var(--surface, #fff)" }}>
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => moverFoto(i, -1)}
                    title="Mover foto a la izquierda"
                    style={{
                      background: "var(--surface-subtle, #f1f5f9)",
                      border: "1px solid var(--border, #cbd5e1)",
                      color: i === 0 ? "#cbd5e1" : "#475569",
                      borderRadius: 5,
                      width: 24,
                      height: 24,
                      cursor: i === 0 ? "default" : "pointer",
                      fontSize: 11,
                      padding: 0,
                      lineHeight: 1,
                    }}
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    disabled={i === fotos.length - 1}
                    onClick={() => moverFoto(i, 1)}
                    title="Mover foto a la derecha"
                    style={{
                      background: "var(--surface-subtle, #f1f5f9)",
                      border: "1px solid var(--border, #cbd5e1)",
                      color: i === fotos.length - 1 ? "#cbd5e1" : "#475569",
                      borderRadius: 5,
                      width: 24,
                      height: 24,
                      cursor: i === fotos.length - 1 ? "default" : "pointer",
                      fontSize: 11,
                      padding: 0,
                      lineHeight: 1,
                    }}
                  >
                    ▶
                  </button>

                  <input
                    value={f.label || ""}
                    onChange={(e) =>
                      setFotos((prev) =>
                        prev.map((item) => (item.id === f.id ? { ...item, label: e.target.value } : item))
                      )
                    }
                    placeholder={`Pie de foto ${i + 1} (ej. Cubierta Norte)`}
                    style={{ ...SI, fontSize: 11.5, padding: "4px 7px", flex: 1 }}
                  />

                  <button
                    type="button"
                    onClick={() => setFotos((prev) => prev.filter((item) => item.id !== f.id))}
                    title="Eliminar foto"
                    style={{
                      background: "#fee2e2",
                      border: "none",
                      color: "#ef4444",
                      borderRadius: 6,
                      width: 24,
                      height: 24,
                      cursor: "pointer",
                      fontSize: 14,
                      flexShrink: 0,
                      lineHeight: 1,
                    }}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
            {/* Tambien se puede arrastrar o pegar la foto aqui: en algunos
                Mac el selector deja «Cargar» en gris aunque haya una foto escogida. */}
            <ZonaArchivos
              onClick={() => fotosRef.current?.click()}
              alRecibir={agregarArchivosFoto}
              title="Haz clic para escoger fotos, o arrástralas aquí desde el Finder o el Explorador"
              estiloArrastrando={{ background: "#ffe8d6" }}
              style={{
                border: "2px dashed #f47c20",
                borderRadius: 10,
                height: 240,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                background: "var(--c-acento-suave, #fff8f3)",
                color: "#f47c20",
                fontWeight: 600,
                gap: 8,
                transition: "all 0.15s ease",
              }}
            >
              {(arrastrando) => (
                <>
                  <span style={{ fontSize: 28, lineHeight: 1 }}>+</span>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{arrastrando ? "Suelta la foto aquí" : "Agregar foto"}</span>
                  <span style={{ fontSize: 11, color: "var(--text-muted, #94a3b8)", fontWeight: 500, textAlign: "center", padding: "0 10px" }}>
                    Haz clic o arrastra la foto aquí · JPG, PNG, WEBP
                  </span>
                </>
              )}
            </ZonaArchivos>
          </div>
          {/* Carga de fotos con alta resolución optimizada para documentos y fotos de obra */}
          <input ref={fotosRef} type="file" accept="image/*" multiple style={{display:"none"}} onChange={(e)=>{
            const archivos=Array.from(e.target.files||[]);
            e.target.value="";
            agregarArchivosFoto(archivos);
          }}/>
        </div>

        <div style={{marginBottom:18}}>
          {/* El boton de activar era una pildora gris en la esquina derecha y
              se pasaba por alto. Ahora, sin medicion, el centro de la seccion
              es una tarjeta grande para empezar; con medicion, el titulo
              muestra el estado y desactivar queda como un enlace discreto. */}
          <div style={{display:"flex",justifyContent:"flex-start",alignItems:"center",marginBottom:10,gap:12,flexWrap:"wrap"}}>
            <span style={{display:"inline-flex",alignItems:"center",gap:8,flexWrap:"wrap",fontSize:12,fontWeight:600,color:"var(--text-main, #1a1a2e)"}}>
              Medición sobre foto satelital
              {medicionActiva && (
                <span style={{fontSize:11,fontWeight:600,background:"#ECFDF3",color:"#027A48",border:"1px solid rgba(2, 122, 72, 0.2)",borderRadius:999,padding:"2px 9px"}}>
                  {resumenMedicion}
                </span>
              )}
            </span>
            {medicionActiva && (
              <button
                type="button"
                onClick={async () => {
                  if (autoMapImg && (await confirmar("¿Quitar también la foto satelital de la cotización?\n\nAsí no aparecerá en el PDF."))) {
                    onChange({ medicionAutomatica: false, mapImg: null });
                    return;
                  }
                  set("medicionAutomatica", false);
                }}
                title="Quita el mapa de esta propuesta. Los tramos medidos se conservan si la vuelves a activar."
                style={{background:"none",border:"none",padding:"4px 2px",fontSize:12,fontWeight:600,color:"var(--text-muted, #64748b)",cursor:"pointer",fontFamily:"inherit"}}
              >
                × Quitar medición
              </button>
            )}
          </div>

          {/* Tarjeta de imagen satelital guardada con opción directa para quitarla */}
          {autoMapImg && (
            <div style={{
              background: "var(--surface-subtle, #f8fafc)",
              border: "1px solid var(--border, #e2e8f0)",
              borderRadius: 10,
              padding: "10px 14px",
              marginBottom: 12,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <img
                  src={autoMapImg}
                  alt="Medición satelital"
                  style={{
                    width: 76,
                    height: 54,
                    objectFit: "cover",
                    borderRadius: 6,
                    border: "1px solid #cbd5e1",
                  }}
                />
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-main, #0f172a)", display: "flex", alignItems: "center", gap: 6 }}>
                    <span>Foto satelital adjunta</span>
                    <span style={{ fontSize: 10.5, fontWeight: 700, background: "#ecfdf5", color: "#047857", padding: "1px 6px", borderRadius: 4, border: "1px solid #a7f3d0" }}>
                      En el PDF
                    </span>
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={()=>setFotos((prev)=>[...prev,{id:Date.now()+Math.random(),src:autoMapImg,label:"Mapa satelital"}])}
                  title="Agrega esta imagen también a las fotos de la propuesta"
                  style={{
                    background: "#FFFAEB",
                    color: "#B54708",
                    border: "1px solid rgba(181, 71, 8, 0.25)",
                    borderRadius: 8,
                    fontSize: 11.5,
                    fontWeight: 600,
                    padding: "6px 14px",
                    cursor: "pointer",
                  }}
                >
                  Agregar mapa como foto
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (await confirmar("¿Quitar la imagen satelital de esta propuesta?\n\nYa no se imprimirá en el PDF ni en la cotización.")) {
                      onChange({ mapImg: null });
                    }
                  }}
                  style={{
                    background: "#fee2e2",
                    color: "#b42318",
                    border: "1px solid #fecdca",
                    borderRadius: 8,
                    fontSize: 11.5,
                    fontWeight: 700,
                    padding: "6px 14px",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span>🗑️</span>
                  <span>Quitar imagen satelital</span>
                </button>
              </div>
            </div>
          )}
          {medicionActiva && !mapaHabilitado ? (
            <div style={{background:"var(--surface-subtle, #f8fafc)",border:"1px dashed var(--border, #cbd5e1)",borderRadius:12,padding:"18px 16px",fontSize:12,color:"var(--text-muted, #64748b)",textAlign:"center"}}>
              Esta propuesta tiene medición activada.{" "}
              <button
                type="button"
                onClick={onPedirMapa}
                style={{
                  background: "var(--surface-subtle, #f2f4f7)",
                  color: "var(--text-main, #101828)",
                  border: "1px solid var(--border, #eaecf0)",
                  borderRadius: 8,
                  fontSize: 11.5,
                  fontWeight: 600,
                  padding: "4px 12px",
                  marginLeft: 6,
                  cursor: "pointer",
                }}
              >
                Abrir su mapa
              </button>            </div>
          ) : medicionActiva ? (
            <div style={{background:"var(--surface-subtle, #f8fafc)",border:"1px solid var(--border, #e2e8f0)",borderRadius:12,padding:14}}>
              {/* Con tramos, la vista guardada es el encuadre de la imagen y
                  moverse por el mapa no la cambia. Sin tramos, se recuerda
                  donde quedo el mapa para volver ahi al reabrir. */}
              <MedidorMapa
                queryValue={cl.coords||`${cl.obra||""} ${cl.ciudad||""}`.trim()}
                onQueryChange={(value)=>setCl({...cl,coords:value})}
                measurements={p.geoMediciones}
                onChange={(v)=>guardarConMapa({geoMediciones:v}, v)}
                mapView={p.geoMapView}
                onMapViewChange={(v)=>{ if (!(p.geoMediciones || []).length) onChange({ geoMapView: v }); }}
              />
            </div>
          ) : (
            // Toda la tarjeta es el boton: se toca en cualquier parte.
            <button
              type="button"
              onClick={() => set("medicionAutomatica", true)}
              style={{
                width: "100%", display: "flex", alignItems: "flex-start", gap: 16, flexWrap: "wrap",
                textAlign: "left", fontFamily: "inherit", cursor: "pointer",
                background: "var(--surface, #ffffff)", border: "1.5px solid #142840", borderRadius: 14,
                padding: "16px 18px", color: "var(--text-main, #101828)",
              }}
            >
              <span style={{width:48,height:48,borderRadius:12,background:"#142840",color:"#ffffff",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                <Icono nombre="ubicacion" size={24} />
              </span>
              {/* El boton va debajo del texto, a la izquierda: en la esquina
                  derecha se veia perdido, lejos de lo que explica. */}
              <span style={{flex:"1 1 220px",minWidth:0}}>
                <span style={{display:"block",fontSize:14.5,fontWeight:700}}>Mide la cubierta sobre la foto de Google</span>
                <span style={{display:"block",fontSize:12.5,lineHeight:1.5,color:"var(--text-muted, #64748b)",marginTop:2}}>
                  Busca la dirección, marca un clic por esquina y los metros pasan a la cotización con «Jalar mediciones».
                </span>
                <span style={{display:"inline-block",marginTop:10,background:"#142840",color:"#ffffff",borderRadius:999,padding:"9px 20px",fontSize:13.5,fontWeight:600,whiteSpace:"nowrap"}}>
                  Empezar a medir
                </span>
              </span>
            </button>
          )}
        </div>

        <div style={{marginBottom:18}}>
          {/* Paso 5: total y condiciones (regimen, totales, forma de pago...). */}
          <TituloPaso numero={5} style={{ paddingTop: 16, borderTop: "1px solid var(--border, #eaecf0)" }}>{prefijoPaso}Total y condiciones</TituloPaso>

          {/* Selector de Régimen AIU / IVA Pleno */}
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 14,
            padding: "12px 16px",
            background: "var(--surface-subtle, #f8fafc)",
            border: "1px solid var(--border, #eaecf0)",
            borderRadius: 12,
          }}>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-main, #101828)", display: "flex", alignItems: "center", gap: 8 }}>
                <span>Régimen Tributario:</span>
                <span style={{
                  fontSize: 11,
                  padding: "2px 8px",
                  borderRadius: 6,
                  fontWeight: 600,
                  background: sinAiu ? "rgba(18, 183, 106, 0.12)" : "rgba(224, 52, 42, 0.08)",
                  color: sinAiu ? "#027a48" : "#E0342A",
                }}>
                  {sinAiu ? "IVA Pleno (19%)" : "Con AIU (IVA s/ Utilidad)"}
                </span>
              </div>
            </div>

            <div style={{ display: "inline-flex", background: "var(--surface, #ffffff)", border: "1px solid var(--border, #eaecf0)", borderRadius: 8, padding: 2 }}>
              <button
                type="button"
                onClick={() => set("sinAiu", false)}
                style={{
                  ...B(!sinAiu ? "#101828" : "transparent", !sinAiu ? "#ffffff" : "var(--text-muted, #667085)"),
                  border: "none",
                  fontSize: 11.5,
                  fontWeight: 600,
                  padding: "6px 14px",
                  borderRadius: 6,
                  cursor: "pointer",
                }}
              >
                Con AIU
              </button>
              <button
                type="button"
                onClick={() => set("sinAiu", true)}
                style={{
                  ...B(sinAiu ? "#027a48" : "transparent", sinAiu ? "#ffffff" : "var(--text-muted, #667085)"),
                  border: "none",
                  fontSize: 11.5,
                  fontWeight: 600,
                  padding: "6px 14px",
                  borderRadius: 6,
                  cursor: "pointer",
                }}
              >
                Sin AIU (IVA 19%)
              </button>
            </div>
          </div>

          {/* Tabla de totales con estética Apple Studio */}
          <div style={{
            border: "1px solid var(--border, rgba(0, 0, 0, 0.08))",
            borderRadius: 14,
            overflow: "hidden",
            background: "var(--surface, #ffffff)",
            boxShadow: "0 2px 8px -2px rgba(0,0,0,0.03)",
          }}>
            {(sinAiu
              ? [["Subtotal Costo Directo", sub], ["IVA Pleno (19%)", iva]]
              : [["Subtotal Costo Directo", sub], ["Utilidad (" + p.util + "%)", ut], ["IVA sobre Utilidad (19%)", iva]]
            ).map(([lbl, v]) => (
              <div key={lbl} style={{ display: "flex", justifyContent: "space-between", padding: "10px 18px", borderBottom: "1px solid var(--border, rgba(0,0,0,0.05))", fontSize: 13, color: "var(--text-muted, #6e6e73)" }}>
                <span>{lbl}</span><span style={{ fontWeight: 600, color: "var(--text-main, #1d1d1f)", fontVariantNumeric: "tabular-nums" }}>{v ? fmt(v) : "$ 0"}</span>
              </div>
            ))}
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "14px 18px",
              background: "var(--surface-subtle, #fbfbfd)",
              borderTop: "1px solid var(--border, rgba(0,0,0,0.08))",
            }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: "var(--text-main, #1d1d1f)", letterSpacing: ".02em" }}>VALOR TOTAL PROPUESTA</span>
              <span style={{ fontSize: 20, fontWeight: 800, color: "var(--text-main, #1d1d1f)", fontVariantNumeric: "tabular-nums" }}>{fmt(tot)}</span>
            </div>
          </div>

          {!sinAiu && (
            <div style={{marginTop:12,width:120}}>
              <LBL>Utilidad %</LBL><input type="number" min="0" value={p.util} onChange={e=>set("util", Math.max(0, Number(e.target.value) || 0))} style={SI}/>
            </div>
          )}

          {/* Panel confidencial solo para administradores: materiales, costo real y margen */}
          <PanelCosteoInterno
            propuesta={p}
            onChangePropuesta={onChange}
            cl={cl}
            tituloCotizacion={tituloCotizacion}
            saludoCotizacion={saludoCotizacion}
            observacionesCot={observacionesCot}
          />
        </div>

        {/* 5. Condiciones comerciales. Son datos de la propuesta, pero en el
            documento se imprimen en el cierre. */}
        <div style={{paddingTop:12,borderTop:"1px solid var(--border, #f1f5f9)",marginTop:4}}>
          <div style={{fontSize:11,fontWeight:700,color:"var(--text-main, #1a1a2e)",marginBottom:10}}>Condiciones comerciales</div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
          <div>
            <LBL>Forma de pago</LBL>
            <input
              value={p.formaPago}
              onChange={e=>set("formaPago", e.target.value)}
              onBlur={e=>{
                const auto = corregirOrtografiaLocal(e.target.value);
                if(auto !== e.target.value) set("formaPago", auto);
              }}
              style={SI}
            />
          </div>
          <div>
            <LBL>Tiempo de ejecución</LBL>
            <input
              value={p.tiempoEjec}
              onChange={e=>set("tiempoEjec", e.target.value)}
              onBlur={e=>{
                const auto = corregirOrtografiaLocal(e.target.value);
                if(auto !== e.target.value) set("tiempoEjec", auto);
              }}
              style={SI}
            />
          </div>
        </div>

        {/* 6. Esta cotización incluye */}
        <div style={{ marginTop: 14 }}>
          <div style={ROTULO_CON_BOTONES}>
            <LBL>Esta cotización incluye</LBL>
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => set("incluyeTexto", DEFAULT_COT_INCLUYE)}
                style={{
                  ...B("var(--surface-subtle, #f2f4f7)", "var(--text-muted, #475467)"),
                  border: "1px solid var(--border, #eaecf0)",
                  fontSize: 10.5,
                  padding: "4px 8px",
                  borderRadius: 6,
                  cursor: "pointer",
                }}
                title="Rellena con el texto estándar oficial de la empresa"
              >
                Texto estándar
              </button>
              <BotonCorregir valor={p.incluyeTexto !== undefined && p.incluyeTexto !== null ? p.incluyeTexto : DEFAULT_COT_INCLUYE} onChange={v => set("incluyeTexto", v)} compacto />
              <BotonDictado valor={p.incluyeTexto !== undefined && p.incluyeTexto !== null ? p.incluyeTexto : DEFAULT_COT_INCLUYE} onChange={v => set("incluyeTexto", v)} titulo="Dictar lo que incluye la cotización" compacto />
            </div>
          </div>
          <textarea
            value={p.incluyeTexto !== undefined && p.incluyeTexto !== null ? p.incluyeTexto : DEFAULT_COT_INCLUYE}
            onChange={(e) => set("incluyeTexto", e.target.value)}
            placeholder="Escribe cada elemento que incluye la cotización (un renglón por viñeta)..."
            spellCheck
            lang="es"
            rows={7}
            style={{
              ...SI,
              minHeight: 130,
              resize: "vertical",
              lineHeight: 1.6,
              fontSize: 12,
              fontFamily: "inherit",
              whiteSpace: "pre-wrap",
            }}
          />
        </div>

      {/* Modal / Lightbox de visualización de fotos en alta resolución nativa */}
      {fotoModal && (() => {
        const idxActual = fotos.findIndex((f) => f.id === fotoModal.id);
        const fotoActual = (idxActual >= 0 ? fotos[idxActual] : null) || fotoModal;
        const total = fotos.length;

        const irAnterior = (e) => {
          e.stopPropagation();
          if (idxActual > 0) {
            setFotoModal({ ...fotos[idxActual - 1], index: idxActual - 1 });
            setZoomModal(false);
          }
        };

        const irSiguiente = (e) => {
          e.stopPropagation();
          if (idxActual >= 0 && idxActual < total - 1) {
            setFotoModal({ ...fotos[idxActual + 1], index: idxActual + 1 });
            setZoomModal(false);
          }
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setFotoModal(null)}
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 999999,
              background: "rgba(15, 23, 42, 0.94)",
              backdropFilter: "blur(6px)",
              display: "flex",
              flexDirection: "column",
              userSelect: "none",
            }}
          >
            {/* Barra superior de control */}
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "12px 20px",
                background: "rgba(15, 23, 42, 0.85)",
                borderBottom: "1px solid rgba(255, 255, 255, 0.12)",
                gap: 12,
                flexWrap: "wrap",
                zIndex: 10,
              }}
            >
              {/* Información y pie de foto */}
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 200, flex: 1 }}>
                <span
                  style={{
                    background: "rgba(255, 255, 255, 0.15)",
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 700,
                    padding: "4px 10px",
                    borderRadius: 6,
                    letterSpacing: "0.02em",
                  }}
                >
                  Foto {(idxActual >= 0 ? idxActual : 0) + 1} de {total}
                </span>
                <span
                  style={{
                    color: "rgba(255, 255, 255, 0.9)",
                    fontSize: 13,
                    fontWeight: 500,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: 420,
                  }}
                  title={fotoActual.label || "Sin pie de foto"}
                >
                  {fotoActual.label ? `«${fotoActual.label}»` : "(Sin pie de foto asignado)"}
                </span>
              </div>

              {/* Botones de navegación (si hay más de 1 foto) */}
              {total > 1 && (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    type="button"
                    disabled={idxActual <= 0}
                    onClick={irAnterior}
                    style={{
                      background: idxActual <= 0 ? "rgba(255, 255, 255, 0.05)" : "rgba(255, 255, 255, 0.18)",
                      color: idxActual <= 0 ? "rgba(255, 255, 255, 0.3)" : "#fff",
                      border: "1px solid rgba(255, 255, 255, 0.2)",
                      borderRadius: 8,
                      padding: "6px 14px",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: idxActual <= 0 ? "default" : "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    ◀ Anterior
                  </button>
                  <button
                    type="button"
                    disabled={idxActual >= total - 1}
                    onClick={irSiguiente}
                    style={{
                      background: idxActual >= total - 1 ? "rgba(255, 255, 255, 0.05)" : "rgba(255, 255, 255, 0.18)",
                      color: idxActual >= total - 1 ? "rgba(255, 255, 255, 0.3)" : "#fff",
                      border: "1px solid rgba(255, 255, 255, 0.2)",
                      borderRadius: 8,
                      padding: "6px 14px",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: idxActual >= total - 1 ? "default" : "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    Siguiente ▶
                  </button>
                </div>
              )}

              {/* Acciones: Zoom 100%, Rotar, Cerrar */}
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setZoomModal((z) => !z)}
                  style={{
                    background: zoomModal ? "#f47c20" : "rgba(255, 255, 255, 0.18)",
                    color: "#fff",
                    border: "1px solid " + (zoomModal ? "#f47c20" : "rgba(255, 255, 255, 0.25)"),
                    borderRadius: 8,
                    padding: "6px 14px",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                  title={zoomModal ? "Ajustar imagen a la pantalla" : "Ver en tamaño real 100% sin reducción de resolución"}
                >
                  <span>{zoomModal ? "🔍" : "🔎"}</span>
                  <span>{zoomModal ? "Ajustar a pantalla" : "Tamaño real (100%)"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => rotarFoto(fotoActual.id)}
                  disabled={rotandoId === fotoActual.id}
                  style={{
                    background: "rgba(255, 255, 255, 0.18)",
                    color: "#fff",
                    border: "1px solid rgba(255, 255, 255, 0.25)",
                    borderRadius: 8,
                    padding: "6px 14px",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: rotandoId === fotoActual.id ? "wait" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                  title="Rotar foto 90° en sentido horario (actualiza también el documento)"
                >
                  <span>{rotandoId === fotoActual.id ? "⏳" : "🔄"}</span>
                  <span>Rotar 90°</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFotoModal(null)}
                  style={{
                    background: "#E0342A",
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    padding: "6px 16px",
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                  title="Cerrar visor"
                >
                  ✕ Cerrar
                </button>
              </div>
            </div>

            {/* Área de visualización central de la foto */}
            <div
              style={{
                flex: 1,
                display: "flex",
                alignItems: zoomModal ? "flex-start" : "center",
                justifyContent: zoomModal ? "flex-start" : "center",
                overflow: zoomModal ? "auto" : "hidden",
                padding: zoomModal ? 24 : 16,
                position: "relative",
              }}
            >
              <img
                src={fotoActual.src}
                alt={fotoActual.label || "Foto completa"}
                onClick={(e) => {
                  e.stopPropagation();
                  setZoomModal((z) => !z);
                }}
                style={{
                  maxWidth: zoomModal ? "none" : "96vw",
                  maxHeight: zoomModal ? "none" : "80vh",
                  width: zoomModal ? "auto" : undefined,
                  height: zoomModal ? "auto" : undefined,
                  objectFit: "contain",
                  borderRadius: 6,
                  boxShadow: "0 12px 48px rgba(0, 0, 0, 0.6)",
                  cursor: zoomModal ? "zoom-out" : "zoom-in",
                  transition: zoomModal ? "none" : "transform 0.15s ease",
                  display: "block",
                  margin: zoomModal ? "auto" : undefined,
                }}
                title={zoomModal ? "Clic para ajustar a pantalla" : "Clic para ver en tamaño real 100%"}
              />
            </div>

            {/* Barra inferior de ayuda */}
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                padding: "8px 16px",
                background: "rgba(15, 23, 42, 0.85)",
                borderTop: "1px solid rgba(255, 255, 255, 0.08)",
                fontSize: 11.5,
                color: "rgba(255, 255, 255, 0.7)",
                textAlign: "center",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 16,
                flexWrap: "wrap",
              }}
            >
              <span>💡 <strong>Tip:</strong> Haz clic sobre la foto para alternar entre verla completa o verla en su <strong>resolución original (100%)</strong> para inspeccionar letras, planos o detalles.</span>
              <span style={{ opacity: 0.6 }}>|</span>
              <span>Usa <strong>Rotar 90°</strong> si la foto se subió de lado o invertida.</span>
            </div>
          </div>
        );
      })()}

    </div>
  );
}
