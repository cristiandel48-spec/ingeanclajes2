import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icono, Sheet } from "../../components/ui";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { CAPA, COLOR, MONO, SOMBRA, TIPO } from "../../styles/designTokens";

// El boton «Agregar obra» de la planilla y su lista.
//
// POR QUE NO EL <select> DEL NAVEGADOR: la lista la pinta cada sistema a su
// manera. En Windows sale un recuadro gris con la letra del sistema, pegado
// al borde y sin margenes; en el telefono, una ventana que ocupa media
// pantalla con cada renglon partido en dos o tres lineas. No se parece a nada
// del resto de la aplicacion y no se puede buscar en ella.
//
// Aqui la lista es propia: en el computador, un menu flotante debajo del
// boton; en el telefono, una hoja que sube desde abajo. Cada renglon es el
// nombre de la obra y, al lado en pequeño, su codigo. Con muchas obras
// aparece un buscador, que tambien encuentra por cliente o ciudad aunque no
// se muestren.

const sinTildes = (texto) =>
  String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// A partir de cuantas obras vale la pena un buscador.
const MINIMO_PARA_BUSCAR = 8;
const ALTO_MAXIMO_MENU = 360;

/**
 * @param {Array<{id: string, nombre: string, buscar?: string}>} opciones
 * @param {(id: string) => void} onElegir
 * @param {boolean} [bloque]  El boton ocupa todo el ancho (tarjetas del telefono).
 */
export default function SelectorObra({ opciones = [], onElegir, bloque = false }) {
  const esMovil = useIsMobile();
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [resaltado, setResaltado] = useState(0);
  const [lugar, setLugar] = useState(null);
  const boton = useRef(null);
  const menu = useRef(null);
  const campo = useRef(null);

  const conBuscador = opciones.length >= MINIMO_PARA_BUSCAR;
  const visibles = useMemo(() => {
    const q = sinTildes(busqueda).trim();
    if (!q) return opciones;
    return opciones.filter((o) => sinTildes(`${o.nombre} ${o.id} ${o.buscar || ""}`).includes(q));
  }, [opciones, busqueda]);

  const abrir = () => {
    setBusqueda("");
    setResaltado(0);
    setAbierto(true);
  };
  const cerrar = () => setAbierto(false);
  const elegir = (opcion) => {
    cerrar();
    onElegir?.(opcion.id);
  };

  // Donde va el menu flotante: debajo del boton, o encima si abajo no cabe.
  // Se calcula contra la ventana y se pinta fuera de la planilla, porque la
  // planilla recorta lo que se le sale (overflow: hidden) y el menu, al estar
  // en el ultimo renglon, quedaria cortado.
  useLayoutEffect(() => {
    if (!abierto || esMovil) return undefined;
    const colocar = () => {
      const r = boton.current?.getBoundingClientRect();
      if (!r) return;
      const ancho = Math.min(Math.max(r.width, 400), window.innerWidth - 16);
      const izquierda = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8));
      const abajo = window.innerHeight - r.bottom - 12;
      const arriba = r.top - 12;
      const haciaArriba = abajo < 220 && arriba > abajo;
      setLugar({
        izquierda,
        ancho,
        alto: Math.max(160, Math.min(ALTO_MAXIMO_MENU, haciaArriba ? arriba : abajo)),
        ...(haciaArriba ? { fondo: window.innerHeight - r.top + 6 } : { tope: r.bottom + 6 }),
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
  }, [abierto, esMovil]);

  useEffect(() => {
    if (!abierto || esMovil) return undefined;
    const fuera = (ev) => {
      if (menu.current?.contains(ev.target) || boton.current?.contains(ev.target)) return;
      cerrar();
    };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto, esMovil]);

  // Al abrir, el foco va al buscador (o a la lista) para seguir con el teclado.
  useEffect(() => {
    if (!abierto || esMovil || !lugar) return;
    (campo.current || menu.current)?.focus?.();
  }, [abierto, esMovil, Boolean(lugar)]); // eslint-disable-line react-hooks/exhaustive-deps

  const alTeclear = (ev) => {
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      const paso = ev.key === "ArrowDown" ? 1 : -1;
      setResaltado((i) => Math.max(0, Math.min(visibles.length - 1, i + paso)));
    } else if (ev.key === "Enter" && visibles[resaltado]) {
      ev.preventDefault();
      elegir(visibles[resaltado]);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      cerrar();
      boton.current?.focus();
    }
  };

  // Que el renglon resaltado con las flechas no se quede fuera de la vista.
  useEffect(() => {
    if (!abierto || esMovil) return;
    menu.current?.querySelector('[data-resaltado="1"]')?.scrollIntoView({ block: "nearest" });
  }, [resaltado, abierto, esMovil]);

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
        placeholder="Buscar obra"
        aria-label="Buscar obra"
        autoComplete="off"
        onChange={(e) => { setBusqueda(e.target.value); setResaltado(0); }}
        onKeyDown={esMovil ? undefined : alTeclear}
        // 16px en el telefono: con menos, iOS acerca la pantalla al tocar el campo.
        style={{ paddingLeft: 34, fontSize: esMovil ? 16 : 14 }}
      />
    </div>
  ) : null;

  const lista = (
    <div role="listbox" aria-label="Obras" style={{ display: "flex", flexDirection: "column", gap: esMovil ? 0 : 1 }}>
      {visibles.length === 0 && (
        <div style={{ ...TIPO.callout, color: COLOR.textTertiary, padding: esMovil ? "18px 4px" : "12px 10px", textAlign: "center" }}>
          Ninguna obra coincide con «{busqueda.trim()}».
        </div>
      )}
      {visibles.map((opcion, i) => {
        const activo = !esMovil && i === resaltado;
        return (
          <button
            key={opcion.id}
            type="button"
            role="option"
            aria-selected={activo}
            data-resaltado={activo ? "1" : undefined}
            onMouseEnter={esMovil ? undefined : () => setResaltado(i)}
            onClick={() => elegir(opcion)}
            style={{
              display: "flex", alignItems: "center", gap: 12, width: "100%",
              textAlign: "left", border: 0, cursor: "pointer", fontFamily: "inherit",
              color: COLOR.textPrimary,
              background: activo ? COLOR.fill : "transparent",
              // En el telefono, renglones altos para el dedo y una raya fina
              // entre uno y otro, como las listas de iOS.
              // 44 de alto: la letra es pequeña, pero el renglon sigue siendo
              // facil de acertar con el dedo.
              ...(esMovil
                ? { minHeight: 44, padding: "8px 4px", borderRadius: 0, borderTop: i === 0 ? "none" : `1px solid ${COLOR.separator}` }
                : { minHeight: 36, padding: "7px 10px", borderRadius: 8 }),
            }}
          >
            <span
              style={{
                flex: 1, minWidth: 0,
                // En el telefono la letra va un punto por debajo de la del
                // computador: a 16, y despues a 14, la lista se veia grande.
                // 13 es el «callout» de la escala; mas abajo ya cuesta leer
                // los nombres en obra, a pleno sol.
                fontSize: esMovil ? 13 : 14, lineHeight: esMovil ? "17px" : "19px",
                fontWeight: 500, letterSpacing: "-0.01em",
                // Un nombre largo baja a otra linea antes que salir cortado
                // con puntos suspensivos: dos obras del mismo cliente suelen
                // diferenciarse justo por el final del nombre.
                overflowWrap: "anywhere",
              }}
            >
              {opcion.nombre}
            </span>
            <span style={{ ...TIPO.caption, fontFamily: MONO, color: COLOR.textTertiary, flexShrink: 0 }}>
              {opcion.id}
            </span>
          </button>
        );
      })}
    </div>
  );

  const destino = typeof document !== "undefined"
    ? document.querySelector(".app-shell") || document.body
    : null;

  return (
    <>
      <button
        ref={boton}
        type="button"
        className={`ui-hor-picker ui-hor-picker--select${bloque ? " ui-hor-picker--bloque" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        onClick={() => (abierto ? cerrar() : abrir())}
      >
        <Icono nombre="mas" size={bloque ? 14 : 13} />
        <span>Agregar obra</span>
        <Icono
          nombre="flechaAbajo"
          size={bloque ? 13 : 12}
          style={{ opacity: 0.6, transform: abierto ? "rotate(180deg)" : "none", transition: "transform 150ms" }}
        />
      </button>

      {abierto && esMovil && (
        <Sheet
          abierta
          onCerrar={cerrar}
          titulo="Agregar obra"
          subtitulo={`${opciones.length} ${opciones.length === 1 ? "obra disponible" : "obras disponibles"}`}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {buscador}
            {lista}
          </div>
        </Sheet>
      )}

      {abierto && !esMovil && lugar && destino && createPortal(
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
            zIndex: CAPA.menu,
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
      )}
    </>
  );
}
