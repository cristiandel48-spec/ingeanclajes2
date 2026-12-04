import Icono from "../../components/ui/Icono";
import { useMemo, useState, useEffect, useRef } from "react";
import { fmt, fmtD } from "../../lib/format";
import { normalizarMayusculas, normalizarRazonSocial } from "../../lib/normalizarEntrada";
import {
  seguimientoDe,
  colorSeguimiento,
  etiquetaSeguimiento,
  UMBRAL_POR_VENCER,
} from "../../lib/seguimientoCotizaciones";
import { getQuoteActiveProposal, getTipoCotizacionLabel, resolverTipoCotizacion, totalDeCotizacion } from "../../lib/cotizaciones";
import { TEXTOS_DOCUMENTO_DEFAULT } from "../../lib/cotizacionTextos";
import { useMediaQuery, useIsMobile } from "../../hooks/useMediaQuery";
import { ACCIONES_FIJAS, useCabeceraSincronizada, useTablaEstrecha } from "../../hooks/useTablaEstrecha";
import { BarraFija, CABECERA_FIJA, ConmutadorVista, EmptyState } from "../../components/ui";
import { DOS_RENGLONES } from "../../styles/designTokens";

const ORDENES = [
  {
    key: "recientes",
    label: "Más recientes",
    comparar: (a, b) =>
      enMilis(b.fecha) - enMilis(a.fecha) || String(b.id).localeCompare(String(a.id)),
  },
  {
    key: "antiguas",
    label: "Más antiguas",
    comparar: (a, b) => enMilis(a.fecha) - enMilis(b.fecha),
  },
  {
    key: "cliente",
    label: "Cliente A–Z",
    comparar: (a, b) =>
      String(a.cliente || "").localeCompare(String(b.cliente || ""), "es"),
  },
  {
    key: "numero",
    label: "Número",
    comparar: (a, b) =>
      String(a.numero || a.id).localeCompare(String(b.numero || b.id), "es", { numeric: true }),
  },
];

// Estados de la cotizacion antes de aprobarse: «Pendiente» es que aun no se
// le ha enviado al cliente; «Enviada», que ya la tiene y falta su respuesta.
const esAprobada = (c) => c.estado === "Aprobada" || Boolean(c.obraId);
const esEnviada = (c) => c.estado === "Enviada" && !esAprobada(c);
// «Rechazada»: el cliente dijo que no. Sale del seguimiento y de las pendientes.
const esRechazada = (c) => !esAprobada(c) && (c.estado === "Rechazada" || c.estado === "Anulada");
const esPendiente = (c) => !esAprobada(c) && !esRechazada(c) && c.estado !== "Borrador" && c.estado !== "Enviada";

function enMilis(fecha) {
  if (!fecha) return 0;
  const t = new Date(fecha).getTime();
  return Number.isNaN(t) ? 0 : t;
}

// Columnas de la tabla, las mismas para la cabecera y para cada fila. La de
// acciones tiene ancho fijo y cada boton su sitio: antes no cabian, se
// montaban sobre el estado y la ✕ de rechazar corria a los demas.
const COLUMNAS_TABLA = "84px minmax(140px, 1.8fr) minmax(130px, 1.5fr) 88px 112px 108px 358px";
const REJILLA_TABLA = {
  display: "grid",
  gridTemplateColumns: COLUMNAS_TABLA,
  columnGap: 12,
  alignItems: "center",
  padding: "10px 16px",
};
// Por debajo de este ancho las columnas ya no caben: la tabla se desliza de
// lado con las acciones pegadas a la derecha.
const ANCHO_MINIMO_TABLA = 1126;

// Botones de la fila, con el mismo aspecto que los de Informes.
const BOTON_FILA = {
  background: "transparent",
  color: "var(--text-main, #1d1d1f)",
  border: "1px solid var(--border, rgba(0,0,0,0.14))",
  borderRadius: 6,
  padding: "4px 8px",
  fontSize: 11,
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
};
const BOTON_ICONO = {
  ...BOTON_FILA,
  color: "var(--text-muted, #6e6e73)",
  padding: "3px 6px",
  lineHeight: 0,
};

export default function ListaCotizaciones({ cotizaciones = [], acciones = {} }) {
  const isMobile = useMediaQuery("(max-width: 768px)");
  const [refTabla, tablaEstrecha] = useTablaEstrecha(ANCHO_MINIMO_TABLA);
  const [refCabecera, alDeslizarTabla] = useCabeceraSincronizada();
  const [busqueda, setBusqueda] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState("Todas");
  const [tipoFiltro, setTipoFiltro] = useState("todos");
  const [obraFiltro, setObraFiltro] = useState("todas");
  const [seguimientoFiltro, setSeguimientoFiltro] = useState("todas");
  const [ordenActivo, setOrdenActivo] = useState("recientes");
  // Predeterminado en lista (tabla) en escritorio y tarjetas en móvil, persistiendo preferencia
  const [vista, setVista] = useState(() => {
    try {
      const guardada = localStorage.getItem("ingeanclajes_cotizaciones_vista");
      if (guardada) return guardada;
      if (typeof window !== "undefined" && window.innerWidth <= 768) return "tarjetas";
      return "tabla";
    } catch {
      return "tabla";
    }
  });

  const cambiarVista = (nuevaVista) => {
    setVista(nuevaVista);
    try {
      localStorage.setItem("ingeanclajes_cotizaciones_vista", nuevaVista);
    } catch {
      // Ignorar si localStorage no está disponible
    }
  };

  // Al tocar una cotizacion se abre su documento. Antes abria un panel lateral
  // con un resumen y los mismos botones; se quito porque repetia lo que ya
  // esta en la vista del documento y no tenia el estilo del resto.
  const abrirCotizacion = (c) => acciones?.ver?.(c);

  const campoBusquedaRef = useRef(null);

  // Atajo de teclado Cmd+K / Ctrl+K estilo Spotlight
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        campoBusquedaRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Lista de obras únicas para el filtro
  const obras = useMemo(() => {
    return [
      ...new Set(
        (cotizaciones || []).map((c) => String(c.obra || "").trim()).filter(Boolean)
      ),
    ].sort((a, b) => a.localeCompare(b, "es"));
  }, [cotizaciones]);

  // Lista de tipos de sistema presentes en las cotizaciones con su conteo
  const tiposDisponibles = useMemo(() => {
    const mapa = new Map();
    for (const c of cotizaciones || []) {
      const t = resolverTipoCotizacion(c);
      mapa.set(t, (mapa.get(t) || 0) + 1);
    }
    return [...mapa.entries()]
      .map(([id, count]) => ({ id, label: getTipoCotizacionLabel(id), count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "es"));
  }, [cotizaciones]);

  // Conteos para el Segmented Control
  const conteos = useMemo(() => {
    const lista = cotizaciones || [];
    return {
      todas: lista.length,
      pendientes: lista.filter(esPendiente).length,
      enviadas: lista.filter(esEnviada).length,
      aprobadas: lista.filter((c) => c.estado === "Aprobada" || Boolean(c.obraId)).length,
      borradores: lista.filter((c) => c.estado === "Borrador").length,
    };
  }, [cotizaciones]);

  // Filtrado y ordenamiento de las cotizaciones
  const filtradas = useMemo(() => {
    let res = [...(cotizaciones || [])];

    // 1. Filtro por estado
    if (estadoFiltro === "Pendientes") {
      res = res.filter(esPendiente);
    } else if (estadoFiltro === "Enviadas") {
      res = res.filter(esEnviada);
    } else if (estadoFiltro === "Aprobadas") {
      res = res.filter((c) => c.estado === "Aprobada" || Boolean(c.obraId));
    } else if (estadoFiltro === "Borrador") {
      res = res.filter((c) => c.estado === "Borrador");
    }

    // 2. Filtro por tipo de sistema
    if (tipoFiltro !== "todos") {
      res = res.filter((c) => resolverTipoCotizacion(c) === tipoFiltro);
    }

    // 2b. Filtro por obra
    if (obraFiltro !== "todas") {
      res = res.filter((c) => String(c.obra || "").trim() === obraFiltro);
    }

    // 3. Filtro por seguimiento
    if (seguimientoFiltro !== "todas") {
      res = res.filter((c) => {
        const { diasParaVencer } = seguimientoDe(c);
        if (diasParaVencer === null) return false;
        if (seguimientoFiltro === "vencidas") return diasParaVencer < 0;
        if (seguimientoFiltro === "llamar") return diasParaVencer <= UMBRAL_POR_VENCER;
        if (seguimientoFiltro === "alDia") return diasParaVencer > UMBRAL_POR_VENCER;
        return true;
      });
    }

    // 4. Búsqueda de texto (Spotlight: incluye también tipo de sistema y título de portada)
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase().trim();
      res = res.filter((c) => {
        const tipoLabel = getTipoCotizacionLabel(resolverTipoCotizacion(c));
        const tituloPortada = c?.textosDocumento?.tituloPortada || "";
        const texto = [c.numero, c.id, c.cliente, c.obra, c.ciudad, tipoLabel, tituloPortada]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return texto.includes(q);
      });
    }

    // 5. Ordenamiento
    const ordObj = ORDENES.find((o) => o.key === ordenActivo) || ORDENES[0];
    res.sort(ordObj.comparar);

    return res;
  }, [cotizaciones, estadoFiltro, tipoFiltro, obraFiltro, seguimientoFiltro, busqueda, ordenActivo]);

  return (
    <div
      style={{
        maxWidth: 1360,
        margin: "0 auto",
        width: "100%",
        boxSizing: "border-box",
        fontFamily: "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        WebkitFontSmoothing: "antialiased",
        MozOsxFontSmoothing: "grayscale",
        textRendering: "optimizeLegibility",
        position: "relative",
      }}
    >
      {/* ============================================================= */}
      {/* BARRA DE HERRAMIENTAS: Búsqueda, Filtros y Segmented Control  */}
      {/* Fija arriba al bajar por la lista.                            */}
      {/* ============================================================= */}
      <BarraFija>
      <div
        style={{
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          justifyContent: "space-between",
          alignItems: isMobile ? "stretch" : "center",
          gap: 14,
          marginBottom: 12,
          flexWrap: "wrap",
        }}
      >
        {/* Selector Segmentado de Estados (Estilo Apple macOS) */}
        <div
          style={{
            background: "var(--surface-subtle, #f5f5f7)",
            padding: 3,
            borderRadius: 12,
            display: "inline-flex",
            alignItems: "center",
            border: "none",
            overflowX: "auto",
            maxWidth: "100%",
          }}
        >
          <BotonSegmentado
            activo={estadoFiltro === "Todas"}
            onClick={() => setEstadoFiltro("Todas")}
            label={`Todas (${conteos.todas})`}
          />
          <BotonSegmentado
            activo={estadoFiltro === "Pendientes"}
            onClick={() => setEstadoFiltro("Pendientes")}
            label={`Pendientes (${conteos.pendientes})`}
          />
          <BotonSegmentado
            activo={estadoFiltro === "Enviadas"}
            onClick={() => setEstadoFiltro("Enviadas")}
            label={`Enviadas (${conteos.enviadas})`}
          />
          <BotonSegmentado
            activo={estadoFiltro === "Aprobadas"}
            onClick={() => setEstadoFiltro("Aprobadas")}
            label={`Aprobadas (${conteos.aprobadas})`}
          />
          <BotonSegmentado
            activo={estadoFiltro === "Borrador"}
            onClick={() => setEstadoFiltro("Borrador")}
            label={`Borrador (${conteos.borradores})`}
          />
        </div>

        {/* Buscador Spotlight y Conmutador de Vistas */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: isMobile ? "wrap" : "nowrap",
            width: isMobile ? "100%" : "auto",
          }}
        >
          {/* Input de Búsqueda estilo Spotlight */}
          <div
            style={{
              position: "relative",
              flex: isMobile ? "1 1 100%" : "0 0 280px",
            }}
          >
            <span
              style={{
                position: "absolute",
                left: 10,
                top: "50%",
                transform: "translateY(-50%)",
                fontSize: 13,
                color: "var(--text-subtle, #86868b)",
                pointerEvents: "none",
              }}
            >
              <Icono nombre="buscar" size={14} style={{ display: "inline-block", verticalAlign: "-2px", marginRight: 4 }} />
            </span>
            <input
              ref={campoBusquedaRef}
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por cliente, obra, tipo o N°..."
              style={{
                width: "100%",
                padding: "8px 36px 8px 32px",
                borderRadius: 10,
                border: "1px solid var(--border, rgba(0, 0, 0, 0.12))",
                background: "var(--surface, #ffffff)",
                color: "var(--text-main, #1d1d1f)",
                fontSize: 13,
                outline: "none",
                boxSizing: "border-box",
                transition: "all 0.15s ease",
              }}
            />
            {busqueda ? (
              <button
                type="button"
                onClick={() => setBusqueda("")}
                style={{
                  position: "absolute",
                  right: 8,
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--text-subtle, #86868b)",
                  fontSize: 14,
                  padding: 2,
                }}
              >
                ✕
              </button>
            ) : !isMobile ? (
              <span
                className="kbd-ctrl-k"
                data-kbd-shortcut="true"
                style={{
                  position: "absolute",
                  right: 8,
                  top: "50%",
                  transform: "translateY(-50%)",
                  fontSize: 11,
                  fontFamily: "'Inter', system-ui, sans-serif",
                  color: "var(--text-subtle, #86868b)",
                  background: "var(--surface-subtle, #f5f5f7)",
                  border: "none",
                  padding: "1px 4px",
                  borderRadius: 4,
                  pointerEvents: "none",
                }}
              >
                {typeof navigator !== "undefined" && navigator.platform?.toUpperCase().indexOf("MAC") >= 0 ? "⌘K" : "Ctrl K"}
              </span>
            ) : null}
          </div>

          {/* Conmutador Cuadrícula / Lista */}
          <ConmutadorVista valor={vista} onChange={cambiarVista} />
        </div>
      </div>

      {/* ============================================================= */}
      {/* FILTROS ADICIONALES PLEGABLES (Obra, Seguimiento, Orden)       */}
      {/* ============================================================= */}
      <div
        style={{
          display: "flex",
          gap: 12,
          alignItems: "center",
          flexWrap: "wrap",
          marginBottom: 10,
          fontSize: 12,
          color: "var(--text-muted, #6e6e73)",
        }}
      >
        <span style={{ fontWeight: 600 }}>Filtrar:</span>

        {/* Filtro por Tipo de Sistema */}
        <select
          value={tipoFiltro}
          onChange={(e) => setTipoFiltro(e.target.value)}
          style={{
            background: "var(--surface, #ffffff)",
            border: "1px solid var(--border, rgba(0, 0, 0, 0.1))",
            borderRadius: 8,
            padding: "5px 10px",
            fontSize: 12,
            fontWeight: tipoFiltro !== "todos" ? 700 : 400,
            color: "var(--text-main, #1d1d1f)",
            outline: "none",
            cursor: "pointer",
          }}
        >
          <option value="todos">Todos los tipos ({(cotizaciones || []).length})</option>
          {tiposDisponibles.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label} ({t.count})
            </option>
          ))}
        </select>

        {/* Filtro por Obra. Con ancho tope: la lista toma el ancho del
            nombre de obra mas largo y empujaba «Ordenar por» a otro
            renglon, dejando un hueco grande encima de la tabla. */}
        <select
          value={obraFiltro}
          onChange={(e) => setObraFiltro(e.target.value)}
          style={{
            width: 240,
            maxWidth: "100%",
            textOverflow: "ellipsis",
            background: "var(--surface, #ffffff)",
            border: "1px solid var(--border, rgba(0, 0, 0, 0.1))",
            borderRadius: 8,
            padding: "5px 10px",
            fontSize: 12,
            color: "var(--text-main, #1d1d1f)",
            outline: "none",
            cursor: "pointer",
          }}
        >
          <option value="todas">Todas las obras ({obras.length})</option>
          {obras.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>

        {/* Filtro por Seguimiento */}
        <select
          value={seguimientoFiltro}
          onChange={(e) => setSeguimientoFiltro(e.target.value)}
          style={{
            background: "var(--surface, #ffffff)",
            border: "1px solid var(--border, rgba(0, 0, 0, 0.1))",
            borderRadius: 8,
            padding: "5px 10px",
            fontSize: 12,
            color: "var(--text-main, #1d1d1f)",
            outline: "none",
            cursor: "pointer",
          }}
        >
          <option value="todas">Seguimiento: Todos</option>
          <option value="llamar">Por llamar (a punto o vencidas)</option>
          <option value="vencidas">Solo vencidas</option>
          <option value="alDia">Dentro del plazo</option>
        </select>

        {/* Ordenamiento */}
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontWeight: 600 }}>Ordenar por:</span>
          <select
            value={ordenActivo}
            onChange={(e) => setOrdenActivo(e.target.value)}
            style={{
              background: "var(--surface, #ffffff)",
              border: "1px solid var(--border, rgba(0, 0, 0, 0.1))",
              borderRadius: 8,
              padding: "5px 10px",
              fontSize: 12,
              color: "var(--text-main, #1d1d1f)",
              outline: "none",
              cursor: "pointer",
            }}
          >
            {ORDENES.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      </BarraFija>

      {/* ============================================================= */}
      {/* RESULTADOS / LISTA O CUADRÍCULA                               */}
      {/* ============================================================= */}
      {filtradas.length === 0 ? (
        <div style={{ background: "var(--surface)", borderRadius: 18 }}>
          <EmptyState
            icono="documento"
            titulo="No se encontraron cotizaciones"
            texto="Prueba ajustando los términos de búsqueda o los filtros seleccionados."
          />
        </div>
      ) : vista === "tarjetas" ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isMobile
              ? "1fr"
              : "repeat(auto-fill, minmax(360px, 1fr))",
            gap: 16,
          }}
        >
          {filtradas.map((c) => (
            <TarjetaCotizacionApple
              key={c.id}
              cotizacion={c}
              acciones={acciones}
              onInspeccionar={() => abrirCotizacion(c)}
            />
          ))}
        </div>
      ) : (
        <div
          ref={refTabla}
          style={{
            background: "var(--surface, #ffffff)",
            borderRadius: 16,
            border: "none",
            // clip y no hidden: hidden no deja pegar los titulos al bajar.
            overflow: "clip",
            boxShadow: "none",
          }}
        >
          {/* Los titulos van aparte de las filas y siempre pegados arriba al
              bajar. Si la tabla no cabe y se desliza de lado, los titulos se
              corren junto con ella: dentro del mismo contenedor deslizable no
              podian quedarse pegados arriba y se perdian al bajar. */}
          <div style={{ ...CABECERA_FIJA, background: "var(--surface-subtle, #fbfbfd)" }}>
            <div ref={refCabecera} style={{ overflowX: "hidden" }}>
              <div
                className="no-collapse-grid"
                style={{
                  ...REJILLA_TABLA,
                  minWidth: tablaEstrecha ? ANCHO_MINIMO_TABLA : 0,
                  background: "var(--surface-subtle, #fbfbfd)",
                  borderBottom: "1px solid var(--border, rgba(0,0,0,0.08))",
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  color: "var(--text-subtle, #667085)",
                }}
              >
                <span>Folio</span>
                <span>Cliente</span>
                <span>Obra / Proyecto</span>
                <span>Fecha</span>
                <span style={{ textAlign: "right" }}>Total COP</span>
                <span style={{ textAlign: "center" }}>Estado</span>
                <span style={{ textAlign: "right", ...(tablaEstrecha ? { ...ACCIONES_FIJAS, display: "flex", justifyContent: "flex-end" } : {}) }}>Acciones</span>
              </div>
            </div>
          </div>

          <div onScroll={alDeslizarTabla} style={{ overflowX: tablaEstrecha ? "auto" : "visible", width: "100%" }}>
            <div style={{ minWidth: tablaEstrecha ? ANCHO_MINIMO_TABLA : 0, display: "flex", flexDirection: "column" }}>
              {filtradas.map((c, idx) => (
                <FilaTablaCotizacion
                  key={c.id}
                  cotizacion={c}
                  acciones={acciones}
                  zebra={idx % 2 === 1}
                  accionesFijas={tablaEstrecha}
                  onInspeccionar={() => abrirCotizacion(c)}
                />
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// ===================================================================
// SUBCOMPONENTES
// ===================================================================

const ESTILOS_CHIP_TIPO = {
  linea_vida: { bg: "var(--info-bg)", color: "var(--info-text)", border: "#bfdbfe" },
  puntos_anclaje: { bg: "#eef2ff", color: "#4338ca", border: "#c7d2fe" },
  linea_vida_camionera: { bg: "var(--accent-tint)", color: "#c2410c", border: "#fed7aa" },
  linea_vida_vertical: { bg: "#f0fdfa", color: "#0f766e", border: "#99f6e4" },
  escaleras: { bg: "var(--success-bg)", color: "var(--success-text)", border: "#a7f3d0" },
  estructuras_metalicas: { bg: "var(--fill)", color: "var(--text-secondary)", border: "#cbd5e1" },
  obra_blanca: { bg: "#faf5ff", color: "#7e22ce", border: "#e9d5ff" },
  servicios: { bg: "#f0f9ff", color: "var(--info)", border: "#bae6fd" },
  manual: { bg: "var(--surface-subtle)", color: "var(--text-secondary)", border: "#e2e8f0" },
};

function tituloPersonalizadoDe(cotizacion) {
  const raw = String(cotizacion?.textosDocumento?.tituloPortada || "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  const porDefecto = String(TEXTOS_DOCUMENTO_DEFAULT.tituloPortada || "").replace(/\s+/g, " ").trim();
  if (raw.toLowerCase() === porDefecto.toLowerCase()) return "";
  return raw;
}

function ChipTipoSistema({ cotizacion, compacto = false }) {
  const tipo = resolverTipoCotizacion(cotizacion);
  const label = getTipoCotizacionLabel(tipo);
  const paleta = ESTILOS_CHIP_TIPO[tipo] || ESTILOS_CHIP_TIPO.manual;
  const tituloPropio = tituloPersonalizadoDe(cotizacion);

  return (
    <span
      title={tituloPropio ? `${label} · ${tituloPropio}` : label}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: compacto ? "1px 7px" : "2px 8px",
        borderRadius: 999,
        fontSize: compacto ? 10.5 : 11,
        fontWeight: 600,
        background: paleta.bg,
        color: paleta.color,
        border: `1px solid ${paleta.border}`,
        whiteSpace: "nowrap",
        maxWidth: "100%",
      }}
    >
      {label}
    </span>
  );
}

function ResumenTipoYTitulo({ cotizacion }) {
  const tituloPropio = tituloPersonalizadoDe(cotizacion);
  return (
    <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
      <div>
        <ChipTipoSistema cotizacion={cotizacion} />
      </div>
      {tituloPropio ? (
        <div
          title={tituloPropio}
          style={{
            fontSize: 11,
            color: "var(--text-subtle, #667085)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          “{tituloPropio}”
        </div>
      ) : null}
    </div>
  );
}

function BotonSegmentado({ activo, onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: "5px 13px",
        borderRadius: 9,
        fontSize: 12,
        fontWeight: activo ? 700 : 500,
        color: activo ? "var(--text-main, #1d1d1f)" : "var(--text-muted, #6e6e73)",
        background: activo ? "var(--surface, #ffffff)" : "transparent",
        boxShadow: activo ? "0 1px 4px rgba(0,0,0,0.1)" : "none",
        border: "none",
        cursor: "pointer",
        whiteSpace: "nowrap",
        transition: "all 0.16s ease",
      }}
    >
      {label}
    </button>
  );
}

function TarjetaCotizacionApple({ cotizacion: c, acciones, onInspeccionar }) {
  const isMobile = useIsMobile();
  const [hover, setHover] = useState(false);
  const activa = getQuoteActiveProposal(c);

  const { diasParaVencer } = seguimientoDe(c);
  const avisa = diasParaVencer !== null && diasParaVencer <= UMBRAL_POR_VENCER;

  // Con varias propuestas, la suma de todas: lo mismo que dice el PDF.
  const totalEstimado = totalDeCotizacion(c);

  const clienteNorm = normalizarRazonSocial(c.cliente);
  const obraNorm = normalizarMayusculas(c.obra || "");
  const ciudadNorm = normalizarMayusculas(c.ciudad || "");

  const alPulsar = (fn) => (e) => {
    e.stopPropagation();
    if (typeof fn === "function") fn(c);
  };

  return (
    <article
      onClick={onInspeccionar}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        background: "var(--surface, #ffffff)",
        border: `1px solid ${hover ? "var(--border-strong, rgba(0, 0, 0, 0.16))" : "var(--border, rgba(0, 0, 0, 0.07))"}`,
        borderRadius: 16,
        padding: "16px 18px",
        boxShadow: hover
          ? "var(--sombra-md, 0 4px 12px -2px rgba(16, 24, 40, 0.08))"
          : "var(--sombra-sm, 0 1px 2px rgba(16, 24, 40, 0.04))",
        transform: hover ? "translateY(-1px)" : "translateY(0)",
        transition: "all 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
        cursor: "pointer",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 14,
        minWidth: 0,
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      <div style={{ minWidth: 0, maxWidth: "100%", width: "100%", boxSizing: "border-box" }}>
        {/* Cabecera de la tarjeta: Folio, fecha y estado */}
        <div
          className="no-wrap"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            marginBottom: 8,
            width: "100%",
            minWidth: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, overflow: "hidden" }}>
            <span
              style={{
                fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                fontSize: 12,
                fontWeight: 600,
                padding: "2px 7px",
                borderRadius: 6,
                background: "var(--surface-subtle, #f5f5f7)",
                color: "var(--text-main, #101828)",
                border: "none",
                fontVariantNumeric: "tabular-nums",
                letterSpacing: "-0.01em",
                flexShrink: 0,
              }}
            >
              {c.numero || c.id}
            </span>
            <span style={{ fontSize: 11, color: "var(--text-muted, #667085)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {fmtD(c.fecha)}
              {ciudadNorm ? ` · ${ciudadNorm}` : ""}
            </span>
          </div>

          <div style={{ flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
            <BotonEstadoAprobacion cotizacion={c} acciones={acciones} />
          </div>
        </div>

        {/* Alerta de seguimiento comercial */}
        {avisa && (
          <div style={{ marginBottom: 6 }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: colorSeguimiento(diasParaVencer),
                background: "rgba(255, 149, 0, 0.08)",
                border: `1px solid ${colorSeguimiento(diasParaVencer)}`,
                borderRadius: 5,
                padding: "1px 6px",
              }}
            >
              {etiquetaSeguimiento(diasParaVencer)}
            </span>
          </div>
        )}

        {/* Cliente y Obra */}
        <h3
          style={{
            fontSize: 15,
            fontWeight: 600,
            color: "var(--text-main, #101828)",
            margin: "0 0 3px",
            lineHeight: 1.3,
            letterSpacing: "-0.01em",
            // Hasta dos renglones: en el telefono un nombre largo («PROMOTORA
            // DE PROYECTOS INMOBILI…») se cortaba en uno y no se sabia de quien era.
            ...DOS_RENGLONES,
            maxWidth: "100%",
          }}
        >
          {clienteNorm || "Sin razón social"}
        </h3>

        <div
          style={{
            fontSize: 12,
            fontWeight: 400,
            color: "var(--text-muted, #475467)",
            lineHeight: 1.4,
            ...DOS_RENGLONES,
            maxWidth: "100%",
          }}
        >
          {obraNorm || activa?.nombre || "Cotización técnica"}
        </div>

        <ResumenTipoYTitulo cotizacion={c} />
      </div>

      {/* Pie de la tarjeta: Total y Botones de acción */}
      {/* Si los botones no caben junto al total -en el telefono no cabian y
          los ultimos quedaban por fuera de la tarjeta- bajan a otro renglon. */}
      <div
        style={{
          borderTop: "1px solid var(--border, rgba(0, 0, 0, 0.06))",
          paddingTop: 12,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          width: "100%",
          minWidth: 0,
          boxSizing: "border-box",
        }}
      >
        <div style={{ minWidth: 0, flexShrink: 0 }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: "var(--text-subtle, #86868b)",
              textTransform: "uppercase",
            }}
          >
            Total con AIU
          </div>
          <div
            style={{
              fontSize: 16,
              fontWeight: 700,
              color: "var(--text-main, #1d1d1f)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {fmt(totalEstimado)}
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5, minWidth: 0 }}>
          <button
            type="button"
            title="Ver el documento de la cotización"
            onClick={(e) => {
              e.stopPropagation();
              onInspeccionar();
            }}
            style={{
              background: "#1d1d1f",
              color: "#ffffff",
              border: "none",
              borderRadius: 8,
              padding: "5px 11px",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
            }}
          >
            Ver
          </button>

          {acciones?.imprimir && (
            <button
              type="button"
              title="Imprimir documento vectorial o guardar como PDF"
              onClick={alPulsar(acciones.imprimir)}
              style={{
                background: "transparent",
                color: "var(--text-secondary, #475467)",
                border: "1px solid var(--border, rgba(0,0,0,0.12))",
                borderRadius: 8,
                padding: "5px 9px",
                fontSize: 11.5,
                fontWeight: 600,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                transition: "all 0.15s ease",
              }}
            >
              Imprimir
            </button>
          )}

          <button
            type="button"
            title="Editar propuesta"
            onClick={alPulsar(acciones.editar)}
            style={{
              background: "transparent",
              color: "var(--text-muted, #6e6e73)",
              border: "1px solid var(--border, rgba(0,0,0,0.12))",
              borderRadius: 8,
              padding: "5px 9px",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Editar
          </button>

          <button
            type="button"
            title="Duplicar cotización"
            onClick={alPulsar(acciones.duplicar)}
            style={{
              background: "transparent",
              color: "var(--text-muted, #6e6e73)",
              border: "1px solid var(--border, rgba(0,0,0,0.12))",
              borderRadius: 8,
              padding: "5px 7px",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <Icono nombre="documento" size={14} style={{ display: "inline-block", verticalAlign: "-2px", marginRight: 4 }} />
          </button>

          {/* El cliente dijo que no: sale del seguimiento sin borrarla. */}
          {acciones.rechazar && !esAprobada(c) && !esRechazada(c) && (
            <button
              type="button"
              title="Marcar como rechazada por el cliente"
              onClick={alPulsar(acciones.rechazar)}
              style={{
                background: "transparent",
                color: "var(--text-muted, #6e6e73)",
                border: "1px solid var(--border, rgba(0,0,0,0.12))",
                borderRadius: 8,
                padding: "5px 9px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Rechazada
            </button>
          )}

          {/* En el celular no cabe: alli se elimina desde la cotizacion abierta. */}
          {!isMobile && acciones.eliminar && (
            <button
              type="button"
              title="Eliminar permanentemente"
              onClick={alPulsar(acciones.eliminar)}
              style={{
                background: "rgba(239, 68, 68, 0.08)",
                color: "var(--danger)",
                border: "1px solid rgba(239, 68, 68, 0.2)",
                borderRadius: 8,
                padding: "5px 8px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <Icono nombre="papelera" size={14} style={{ display: "inline-block", verticalAlign: "-2px", marginRight: 4 }} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function FilaTablaCotizacion({ cotizacion: c, acciones, zebra, onInspeccionar, accionesFijas = false }) {
  const activa = getQuoteActiveProposal(c);
  // Con varias propuestas, la suma de todas: lo mismo que dice el PDF.
  const totalEstimado = totalDeCotizacion(c);

  const alPulsar = (fn) => (e) => {
    e.stopPropagation();
    if (typeof fn === "function") fn(c);
  };

  return (
    <div
      onClick={onInspeccionar}
      // En pantallas angostas la app apila en una columna toda rejilla de
      // la pantalla; la tabla no: conserva sus columnas y se desliza de lado.
      className="no-collapse-grid"
      style={{
        ...REJILLA_TABLA,
        background: zebra ? "var(--surface-subtle, #fafbfd)" : "var(--surface, #ffffff)",
        borderBottom: "1px solid var(--border, rgba(0,0,0,0.06))",
        fontSize: 13,
        cursor: "pointer",
        transition: "background 0.12s ease",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = "var(--surface-subtle, #f5f5f7)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = zebra
          ? "var(--surface-subtle, #fafbfd)"
          : "var(--surface, #ffffff)";
      }}
    >
      <span
        style={{
          fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
          fontSize: 13,
          fontWeight: 600,
          color: "var(--text-main, #101828)",
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-0.01em",
        }}
      >
        {c.numero || c.id}
      </span>

      <span
        style={{
          fontSize: 13,
          fontWeight: 600,
          color: "var(--text-main, #101828)",
          letterSpacing: "-0.01em",
          lineHeight: 1.35,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          paddingRight: 10,
        }}
      >
        {c.cliente || "Sin cliente"}
      </span>

      <div style={{ minWidth: 0, paddingRight: 10 }}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 400,
            color: "var(--text-muted, #475467)",
            letterSpacing: "-0.01em",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {c.obra || activa?.nombre || "—"}
        </div>
        <div style={{ marginTop: 3 }}>
          <ChipTipoSistema cotizacion={c} compacto />
        </div>
      </div>

      <span style={{ color: "var(--text-muted, #667085)", fontSize: 12, fontWeight: 400 }}>
        {fmtD(c.fecha)}
      </span>

      <span
        style={{
          textAlign: "right",
          fontSize: 13,
          fontWeight: 600,
          color: "var(--text-main, #101828)",
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-0.01em",
        }}
      >
        {fmt(totalEstimado)}
      </span>

      <div style={{ textAlign: "center" }}>
        <BotonEstadoAprobacion cotizacion={c} acciones={acciones} />
      </div>

      {/* Cada boton en su sitio y en el mismo orden que en Informes. Rechazar
          solo aplica a las que siguen abiertas: en las demas queda su hueco,
          para que Eliminar no se corra de fila a fila. */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ minWidth: 0, display: "flex", gap: 4, justifyContent: "flex-end", flexWrap: "nowrap", whiteSpace: "nowrap", ...(accionesFijas ? ACCIONES_FIJAS : {}) }}
      >
        <button
          type="button"
          onClick={onInspeccionar}
          style={{ ...BOTON_FILA, background: "#1d1d1f", color: "#ffffff", border: "1px solid #1d1d1f", padding: "4px 9px" }}
        >
          Ver
        </button>
        {acciones.imprimir && (
          <button type="button" title="Imprimir la cotización" onClick={alPulsar(acciones.imprimir)} style={BOTON_FILA}>
            Imprimir
          </button>
        )}
        {acciones.pdf && (
          <button
            type="button"
            title="Descargar PDF"
            onClick={alPulsar(acciones.pdf)}
            style={{ ...BOTON_FILA, color: "var(--danger-text)", border: "1px solid rgba(185, 28, 28, 0.25)" }}
          >
            PDF
          </button>
        )}
        {acciones.word && (
          <button
            type="button"
            title="Descargar en Word para editarla"
            onClick={alPulsar(acciones.word)}
            style={{ ...BOTON_FILA, color: "var(--info-text, #175CD3)", border: "1px solid rgba(46, 144, 250, 0.3)" }}
          >
            Word
          </button>
        )}
        {acciones.editar && (
          <button
            type="button"
            onClick={alPulsar(acciones.editar)}
            style={{ ...BOTON_FILA, color: "var(--text-muted, #6e6e73)", border: "1px solid var(--border, rgba(0,0,0,0.12))" }}
          >
            Editar
          </button>
        )}
        {acciones.duplicar && (
          <button
            type="button"
            title="Duplicar"
            aria-label={`Duplicar la cotización ${c.numero || c.id}`}
            onClick={alPulsar(acciones.duplicar)}
            style={BOTON_ICONO}
          >
            <Icono nombre="copiar" size={14} />
          </button>
        )}
        {acciones.rechazar && (
          !esAprobada(c) && !esRechazada(c) ? (
            <button
              type="button"
              title="Marcar como rechazada por el cliente"
              aria-label={`Marcar la cotización ${c.numero || c.id} como rechazada`}
              onClick={alPulsar(acciones.rechazar)}
              style={BOTON_ICONO}
            >
              <Icono nombre="cerrar" size={14} />
            </button>
          ) : (
            <span aria-hidden="true" style={{ ...BOTON_ICONO, visibility: "hidden" }}>
              <Icono nombre="cerrar" size={14} />
            </span>
          )
        )}
        {acciones.eliminar && (
          <button
            type="button"
            title="Eliminar permanentemente"
            aria-label={`Eliminar la cotización ${c.numero || c.id}`}
            onClick={alPulsar(acciones.eliminar)}
            style={{ ...BOTON_ICONO, color: "var(--danger, #b3261e)", border: "1px solid rgba(185, 28, 28, 0.25)" }}
          >
            <Icono nombre="papelera" size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

function BotonEstadoAprobacion({ cotizacion, acciones }) {
  const [hover, setHover] = useState(false);
  const aprobada = cotizacion.estado === "Aprobada" || Boolean(cotizacion.obraId);
  const estado = cotizacion.estado || "Pendiente";
  const rechazada = esRechazada(cotizacion);

  const handleClick = (e) => {
    e.stopPropagation();
    // Rechazada: un clic la reactiva, por si el cliente vuelve.
    if (rechazada) {
      if (typeof acciones?.reactivar === "function") acciones.reactivar(cotizacion);
      return;
    }
    if (aprobada) {
      if (typeof acciones?.desaprobar === "function") {
        acciones.desaprobar(cotizacion);
      }
    } else {
      if (typeof acciones?.aprobar === "function") {
        acciones.aprobar(cotizacion);
      }
    }
  };

  // Enviada va en gris: ya salio, no pide nada urgente; el naranja se queda
  // para las que aun no se le han mandado al cliente.
  const enviada = !aprobada && estado === "Enviada";
  const bgNormal = rechazada ? "rgba(239, 68, 68, 0.08)" : aprobada ? "rgba(52, 199, 89, 0.12)" : enviada ? "var(--fill)" : "rgba(255, 149, 0, 0.12)";
  const textNormal = rechazada ? "#b42318" : aprobada ? "#28a745" : enviada ? "var(--text-secondary)" : "#d97706";
  const borderNormal = rechazada ? "rgba(239, 68, 68, 0.22)" : aprobada ? "rgba(52, 199, 89, 0.28)" : enviada ? "var(--separator)" : "rgba(255, 149, 0, 0.28)";
  const detalleEnvio = cotizacion.enviadaEn
    ? ` Enviada el ${fmtD(String(cotizacion.enviadaEn).slice(0, 10))}${cotizacion.enviadaA ? ` a ${cotizacion.enviadaA}` : ""}.`
    : "";

  const bgHover = aprobada ? "#fee2e2" : "#dcfce7";
  const textHover = aprobada ? "#dc2626" : "#15803d";
  const borderHover = aprobada ? "#fca5a5" : "#86efac";

  return (
    <button
      type="button"
      onClick={handleClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      title={
        rechazada
          ? "El cliente la rechazó. Haz clic aquí para reactivarla"
          : aprobada
          ? "Cotización aprobada. Haz clic aquí para desaprobarla" + detalleEnvio
          : (enviada ? "Cotización enviada al cliente." : "Cotización pendiente.") +
            detalleEnvio + " Haz clic aquí para aprobarla y crear la obra automáticamente"
      }
      style={{
        background: hover ? bgHover : bgNormal,
        color: hover ? textHover : textNormal,
        border: `1px solid ${hover ? borderHover : borderNormal}`,
        borderRadius: 999,
        padding: "3px 10px",
        fontSize: 11,
        fontWeight: 700,
        whiteSpace: "nowrap",
        cursor: "pointer",
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        transition: "all 0.16s ease",
        transform: hover ? "scale(1.03)" : "scale(1)",
        userSelect: "none",
      }}
    >
      <span>
        {rechazada
          ? (hover ? "↩ Reactivar" : "Rechazada")
          : hover ? (aprobada ? "↩ Desaprobar" : "✓ Aprobar") : aprobada ? "✓ Aprobada" : estado}
      </span>
    </button>
  );
}
