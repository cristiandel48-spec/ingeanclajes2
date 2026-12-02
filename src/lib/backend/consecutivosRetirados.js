// Numeros de documentos borrados (migracion 090). La aplicacion no los vuelve
// a asignar: si se borra INF-046, el siguiente informe es INF-047 y no otro
// INF-046 distinto del que quizas ya se entrego en papel.

import { getSupabaseClient, isSupabaseConfigured } from "./supabaseClient";
import { getTenantIdActual } from "./usuarios";

/**
 * Ids retirados de una tabla («informes», «certificaciones»).
 * Sin la migracion aplicada, sin sesion o con error, devuelve [] y se numera
 * como antes: esto nunca debe impedir crear un documento.
 */
export async function listarConsecutivosRetirados(tabla) {
  if (!isSupabaseConfigured()) return [];
  try {
    const tenantId = await getTenantIdActual();
    const { data, error } = await getSupabaseClient()
      .from("consecutivos_retirados")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("tabla", tabla);
    if (error) return [];
    return (data ?? []).map((fila) => fila.id).filter(Boolean);
  } catch {
    return [];
  }
}
