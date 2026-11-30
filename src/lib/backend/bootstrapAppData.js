import { createDataService, resolveTenantId } from "./dataService";
import { getSupabaseClient, isSupabaseConfigured, reintentandoSiChocanPestanas } from "./supabaseClient";
import { entityConfig } from "./entityConfig";
import { registrarActividadUsuario } from "./usuarios";
import { ENTIDADES_APAGADAS } from "../../config/modulosApagados";

const ENTITY_TO_STATE = {
  obras: "obras",
  empleados: "empleados",
  cargos: "cargos",
  pagos: "pagos",
  horarios: "horarios",
  certificaciones: "certs",
  informes: "informes",
  clientes: "clientes",
  proveedores: "proveedores",
  cuentas: "cuentas",
  ordenes_compra: "ordenesCompra",
  cotizaciones: "cotizaciones",
  contabilidad_config: "contabilidadConfig",
  plan_cuentas: "planCuentas",
  asientos_contables: "asientosContables",
  nominas_generadas: "nominasGeneradasCloud",
  empresa_config: "empresaConfig",
  catalogo_items: "catalogoItems",
  inventario: "inventario",
  comisiones: "comisiones",
  agenda: "agenda",
  tareas_personales: "tareasPersonales",
  documentos_equipo: "documentosEquipo",
};

// Baseline en memoria: por entidad, un Map(id -> JSON serializado de la última
// versión conocida en la nube). Permite guardar de forma incremental y, sobre todo,
// multi-usuario seguro: solo borramos los ids que ESTE cliente eliminó (estaban en el
// baseline y ya no están), nunca filas que otro usuario haya creado entretanto.
let baselineByEntity = {};

// Solo permitimos guardar después de una carga inicial EXITOSA. Si la carga falla
// (sin conexión, RLS, etc.), el estado de la app conserva los datos semilla (*_INIT);
// guardar en ese momento los escribiría a la nube y contaminaría el tenant. Mientras
// esto sea false, saveCloudAppData se niega a guardar.
let baselineLoaded = false;

// Tablas que esta persona no puede escribir (permisos por modulo, migracion
// 063). Se saltan al guardar: si se intentaran, la base las rechaza y el
// guardado de todo lo demas se detiene. Mientras no se sabe quien es, se
// saltan todas las restringidas; AppDataContext la ajusta al cargar el rol.
let entidadesSinPermiso = new Set([
  "pagos", "contabilidad_config", "plan_cuentas", "asientos_contables", "nominas_generadas",
  // Escritura por modulo (migracion 069).
  "obras", "cotizaciones", "clientes", "certificaciones", "informes", "horarios",
  "cuentas", "empleados", "cargos", "agenda", "proveedores", "ordenes_compra",
  "inventario", "comisiones",
]);

export function setEntidadesSinPermiso(lista) {
  entidadesSinPermiso = new Set(lista || []);
}

// Cuando un registro nuevo choca con un numero que ya existe en la base, se
// guarda con el siguiente libre (dataService.insertMany). La aplicacion se
// entera por aqui para corregir su copia y los vinculos que lo apuntan.
let alReasignarIds = null;
export function setAlReasignarIds(fn) {
  alReasignarIds = typeof fn === "function" ? fn : null;
}

// Edicion simultanea. Si otra persona cambio un registro despues de que este
// navegador lo descargara, el guardado no lo pisa (dataService
// actualizarConVersion): lo deja pendiente y avisa por aqui para que la
// persona elija entre guardar la suya o quedarse con la de la base.
let alDetectarConflictos = null;
export function setAlDetectarConflictos(fn) {
  alDetectarConflictos = typeof fn === "function" ? fn : null;
}

// Quien no tiene el modulo Personal no puede leer la tabla completa de
// empleados (migracion 070): lee la vista sin datos de pago. AppDataContext
// lo fija al conocer el rol, antes de cargar.
const tablasLecturaReducida = {};
export function setLecturaEmpleadosReducida(reducida) {
  if (reducida) tablasLecturaReducida.empleados = "empleados_basico";
  else tablasLecturaReducida.empleados = null;
}

// Ids que la persona decidio guardar igual («guardar la mia»), por entidad.
const forzados = {};
export function forzarGuardado(entity, id) {
  (forzados[entity] ??= new Set()).add(id);
}

// La persona eligio la version de la base: pasa a ser la conocida y deja de
// contar como cambio pendiente. Sin registro (lo borraron) se olvida.
export async function aceptarVersionBase(entity, item, version) {
  const service = await getService();
  const cfg = entityConfig[entity];
  const baseline = baselineByEntity[entity] ?? (baselineByEntity[entity] = new Map());
  if (item) {
    baseline.set(item.id, serializeForCompare(cfg?.toRow ? cfg.toRow(item) : item));
    service.fijarVersion(entity, item.id, version);
  }
}

export function olvidarRegistro(entity, id) {
  baselineByEntity[entity]?.delete(id);
}

// Las fotos viajan dentro de los registros como textos base64 de 0,5 a 8 MB.
// Antes, en cada autoguardado se copiaba cada foto de cada registro entero a
// un texto nuevo solo para comparar, y el baseline guardaba otra copia: el
// doble de memoria y varios MB procesados cada 2 s.
//
// Ahora un texto largo se compara por su huella (largo + dos hashes de 32
// bits de TODO el contenido). La huella depende solo del contenido, asi que
// una foto cambiada siempre da otra huella aunque el objeto se haya
// modificado en sitio. Calcularla recorre el texto una vez; se recuerda por
// texto y el navegador cachea el hash de la clave, asi que la misma foto no
// se vuelve a recorrer en los siguientes guardados.
const LARGO_MINIMO_HUELLA = 4096;
const MAX_HUELLAS = 400;
const huellas = new Map();

function huellaDeTexto(texto) {
  const guardada = huellas.get(texto);
  if (guardada) return guardada;
  // FNV-1a y djb2 a la vez: probabilidad de choque despreciable.
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = (Math.imul(b, 33) + c) | 0;
  }
  const huella = `\u0000huella:${texto.length}:${(a >>> 0).toString(36)}:${(b >>> 0).toString(36)}`;
  // Sin limite el Map retendria cada foto vista en la sesion. Vaciarlo solo
  // cuesta recalcular: la huella sale igual porque depende del contenido.
  if (huellas.size >= MAX_HUELLAS) huellas.clear();
  huellas.set(texto, huella);
  return huella;
}

const reemplazarTextosLargos = (_clave, valor) =>
  typeof valor === "string" && valor.length >= LARGO_MINIMO_HUELLA ? huellaDeTexto(valor) : valor;

function serializeForCompare(item) {
  try {
    return JSON.stringify(item, reemplazarTextosLargos);
  } catch {
    // Estructuras con referencias circulares: forzamos "siempre distinto".
    return null;
  }
}

function setBaseline(entity, items) {
  const cfg = entityConfig[entity];
  const map = new Map();
  for (const item of items ?? []) {
    if (item && item.id) {
      const row = cfg?.toRow ? cfg.toRow(item) : item;
      map.set(item.id, serializeForCompare(row));
    }
  }
  baselineByEntity[entity] = map;
}

// Resolver el tenant cuesta dos consultas (memberships + tenants). Antes se
// hacia en CADA guardado, triplicando el trafico del autoguardado. Se cachea
// y se invalida cuando cambia la sesion, que es lo unico que puede cambiarlo.
let cachedService = null;
let authWatcherReady = false;

function watchAuthChanges(supabase) {
  if (authWatcherReady) return;
  authWatcherReady = true;
  supabase.auth.onAuthStateChange(() => {
    cachedService = null;
  });
}

async function getService() {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase no configurado. Define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY."
    );
  }

  const supabase = getSupabaseClient();
  watchAuthChanges(supabase);

  if (cachedService) return cachedService;

  const tenantId = await resolveTenantId(
    supabase,
    import.meta.env.VITE_SUPABASE_TENANT_SLUG
  );

  cachedService = createDataService({ supabase, tenantId });
  return cachedService;
}

/**
 * Trae UN registro completo, con las columnas de imagenes que la carga inicial
 * deja fuera. Se llama al abrir un informe, una obra o una cotizacion.
 *
 * Devuelve null si no se pudo -sin conexion, o el registro ya no esta-. Quien
 * llama debe quedarse con lo que ya tenia: es preferible ver un informe sin
 * fotos que no ver nada.
 */
export async function cargarDetalleNube(entity, id) {
  try {
    const service = await reintentandoSiChocanPestanas(() => getService());
    return await reintentandoSiChocanPestanas(() => service.cargarDetalle(entity, id));
  } catch (error) {
    console.error(`No se pudo traer el detalle de ${entity} ${id}:`, error);
    return null;
  }
}

export async function loadCloudAppData() {
  // Hasta que esta carga termine bien, no se debe guardar.
  baselineLoaded = false;

  // Con varias pestañas abiertas, el cerrojo del token puede hacer fallar esto
  // sin que haya ningun problema real. Se reintenta antes de darlo por perdido.
  const service = await reintentandoSiChocanPestanas(() => getService());
  for (const [entity, tabla] of Object.entries(tablasLecturaReducida)) service.usarTablaLectura(entity, tabla);
  const cloudData = await reintentandoSiChocanPestanas(() => service.loadAll(ENTIDADES_APAGADAS));

  // Reiniciamos el baseline con lo que realmente vino de la nube.
  baselineByEntity = {};

  const result = {};
  for (const [entity, stateKey] of Object.entries(ENTITY_TO_STATE)) {
    // Modulo apagado: no se cargo. Sin clave en el resultado, la aplicacion
    // deja ese estado como estaba; sin baseline, el guardado no lo toca.
    if (ENTIDADES_APAGADAS.has(entity)) continue;
    const items = cloudData[entity] ?? [];
    setBaseline(entity, items);
    result[stateKey] = items;
  }

  // Tablas opcionales que aun no existen. Quien lee esto sabe que su lista no
  // vino vacia de la base: no vino de ningun lado.
  result.__tablasFaltantes = [...service.tablasFaltantes];

  baselineLoaded = true;
  return result;
}

export async function syncCloudCollection(entity, items) {
  const service = await getService();
  await service.replaceAll(entity, items ?? []);
  // replaceAll deja la nube == items, así que ese pasa a ser el baseline.
  setBaseline(entity, items ?? []);
}

export async function saveCloudAppData(appData) {
  if (!baselineLoaded) {
    throw new Error(
      "No se puede guardar todavía: los datos de la nube aún no se cargaron correctamente. Reintenta cuando haya conexión."
    );
  }

  const service = await getService();

  let huboCambios = false;
  const reasignados = [];
  const conflictos = [];
  for (const [entity, stateKey] of Object.entries(ENTITY_TO_STATE)) {
    if (!Object.prototype.hasOwnProperty.call(appData ?? {}, stateKey)) continue;
    // Sin permiso: ni se sube ni se borra, y su baseline queda como estaba.
    if (entidadesSinPermiso.has(entity)) continue;
    // Modulo apagado: no se cargo, asi que tampoco se guarda. Sin esto, lo que
    // la aplicacion tiene de arranque (el plan de cuentas por defecto, por
    // ejemplo) se subiria como si fuera nuevo.
    if (ENTIDADES_APAGADAS.has(entity)) continue;

    const cfg = entityConfig[entity];
    const items = (appData[stateKey] ?? []).filter((item) => item && item.id);
    const baseline = baselineByEntity[entity] ?? (baselineByEntity[entity] = new Map());

    // 1) Upsert solo de lo nuevo o lo que cambió respecto al baseline.
    const nextMap = new Map();
    const upserts = [];
    for (const item of items) {
      const row = cfg?.toRow ? cfg.toRow(item) : item;
      const serialized = serializeForCompare(row);
      nextMap.set(item.id, serialized);
      if (serialized === null || baseline.get(item.id) !== serialized) {
        upserts.push(item);
      }
    }

    // 2) Borrar solo los ids que estaban en el baseline y este cliente eliminó.
    //    Si no hay baseline (carga falló), no borramos nada: nunca destruimos datos ajenos.
    const deletes = [];
    for (const id of baseline.keys()) {
      if (!nextMap.has(id)) deletes.push(id);
    }

    // Lo que ya estaba en la base se actualiza; lo nuevo se inserta, para que
    // un numero repetido no pise el registro de otra persona.
    const existentes = upserts.filter((item) => baseline.has(item.id));
    const nuevos = upserts.filter((item) => !baseline.has(item.id));

    // Lectura reducida (empleados sin el modulo Personal, migracion 070): solo
    // se dan de alta registros nuevos. Modificar o borrar existentes es de
    // Personal; la base lo rechazaria. Se quedan como estaban en el baseline.
    if (service.lecturaReducida?.has(entity)) {
      for (const item of existentes) nextMap.set(item.id, baseline.get(item.id));
      for (const id of deletes) nextMap.set(id, baseline.get(id));
      existentes.length = 0;
      deletes.length = 0;
    }

    if (existentes.length) {
      const forzadosEntidad = forzados[entity] ?? new Set();
      const { conflictos: chocados } = await service.actualizarConVersion(entity, existentes, forzadosEntidad);
      huboCambios = true;
      // Lo forzado ya quedo guardado: la decision no se arrastra a cambios
      // futuros, que vuelven a controlarse.
      for (const item of existentes) forzadosEntidad.delete(item.id);
      // Lo que choco sigue pendiente: su baseline se queda como estaba, asi el
      // proximo guardado lo vuelve a intentar con lo que la persona decida.
      for (const c of chocados) {
        if (baseline.has(c.item.id)) nextMap.set(c.item.id, baseline.get(c.item.id));
        else nextMap.delete(c.item.id);
      }
      conflictos.push(...chocados);
    }
    if (nuevos.length) {
      const cambios = await service.insertMany(entity, nuevos);
      huboCambios = true;
      // Lo insertado queda anotado ya: si algo falla mas abajo, el siguiente
      // guardado no lo vuelve a tratar como nuevo.
      for (const item of nuevos) baseline.set(item.id, nextMap.get(item.id));
      for (const cambio of cambios) {
        if (cambio.viejo === cambio.nuevo) continue;
        const item = nuevos.find((x) => x.id === cambio.viejo);
        const fila = cfg?.toRow ? cfg.toRow({ ...item, id: cambio.nuevo, ...cambio.campos }) : null;
        nextMap.delete(cambio.viejo);
        baseline.delete(cambio.viejo);
        nextMap.set(cambio.nuevo, serializeForCompare(fila));
      }
      reasignados.push(...cambios);
    }
    if (deletes.length) {
      await service.deleteMany(entity, deletes);
      huboCambios = true;
    }

    // 3) Solo tras aplicar los cambios actualizamos el baseline de esta entidad.
    baselineByEntity[entity] = nextMap;
  }

  if (huboCambios) {
    registrarActividadUsuario().catch(() => {});
  }

  if (conflictos.length && alDetectarConflictos) {
    const conEstado = conflictos.map((c) => ({ ...c, stateKey: ENTITY_TO_STATE[c.entity] }));
    try {
      alDetectarConflictos(conEstado);
    } catch (error) {
      console.error("No se pudo avisar de la edicion simultanea:", error);
    }
  }

  if (reasignados.length && alReasignarIds) {
    const conEstado = reasignados.map((c) => ({ ...c, stateKey: ENTITY_TO_STATE[c.entity] }));
    try {
      alReasignarIds(conEstado);
    } catch (error) {
      console.error("No se pudieron aplicar los numeros reasignados:", error);
    }
  }
}

export function mapStateKeyToEntity(stateKey) {
  const found = Object.entries(ENTITY_TO_STATE).find(([, key]) => key === stateKey);
  return found?.[0] ?? null;
}
