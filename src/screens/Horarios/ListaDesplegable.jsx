import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icono, Sheet } from "../../components/ui";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { CAPA, COLOR, MONO, SOMBRA, TIPO } from "../../styles/designTokens";

// Las listas desplegables del modulo de Horarios.
//
// POR QUE NO EL <select> DEL NAVEGADOR: la lista la pinta cada sistema a su
// manera. En Windows sale un recuadro gris con la letra del sistema, pegado
// al borde y sin margenes; en el telefono, una ventana que ocupa media
// pantalla con cada renglon partido en dos o tres lineas. No se parece a nada
// del resto de la aplicacion y no se puede buscar en ella.
//
// Aqui la lista es propia y es UNA para todo el modulo: en el computador, un
// menu flotante debajo de lo que la abre; en el telefono, una hoja que sube
// desde abajo. Con muchas opciones aparece un buscador.
//
// Hay dos formas de abrirla, que son los dos usos que tenia el <select>:
//
//   PildoraDesplegable  un boton que AGREGA algo («Agregar obra», «Agregar
//                       trabajador»). No guarda un valor: avisa cual se eligio.
//   CampoDesplegable    un campo de formulario con su etiqueta, que muestra
//                       lo elegido y lo deja cambiar («Obra», «Persona»).
//
// Cada opcion: { id, nombre, detalle?, codigo?, buscar?, grupo?, fuerte? }
//   detalle  segunda linea en gris (el cargo de la persona).
//   codigo   texto corto a la derecha («OB-057»).
//   buscar   texto que no se muestra pero cuenta al buscar (cliente, ciudad).
//   grupo    titulo de seccion; las opciones seguidas del mismo grupo van
//            bajo un solo titulo.
//   fuerte   la opcion va en negrita (un atajo, como «Todo el equipo»).

const sinTildes = (texto) =>
  String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// A partir de cuantas opciones vale la pena un buscador.
const MINIMO_PARA_BUSCAR = 8;
const ALTO_MAXIMO_MENU = 360;

// La lista en si. Se monta solo mientras esta abierta, asi cada vez que se
// abre empieza limpia: sin busqueda y con lo elegido resaltado.
function Lista({
  ancla, onCerrar, opciones, valor, onElegir,
  titulo, subtitulo, buscar = "Buscar", anchoMinimo = 320,
}) {
  const esMovil = useIsMobile();
  const [busqueda, setBusqueda] = useState("");
  const [resaltado, setResaltado] = useState(() => Math.max(0, opciones.findIndex((o) => o.id === valor)));
  const [lugar, setLugar] = useState(null);
  const menu = useRef(null);
  const campo = useRef(null);

  const conBuscador = opciones.length >= MINIMO_PARA_BUSCAR;
  const visibles = useMemo(() => {
    const q = sinTildes(busqueda).trim();
    if (!q) return opciones;
    return opciones.filter((o) => sinTildes(`${o.nombre} ${o.codigo || ""} ${o.detalle || ""} ${o.buscar || ""}`).includes(q));
  }, [opciones, busqueda]);

  const elegir = (opcion) => {
    onCerrar();
    onElegir?.(opcion.id);
  };

  // Donde va el menu flotante: debajo de lo que lo abrio, o encima si abajo
  // no cabe. Se calcula contra la ventana y se pinta fuera de la planilla,
  // porque la planilla recorta lo que se le sale (overflow: hidden) y el menu
  // quedaria cortado.
  useLayoutEffect(() => {
    if (esMovil) return undefined;
    const colocar = () => {
      const r = ancla.current?.getBoundingClientRect();
      if (!r) return;
      const ancho = Math.min(Math.max(r.width, anchoMinimo), window.innerWidth - 16);
      const izquierda = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8));
      const abajo = window.innerHeight - r.bottom - 12;
      const arriba = r.top - 12;
      const haciaArriba = abajo < 220 && arriba > abajo;
      setLugar({
        izquierda,
        ancho,
        alto: Math.max(160, Math.min(ALTO_MAXIMO_MENU, haciaArriba ? arriba : abajo)),
        ...(haciaArriba ? { fondo: window.innerHeight - r.top + 6 } : { tope: r.bottom + 6 }),
        // Si la lista se abre desde dentro de una hoja (el historial de
        // personal), tiene que quedar por encima de ella y no detras.
        capa: ancla.current.closest(".ui-overlay") ? CAPA.hoja + 10 : CAPA.menu,
      });
    };
    colocar();
    window.addEventListener("resize", colocar);
    // Con captura: tambien cuenta el desplazamiento de la pagina o de la tabla.
    window.addEventListener("scroll", colocar, true);
    return () => {
      window.removeEventListener("resize", colocar);
      window.removeEventListener("scroll", colocar, true);
    };
  }, [esMovil, ancla, anchoMinimo]);

  useEffect(() => {
    if (esMovil) return undefined;
    const fuera = (ev) => {
      if (menu.current?.contains(ev.target) || ancla.current?.contains(ev.target)) return;
      onCerrar();
    };
    // Escape cierra SOLO la lista. Se escucha en la ventana y en captura para
    // llegar antes que la hoja que la contenga: si no, dentro del historial
    // de personal Escape cerraba el historial entero.
    const escape = (ev) => {
      if (ev.key !== "Escape") return;
      ev.stopPropagation();
      ev.preventDefault();
      onCerrar();
      ancla.current?.focus?.();
    };
    document.addEventListener("mousedown", fuera);
    window.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("mousedown", fuera);
      window.removeEventListener("keydown", escape, true);
    };
  }, [esMovil, ancla, onCerrar]);

  // Al abrir, el foco va al buscador (o a la lista) para seguir con el teclado.
  const colocado = Boolean(lugar);
  useEffect(() => {
    if (esMovil || !colocado) return;
    (campo.current || menu.current)?.focus?.();
  }, [esMovil, colocado]);

  // Que el renglon resaltado con las flechas no se quede fuera de la vista.
  useEffect(() => {
    if (esMovil || !colocado) return;
    menu.current?.querySelector('[data-resaltado="1"]')?.scrollIntoView({ block: "nearest" });
  }, [resaltado, esMovil, colocado]);

  const alTeclear = (ev) => {
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      const paso = ev.key === "ArrowDown" ? 1 : -1;
      setResaltado((i) => Math.max(0, Math.min(visibles.length - 1, i + paso)));
    } else if (ev.key === "Enter" && visibles[resaltado]) {
      ev.preventDefault();
      elegir(visibles[resaltado]);
    }
  };

  const buscador = conBuscador ? (
    <div style={{ position: "relative", flex: "none" }}>
      <Icono
        nombre="buscar"
        size={15}
        style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: COLOR.textTertiary, pointerEvents: "none" }}
      />
      <input
        ref={campo}
        type="search"
        className="ui-input"
        value={busqueda}
        placeholder={buscar}
        aria-label={buscar}
        autoComplete="off"
        onChange={(e) => { setBusqueda(e.target.value); setResaltado(0); }}
        onKeyDown={esMovil ? undefined : alTeclear}
        // 16px en el telefono: con menos, iOS acerca la pantalla al tocar el campo.
        style={{ paddingLeft: 34, fontSize: esMovil ? 16 : 14 }}
      />
    </div>
  ) : null;

  const lista = (
    <div role="listbox" aria-label={titulo} style={{ display: "flex", flexDirection: "column", gap: esMovil ? 0 : 1 }}>
      {visibles.length === 0 && (
        <div style={{ ...TIPO.callout, color: COLOR.textTertiary, padding: esMovil ? "18px 4px" : "12px 10px", textAlign: "center" }}>
          Nada coincide con «{busqueda.trim()}».
        </div>
      )}
      {visibles.map((opcion, i) => {
        const activo = !esMovil && i === resaltado;
        const elegida = valor !== undefined && opcion.id === valor;
        const abreGrupo = Boolean(opcion.grupo) && opcion.grupo !== visibles[i - 1]?.grupo;
        // En el telefono los renglones se separan con una raya fina, como las
        // listas de iOS; el primero de cada seccion no la lleva.
        const conRaya = esMovil && i > 0 && !abreGrupo;
        return (
          <div key={opcion.id}>
            {abreGrupo && (
              <div
                style={{
                  ...TIPO.eyebrow, color: COLOR.textTertiary,
                  padding: esMovil ? `${i === 0 ? 2 : 16}px 4px 6px` : `${i === 0 ? 4 : 10}px 10px 4px`,
                }}
              >
                {opcion.grupo}
              </div>
            )}
            <button
              type="button"
              role="option"
              aria-selected={elegida || activo}
              data-resaltado={activo ? "1" : undefined}
              onMouseEnter={esMovil ? undefined : () => setResaltado(i)}
              onClick={() => elegir(opcion)}
              style={{
                display: "flex", alignItems: "center", gap: 12, width: "100%",
                textAlign: "left", border: 0, cursor: "pointer", fontFamily: "inherit",
                color: COLOR.textPrimary,
                background: activo ? COLOR.fill : "transparent",
                // 44 de alto en el telefono: la letra es pequeña, pero el
                // renglon sigue siendo facil de acertar con el dedo.
                ...(esMovil
                  ? { minHeight: 44, padding: "8px 4px", borderRadius: 0, borderTop: conRaya ? `1px solid ${COLOR.separator}` : "none" }
                  : { minHeight: 36, padding: "7px 10px", borderRadius: 8 }),
              }}
            >
              <span style={{ flex: 1, minWidth: 0 }}>
                <span
                  style={{
                    display: "block",
                    // En el telefono la letra va un punto por debajo de la del
                    // computador: a 16, y despues a 14, la lista se veia
                    // grande. 13 es el «callout» de la escala; mas abajo ya
                    // cuesta leer los nombres en obra, a pleno sol.
                    fontSize: esMovil ? 13 : 14, lineHeight: esMovil ? "17px" : "19px",
                    fontWeight: opcion.fuerte || elegida ? 600 : 500, letterSpacing: "-0.01em",
                    // Un nombre largo baja a otra linea antes que salir
                    // cortado: dos obras del mismo cliente suelen
                    // diferenciarse justo por el final del nombre.
                    overflowWrap: "anywhere",
                  }}
                >
                  {opcion.nombre}
                </span>
                {opcion.detalle && (
                  <span style={{ display: "block", ...TIPO.caption, fontWeight: 400, color: COLOR.textTertiary, marginTop: 1, overflowWrap: "anywhere" }}>
                    {opcion.detalle}
                  </span>
                )}
              </span>
              {opcion.codigo && (
                <span style={{ ...TIPO.caption, fontFamily: MONO, color: COLOR.textTertiary, flexShrink: 0 }}>
                  {opcion.codigo}
                </span>
              )}
              {elegida && <Icono nombre="check" size={15} style={{ color: COLOR.accent, flexShrink: 0 }} />}
            </button>
          </div>
        );
      })}
    </div>
  );

  if (esMovil) {
    return (
      <Sheet abierta onCerrar={onCerrar} titulo={titulo} subtitulo={subtitulo}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {buscador}
          {lista}
        </div>
      </Sheet>
    );
  }

  const destino = typeof document !== "undefined"
    ? document.querySelector(".app-shell") || document.body
    : null;
  if (!lugar || !destino) return null;

  return createPortal(
    <div
      ref={menu}
      tabIndex={-1}
      onKeyDown={alTeclear}
      style={{
        position: "fixed",
        left: lugar.izquierda,
        width: lugar.ancho,
        ...(lugar.tope != null ? { top: lugar.tope } : { bottom: lugar.fondo }),
        maxHeight: lugar.alto,
        zIndex: lugar.capa,
        display: "flex", flexDirection: "column", gap: 6,
        padding: 6,
        background: COLOR.surface,
        color: COLOR.textPrimary,
        border: `1px solid ${COLOR.separator}`,
        borderRadius: 14,
        boxShadow: SOMBRA.lg,
        outline: "none",
      }}
    >
      {buscador}
      <div style={{ overflowY: "auto", minHeight: 0 }}>{lista}</div>
    </div>,
    destino,
  );
}

const flecha = (abierto, size = 12) => (
  <Icono
    nombre="flechaAbajo"
    size={size}
    style={{ opacity: 0.6, flexShrink: 0, transform: abierto ? "rotate(180deg)" : "none", transition: "transform 150ms" }}
  />
);

/**
 * Boton en forma de pildora que abre la lista para AGREGAR algo.
 *
 * @param {string} etiqueta  Lo que dice el boton y el titulo de la hoja en el telefono.
 * @param {(id: string) => void} onElegir
 * @param {boolean} [bloque]  El boton ocupa todo el ancho (tarjetas del telefono).
 * Lo demas (data-*, aria-*) pasa al boton.
 */
export function PildoraDesplegable({
  etiqueta, opciones = [], onElegir, bloque = false,
  subtitulo, buscar, anchoMinimo = 400, ...props
}) {
  const [abierto, setAbierto] = useState(false);
  const boton = useRef(null);
  const cerrar = useCallback(() => setAbierto(false), []);

  return (
    <>
      <button
        ref={boton}
        type="button"
        className={`ui-hor-picker ui-hor-picker--select${bloque ? " ui-hor-picker--bloque" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
        {...props}
      >
        <Icono nombre="mas" size={bloque ? 14 : 13} />
        <span>{etiqueta}</span>
        {flecha(abierto, bloque ? 13 : 12)}
      </button>
      {abierto && (
        <Lista
          ancla={boton}
          onCerrar={cerrar}
          opciones={opciones}
          onElegir={onElegir}
          titulo={etiqueta}
          subtitulo={subtitulo}
          buscar={buscar}
          anchoMinimo={anchoMinimo}
        />
      )}
    </>
  );
}

/**
 * Campo de formulario que muestra lo elegido y abre la lista para cambiarlo.
 * Reemplaza a <Input como="select">.
 *
 * @param {string} valor  El id de la opcion elegida.
 * @param {(id: string) => void} onChange
 */
export function CampoDesplegable({
  label, ayuda, valor, onChange, opciones = [],
  placeholder = "Elegir…", buscar, anchoMinimo = 280,
}) {
  const [abierto, setAbierto] = useState(false);
  const boton = useRef(null);
  const cerrar = useCallback(() => setAbierto(false), []);
  const elegida = opciones.find((o) => o.id === valor) || null;

  return (
    <div className="ui-field">
      {label && <span className="ui-label">{label}</span>}
      <button
        ref={boton}
        type="button"
        className="ui-input"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-label={label ? `${label}: ${elegida?.nombre || placeholder}` : undefined}
        onClick={() => setAbierto((v) => !v)}
        style={{ display: "flex", alignItems: "center", gap: 8, textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}
      >
        <span
          style={{
            flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
            color: elegida ? "inherit" : COLOR.textQuaternary,
          }}
        >
          {elegida?.nombre || placeholder}
        </span>
        {elegida?.codigo && (
          <span style={{ ...TIPO.caption, fontFamily: MONO, color: COLOR.textTertiary, flexShrink: 0 }}>
            {elegida.codigo}
          </span>
        )}
        {flecha(abierto)}
      </button>
      {ayuda && <div className="ui-help">{ayuda}</div>}
      {abierto && (
        <Lista
          ancla={boton}
          onCerrar={cerrar}
          opciones={opciones}
          valor={valor}
          onElegir={onChange}
          titulo={label || placeholder}
          buscar={buscar}
          anchoMinimo={anchoMinimo}
        />
      )}
    </div>
  );
}
