import { useCallback, useEffect, useRef } from "react";
import { listarConsecutivosRetirados } from "../lib/backend/consecutivosRetirados";

/**
 * Para numerar sin repetir un documento borrado.
 *
 * Junta dos fuentes:
 *  - los numeros retirados que anota la base al borrar (migracion 090), y
 *  - todos los que esta pantalla ha visto en la lista mientras estuvo
 *    abierta: si otra persona borra INF-046 y la lista se actualiza, aqui
 *    sigue contando aunque esta pestaña haya leido la tabla antes del borrado.
 *
 * Devuelve una funcion para usar AL GUARDAR (no al pintar):
 *   siguienteIdUnico(conRetirados(informes), "INF")
 */
export function useConsecutivosRetirados(tabla, lista) {
  const vistos = useRef(new Set());

  useEffect(() => {
    let vigente = true;
    listarConsecutivosRetirados(tabla).then((ids) => {
      if (vigente) ids.forEach((id) => vistos.current.add(String(id)));
    });
    return () => { vigente = false; };
  }, [tabla]);

  useEffect(() => {
    (Array.isArray(lista) ? lista : []).forEach((item) => {
      if (item?.id) vistos.current.add(String(item.id));
    });
  }, [lista]);

  return useCallback((actual) => [
    ...(Array.isArray(actual) ? actual : []),
    ...[...vistos.current].map((id) => ({ id })),
  ], []);
}
