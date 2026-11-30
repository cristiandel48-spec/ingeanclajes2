import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { CAPA, COLOR, SOMBRA } from "../../styles/designTokens";

// Sugerencias para un campo donde se escribe: la actividad del turno, el
// punto de encuentro.
//
// POR QUE NO EL <datalist> DEL NAVEGADOR: igual que el <select>, lo pinta cada
// sistema a su manera -un recuadro gris con la letra del sistema, o una fila
// de palabras encima del teclado del telefono- y no se parece al resto del
// modulo. Ademas filtra por lo que ya hay escrito: con el campo lleno parece
// que la lista estuviera vacia.
//
// Aqui las sugerencias salen en una lista propia, igual a las desplegables
// del modulo (ListaDesplegable.jsx), pegada debajo del campo mientras tiene
// el foco. Escribir la va filtrando; tocar una sugerencia la elige. El campo
// sigue siendo de texto libre: se puede escribir algo que no este en la lista.
//
// Es un hook y no un componente porque los campos que lo usan son distintos
// entre si (la celda de la planilla, el campo de las tarjetas del telefono) y
// cada uno ya tiene su forma de guardar. El campo conecta cuatro cosas:
//
//   onFocus    -> sug.alEnfocar(evento)
//   onChange   -> sug.alEscribir()
//   onBlur     -> sug.alSalir()
//   onKeyDown  -> if (sug.alTeclear(evento)) return;   // antes de lo suyo
//
// y pinta {sug.lista} en cualquier parte: va flotando fuera de la planilla.

const sinTildes = (texto) =>
  String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const ALTO_MAXIMO = 248;

/**
 * @param {string[]} sugerencias
 * @param {string} texto  Lo que hay escrito en el campo.
 * @param {(sugerencia: string) => void} onElegir
 */
export function useSugerencias({ sugerencias, texto, onElegir }) {
  const esMovil = useIsMobile();
  const [campo, setCampo] = useState(null);
  const [abierta, setAbierta] = useState(false);
  // -1: nada resaltado. Enter guarda lo escrito, como siempre.
  const [resaltada, setResaltada] = useState(-1);
  const [lugar, setLugar] = useState(null);
  const caja = useRef(null);

  const visibles = useMemo(() => {
    const todas = [...new Set((sugerencias || []).map((s) => String(s ?? "").trim()).filter(Boolean))];
    const q = sinTildes(texto);
    if (!q) return todas;
    // Lo que ya esta escrito tal cual no se sugiere: no aporta nada.
    return todas.filter((s) => sinTildes(s).includes(q) && sinTildes(s) !== q);
  }, [sugerencias, texto]);

  const hay = abierta && Boolean(campo) && visibles.length > 0;

  // Debajo del campo, o encima si abajo no cabe. Se mide contra la parte de
  // la pantalla que queda a la vista: con el teclado del telefono abierto es
  // bastante menos que la ventana.
  useLayoutEffect(() => {
    if (!hay) return undefined;
    const colocar = () => {
      const r = campo.getBoundingClientRect();
      const vista = window.visualViewport;
      const altoVista = vista ? vista.height + vista.offsetTop : window.innerHeight;
      const ancho = Math.min(Math.max(r.width, 240), window.innerWidth - 16);
      const izquierda = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8));
      const abajo = altoVista - r.bottom - 10;
      const arriba = r.top - (vista ? vista.offsetTop : 0) - 10;
      const haciaArriba = abajo < 132 && arriba > abajo;
      setLugar({
        izquierda,
        ancho,
        alto: Math.max(96, Math.min(ALTO_MAXIMO, haciaArriba ? arriba : abajo)),
        ...(haciaArriba ? { fondo: window.innerHeight - r.top + 4 } : { tope: r.bottom + 4 }),
        // Dentro de una hoja tiene que quedar por encima de ella.
        capa: campo.closest(".ui-overlay") ? CAPA.hoja + 10 : CAPA.menu,
      });
    };
    colocar();
    window.addEventListener("resize", colocar);
    window.addEventListener("scroll", colocar, true);
    window.visualViewport?.addEventListener("resize", colocar);
    window.visualViewport?.addEventListener("scroll", colocar);
    return () => {
      window.removeEventListener("resize", colocar);
      window.removeEventListener("scroll", colocar, true);
      window.visualViewport?.removeEventListener("resize", colocar);
      window.visualViewport?.removeEventListener("scroll", colocar);
    };
  }, [hay, campo, visibles.length]);

  useEffect(() => {
    if (!hay || resaltada < 0) return;
    caja.current?.querySelector('[data-resaltada="1"]')?.scrollIntoView({ block: "nearest" });
  }, [hay, resaltada]);

  const alEnfocar = useCallback((ev) => {
    setCampo(ev.currentTarget);
    setResaltada(-1);
    setAbierta(true);
  }, []);
  const alEscribir = useCallback(() => {
    setResaltada(-1);
    setAbierta(true);
  }, []);
  const alSalir = useCallback(() => setAbierta(false), []);

  const elegir = (sugerencia) => {
    setAbierta(false);
    onElegir?.(sugerencia);
  };

  /** Devuelve true si la tecla ya se atendio aqui y el campo no debe hacer nada. */
  const alTeclear = (ev) => {
    if (!hay) return false;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      const paso = ev.key === "ArrowDown" ? 1 : -1;
      setResaltada((i) => {
        const siguiente = i + paso;
        if (siguiente < -1) return visibles.length - 1;
        return siguiente >= visibles.length ? -1 : siguiente;
      });
      return true;
    }
    if (ev.key === "Enter" && resaltada >= 0 && visibles[resaltada]) {
      ev.preventDefault();
      elegir(visibles[resaltada]);
      return true;
    }
    return false;
  };

  const destino = typeof document !== "undefined"
    ? document.querySelector(".app-shell") || document.body
    : null;

  const lista = hay && lugar && destino ? createPortal(
    <div
      ref={caja}
      role="listbox"
      aria-label="Sugerencias"
      // Que tocar la lista no le quite el foco al campo: si lo pierde, el
      // campo se guarda y se cierra antes de que llegue el toque.
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.preventDefault()}
      style={{
        position: "fixed",
        left: lugar.izquierda,
        width: lugar.ancho,
        ...(lugar.tope != null ? { top: lugar.tope } : { bottom: lugar.fondo }),
        maxHeight: lugar.alto,
        overflowY: "auto",
        zIndex: lugar.capa,
        display: "flex", flexDirection: "column", gap: esMovil ? 0 : 1,
        padding: 6,
        background: COLOR.surface,
        color: COLOR.textPrimary,
        border: `1px solid ${COLOR.separator}`,
        borderRadius: 14,
        boxShadow: SOMBRA.lg,
      }}
    >
      {visibles.map((sugerencia, i) => {
        const activa = i === resaltada;
        return (
          <button
            key={sugerencia}
            type="button"
            role="option"
            aria-selected={activa}
            data-resaltada={activa ? "1" : undefined}
            // Fuera del orden del tabulador: se llega con las flechas.
            tabIndex={-1}
            onMouseEnter={esMovil ? undefined : () => setResaltada(i)}
            onClick={() => elegir(sugerencia)}
            style={{
              display: "block", width: "100%", flex: "none",
              textAlign: "left", border: 0, cursor: "pointer", fontFamily: "inherit",
              color: COLOR.textPrimary,
              background: activa ? COLOR.fill : "transparent",
              // La misma letra y los mismos altos que las listas desplegables.
              fontSize: esMovil ? 13 : 14, lineHeight: esMovil ? "17px" : "19px",
              fontWeight: 500, letterSpacing: "-0.01em", overflowWrap: "anywhere",
              ...(esMovil
                ? { minHeight: 44, padding: "8px 6px", borderRadius: 8, borderTop: i > 0 ? `1px solid ${COLOR.separator}` : "none" }
                : { minHeight: 34, padding: "7px 10px", borderRadius: 8 }),
            }}
          >
            {sugerencia}
          </button>
        );
      })}
    </div>,
    destino,
  ) : null;

  return { alEnfocar, alEscribir, alSalir, alTeclear, lista };
}
