import { useEffect, useState } from "react";

/**
 * ¿Cabe la tabla en el espacio que de verdad tiene? Se mide el contenedor,
 * no la ventana: la tabla va al lado del menu lateral y con zoom del
 * navegador (125-150 %) la ventana parecia ancha pero la tabla no cabia, y
 * sus ultimos botones quedaban recortados.
 *
 * Devuelve [ref, estrecha]: `ref` va en el contenedor de la tabla (es un
 * ref de funcion) y `estrecha` es true cuando hay menos de `anchoMinimo`.
 */
export function useTablaEstrecha(anchoMinimo) {
  const [nodo, setNodo] = useState(null);
  const [ancho, setAncho] = useState(Infinity);
  useEffect(() => {
    if (!nodo || typeof ResizeObserver !== "function") return undefined;
    const observador = new ResizeObserver(() => setAncho(nodo.clientWidth));
    observador.observe(nodo);
    return () => observador.disconnect();
  }, [nodo]);
  return [setNodo, ancho < anchoMinimo];
}

/**
 * Columna de acciones pegada al borde derecho cuando la tabla se desliza de
 * lado: si no, Editar y Eliminar quedaban fuera de la vista. Cubre el
 * relleno de la fila (10px 16px) para que lo que pasa por debajo no asome, y
 * hereda el fondo de la fila (zebra y hover incluidos).
 */
export const ACCIONES_FIJAS = {
  position: "sticky",
  right: 0,
  zIndex: 1,
  alignSelf: "stretch",
  alignItems: "center",
  margin: "-10px -16px -10px -10px",
  padding: "10px 16px 10px 10px",
  background: "inherit",
  boxShadow: "-10px 0 10px -10px rgba(0, 0, 0, 0.18)",
};
