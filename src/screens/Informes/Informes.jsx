import AvisoFlujo from "../../components/AvisoFlujo";
import TituloPaso from "../../components/TituloPaso";
import Av from "../../components/ui/Av";
import { getFirmaImg } from "../../lib/firmaEmpresa";
import H1 from "../../components/ui/H1";
import LBL from "../../components/ui/LBL";
import BotonCorregir from "../../components/ui/BotonCorregir";
import PrintHeader from "../../components/print/PrintHeader";
import { useCallback, useEffect, useRef, useState } from "react";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { B, CD, SI, ST } from "../../styles/tokens";
import { fmtD, fmtL, scrollAppToTop, today } from "../../lib/format";
import { openPrintTab } from "../../lib/abrirImpresion";
import { buildInformePrintHtml, fmtPeriodo } from "../../lib/informePrint";
import { descargarInformePdf, generarInformePdf } from "../../lib/informePdf";
import { nombreDocumento } from "../../lib/nombreArchivo";
import { getControlDocumental } from "../../lib/controlDocumental";
import { LOGO_INGEANCLAJES } from "../../assets/embeddedImages";
import { bitacoraAActividades, normalizarBitacora, registrosDelPeriodo } from "../../lib/bitacoraObra";
import { leerImagenComprimida } from "../../lib/imagenes";
import { normalizarFrase, normalizarMayusculas, normalizarNombrePropio, normalizarParrafos } from "../../lib/normalizarEntrada";
import { DEFAULT_INFORME_RECOMENDACIONES } from "../../data/seed";
import { conActividadSeparada } from "../../lib/informeTextos";
import { siguienteIdUnico } from "../../lib/identificadores";
import { PLANTILLAS_ACTIVIDAD, buscarPlantillaActividad, esTextoDePlantilla } from "./plantillasActividad";
import {
  crearActividadVacia,
  normalizarActividadesInforme,
  construirActividadDesdeItemCot,
  evaluarGuardadoInforme,
} from "./informeReglas";
import ListaInformes from "./ListaInformes";
import TarjetaCotizacionRef from "./TarjetaCotizacionRef";
import { obrasMasNuevasPrimero } from "../../lib/identificadores";
import ModalCotizacionDetalle from "./ModalCotizacionDetalle";
import { ModalEnviarFirma, PanelFirmaRecibido } from "../../components/FirmaRecibidoDocumento";
import { useEnviosFirma, useEstadosFirmaActas, useEstadosFirmaInformes } from "../../hooks/useEnviosFirma";
import { listarEnviosFirma } from "../../lib/firmaRecibido";
import { armarPdfConConstancia, descargarBlob, nombreConConstancia } from "../../lib/constanciaRecibido";
import ModalQuienRecibe from "../../components/ModalQuienRecibe";
import { celularDeInforme, clienteDeObra, clientesConQuienRecibe, correoValido, destinatarioDeInforme, quienRecibeDeCliente } from "../../lib/quienRecibe";
import { normalizarCorreo } from "../../lib/normalizarEntrada";
import { AVISO_ACTA_SIN_FIRMAR, motivoActaPendiente, normalizarActas, textoActaPendiente } from "../../lib/actaEntrega";
import { normalizarRazonSocial } from "../../lib/normalizarEntrada";
import { useAccionesPantalla, useTituloPantalla } from "../../context/accionesPantalla";
import { resolverAutorGuardado, normalizarNombrePersona } from "../../lib/autorAuditoria";
import { Button, Callout, useToast } from "../../components/ui";
import { confirmar } from "../../lib/dialogos";
import { puedeEscribirTabla } from "../../lib/permisos";
import { useConsecutivosRetirados } from "../../hooks/useConsecutivosRetirados";
import { getQuoteActiveProposal, normalizeProposalItems } from "../../lib/cotizaciones";
import { BARRA_GUARDAR_MOVIL, FUENTE, ROTULO_CON_BOTONES } from "../../styles/designTokens";
import PanelCoordinadorFirma from "./PanelCoordinadorFirma";
import {
  TIPOS_FIRMA_ACEPTADOS,
  aplicarCoordinadorAPersonal,
  claveCoordinador,
  detectarCoordinadorEnSesion,
  esCargoCoordinador,
  extraerCoordinadorDeInforme,
  guardarFirmaCoordinador,
  leerFirmaCoordinadorComoDataUri,
  personalVisibleEnInforme,
  quitarFirmaCoordinador,
} from "../../lib/firmasCoordinadores";

// Editor del informe al estilo de apple.com: sin bordes ni sombras. Cada
// seccion es un bloque blanco sobre el gris de la pagina, con su titulo
// grande, y los campos van rellenos de gris en vez de enmarcados.
// Los tamaños de letra son los de siempre (titulo 14.5, notas 11.5, campos
// 13.5): lo que cambia es el aire y la falta de marcos, no la escala.
const BLOQUE = { background: "var(--surface)", borderRadius: 22, padding: "20px 22px", marginBottom: 14 };
const CAMPO = { ...SI, borderRadius: 12 };
const NOTA = { fontSize: 11.5, color: "var(--text-tertiary)", lineHeight: 1.5 };

// Formateo de horas. Vive fuera del componente porque no depende de nada suyo:
// asi es la misma funcion en cada render y buildPersonalDesdeObra puede
// memorizarse sin arrastrarla como dependencia.
const fmtHora12=(hhmm)=>{
  if(!hhmm||!hhmm.includes(':')) return hhmm||"";
  const [hs,ms] = hhmm.trim().split(':');
  const h = Number(hs);
  if(Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = ((h + 11) % 12) + 1;
  return (String(h12).padStart(2,'0')) + ":" + (ms) + " " + (suffix);
};

const fmtTurno12=(turno)=>{
  if(!turno) return "";
  const parts = turno.split('-').map(p=>p.trim()).filter(Boolean);
  if(parts.length===2 && parts[0].includes(':') && parts[1].includes(':')){
    return (fmtHora12(parts[0])) + " - " + (fmtHora12(parts[1]));
  }
  return turno;
};

export default function Informes({ctx}){
  const isMobile = useIsMobile();
  const {informes,setInformes,obras,setObras,clientes=[],setClientes,empleados,horarios,intencion,limpiarIntencion,empresaConfig,setEmpresaConfig,irAPantalla,asegurarDetalle,cotizaciones=[]}=ctx;
  const firmaImg=getFirmaImg(empresaConfig);
  const [sel,setSel]=useState(null);
  const [generandoPdf,setGenerandoPdf]=useState(false);
  const [modalFirma,setModalFirma]=useState(false);
  const [pidiendoQuienRecibe,setPidiendoQuienRecibe]=useState(false);
  const [intentoGuardar,setIntentoGuardar]=useState(false);
  const [nuevo,setNuevo]=useState(()=>Boolean(ctx.intencion?.pantalla==="informes" && ctx.intencion?.obraId));
  const [editId,setEditId]=useState(null);
  const toast = useToast();
  const firmaCoordPreviewRef = useRef(null);

  // Puede borrar quien puede modificar informes: la misma regla que aplica la
  // base (migracion 069). El rol Consulta no ve el boton.
  const puedeEliminar = puedeEscribirTabla(ctx?.membresia, "informes");
  // Al numerar se saltan los numeros de informes borrados: si se borra
  // INF-046, el siguiente es INF-047 y no otro INF-046.
  const conRetirados = useConsecutivosRetirados("informes", informes);

  // Borra el informe entero. Se pregunta con el numero y el proyecto a la
  // vista porque no se puede deshacer; las certificaciones que salieron de
  // este informe no se tocan.
  const eliminarInforme = async (inf) => {
    if (!puedeEliminar || !inf?.id) return;
    const proyecto = String(inf.proyecto || inf.cliente || "").trim();
    const ok = await confirmar({
      titulo: `Eliminar el informe ${inf.id}`,
      mensaje: `Se borrará el informe ${inf.id}${proyecto ? ` de ${proyecto}` : ""}, con sus actividades y fotos. `
        + "Las certificaciones hechas a partir de él no se borran. Esta acción no se puede deshacer.",
      textoConfirmar: "Eliminar informe",
      destructivo: true,
    });
    if (!ok) return;
    setInformes((prev) => prev.filter((x) => x.id !== inf.id));
    if (sel?.id === inf.id) setSel(null);
    if (editId === inf.id) { setEditId(null); setNuevo(false); }
    toast.mostrar(`Se eliminó el informe ${inf.id}.`);
  };

  const guardarPerfilFirmaCoordinador = (datosCoord) => {
    if (!datosCoord?.nombre || typeof setEmpresaConfig !== "function") return;
    setEmpresaConfig((prev) => guardarFirmaCoordinador(prev, datosCoord));
    if (datosCoord.firmaImg) {
      toast.exito(`Firma de ${datosCoord.nombre} guardada. Se firmará automáticamente en sus informes.`);
    }
  };

  const quitarPerfilFirmaCoordinador = (datosCoord) => {
    if (!datosCoord?.nombre || typeof setEmpresaConfig !== "function") return;
    setEmpresaConfig((prev) => quitarFirmaCoordinador(prev, datosCoord));
    toast.mostrar(`Se quitó la firma automática de ${datosCoord.nombre}.`);
  };

  const cambiarCoordinadorEnInformeAbierto = (nuevoCoord) => {
    if (!sel) return;
    const personalActualizado = aplicarCoordinadorAPersonal(sel.personal, nuevoCoord);
    const actualizado = {
      ...sel,
      personal: personalActualizado,
      coordinador: nuevoCoord || null,
    };
    setSel(actualizado);
    setInformes((prev) => prev.map((item) => (
      item.id === sel.id
        ? { ...item, personal: personalActualizado, coordinador: nuevoCoord || null }
        : item
    )));
  };
  const { envios: enviosFirma, recargar: recargarEnviosFirma } = useEnviosFirma(sel && !nuevo && !editId ? sel.id : null, {
    onFirmado: (e) => toast.exito(`${e.firmanteNombre || "El cliente"} firmó el recibido del informe ${e.numero || ""}.`),
  });
  // Para la marca de «Firmado» en la lista de informes.
  const estadosFirma = useEstadosFirmaInformes(!sel && !nuevo && !editId);
  const [modalCotizacion,setModalCotizacion]=useState(false);
  const [cotizacionModalData,setCotizacionModalData]=useState(null);
  const fotoRefs=useRef({});

  // La descripcion arranca con el texto de mantenimiento que se repite en casi
  // todos los informes. Es solo el punto de partida: se edita encima y lo
  // escrito manda. Las actividades que llegan de la bitacora de la obra traen
  // su propia descripcion y no pasan por aqui.
  const emptyActividad = crearActividadVacia;
  // `agregada` marca las filas que puso la persona a mano en el informe, para
  // conservarlas cuando se resincroniza con la obra. Arranca en modo lista:
  // lo normal es elegir a alguien registrado, no escribirlo.
  const emptyPersona=()=>({empleadoId:"",cargo:"",nombre:"",turno1:"",turno2:"",manual:false,agregada:true});

  // Normaliza y asocia una obra con un registro de horario
  const coincideObra = (h, oId) => {
    if (!h || !oId) return false;
    const target = String(oId).trim().toUpperCase();
    const hId = String(h.obraId || h.obra || "").trim().toUpperCase();
    if (hId === target) return true;
    if (hId.startsWith(target + " ") || hId.startsWith(target + "·") || hId.startsWith(target + " -")) return true;
    return false;
  };

  // Resuelve un empleado por id, cédula o nombre
  const resolverEmpleado = useCallback((eid) => {
    if (!eid) return null;
    if (typeof eid === "object" && eid !== null) {
      if (eid.nombre) return eid;
      const subId = eid.id || eid.empleadoId;
      if (subId) return resolverEmpleado(subId);
    }
    const raw = String(eid).trim();
    const lower = raw.toLowerCase();
    return (
      empleados.find((e) => e && String(e.id).trim() === raw) ||
      empleados.find((e) => e && String(e.id).trim().toLowerCase() === lower) ||
      empleados.find((e) => e && String(e.cedula).trim() === raw) ||
      empleados.find((e) => e && e.nombre && e.nombre.trim().toLowerCase() === lower) ||
      null
    );
  }, [empleados]);

  // Se memoriza porque dos efectos la usan para rellenar el personal: sin esto
  // seria una funcion distinta en cada render y los efectos no podrian
  // declararla como dependencia sin volver a correr sin parar.
  const buildPersonalDesdeObra=useCallback((obraId,periodoInicio,periodoFin,prevPersonal=[])=>{
    if(!obraId) return prevPersonal || [];
    const obraSel = obras.find(o=>o.id===obraId);

    // Todos los horarios registrados para esta obra
    const horariosTodosObra = horarios.filter(h => coincideObra(h, obraId));

    // Horarios dentro del período del informe (para saber los turnos específicos de esos días)
    const horariosPeriodo = horariosTodosObra.filter(h =>
      (!periodoInicio || h.fecha>=periodoInicio) &&
      (!periodoFin || h.fecha<=periodoFin)
    );

    // Personal asignado directamente a la obra (pestaña Personal en Obra)
    const idsDirectos = Array.isArray(obraSel?.empleados) ? obraSel.empleados : [];

    // Personal asignado por horarios (del período y de toda la obra)
    const idsHorariosPeriodo = horariosPeriodo.map(h => h.empleadoId).filter(Boolean);
    const idsHorariosTodos = horariosTodosObra.map(h => h.empleadoId).filter(Boolean);

    // Unificamos todo el personal de la obra
    const idsObra = [...new Set([
      ...idsHorariosPeriodo,
      ...idsDirectos,
      ...idsHorariosTodos,
    ])];

    const vinculados = idsObra.map((eid)=>{
      const emp = resolverEmpleado(eid);
      const empIdReal = emp?.id || (typeof eid === "string" ? eid : "");
      const empNombreReal = emp?.nombre || (typeof eid === "string" && !eid.startsWith("EMP-") ? eid : "");

      const prev = (prevPersonal || []).find(p =>
        (empIdReal && p.empleadoId === empIdReal) ||
        (empNombreReal && p.nombre && p.nombre.trim().toLowerCase() === empNombreReal.trim().toLowerCase())
      ) || {};

      // Turnos en el período del informe
      const turnosPeriodo = [...new Set(
        horariosPeriodo
          .filter(h => (empIdReal && h.empleadoId === empIdReal) || (emp?.id && h.empleadoId === emp.id))
          .map(h => fmtTurno12(h.turno))
          .filter(Boolean)
      )];

      // Turnos históricos o habituales en la obra si no hay en ese rango exacto
      const turnosHistoricos = [...new Set(
        horariosTodosObra
          .filter(h => (empIdReal && h.empleadoId === empIdReal) || (emp?.id && h.empleadoId === emp.id))
          .map(h => fmtTurno12(h.turno))
          .filter(Boolean)
      )];

      const turnosElegidos = turnosPeriodo.length ? turnosPeriodo : turnosHistoricos;

      return {
        empleadoId: empIdReal,
        cargo: String(prev.cargo || emp?.cargo || 'INSTALADOR').trim().toUpperCase(),
        nombre: empNombreReal || prev.nombre || '',
        turno1: prev.turno1 || turnosElegidos[0] || '',
        turno2: prev.turno2 || turnosElegidos[1] || '',
        manual: false,
      };
    }).filter(v => v.nombre || v.empleadoId);

    // Las filas agregadas a mano se conservan, sean de alguien registrado o
    // escritas a pulso. Se descartan las que dupliquen a un vinculado.
    const yaVinculado = new Set(vinculados.map((v)=>v.empleadoId || v.nombre));
    const agregadas = (prevPersonal || []).filter((p)=>
      (p.agregada || (p.manual && !p.empleadoId)) && !yaVinculado.has(p.empleadoId) && !yaVinculado.has(p.nombre)
    );
    return [...vinculados, ...agregadas];
  },[obras,resolverEmpleado,horarios]);

  // Escala tipografica del documento impreso, en pixeles a 96 ppp (1 pt = 1,33
  // px). Son los mismos valores del documento de cotizacion, que es el formato
  // mejor resuelto de la casa: cuerpo 11,5 y titulo 17.
  //
  // El titulo del informe llego a ser MAS PEQUEÑO que el texto del cuerpo y se
  // sostenia solo por las mayusculas; el primer arreglo se paso al otro lado y
  // dejo la hoja basta. Cada nivel pesa distinto, pero sin gritar.
  const T = {
    titulo: 15,      // ~11 pt · el elemento dominante de la hoja
    seccion: 10,     // ~7,5 pt · "REGISTRO FOTOGRÁFICO", cabecera de tabla
    cuerpo: 10,      // ~7,5 pt · valores y parrafos
    // El rotulo va al MISMO tamaño que el cuerpo, como el `card-label` de la
    // cotizacion. Hacerlo mas pequeño abria un salto que se veia raro: el
    // rotulo en letra diminuta al lado de un parrafo grande. Lo que lo
    // distingue es el gris, las mayusculas y el espaciado entre letras, no el
    // tamaño.
    etiqueta: 10,
    pie: 9,          // ~7 pt  · comentarios de foto y datos de la firma
  };
  // El mismo gris de los rotulos de la cotizacion. Separa "que campo es" de
  // "que dice el campo" sin depender solo de la negrita y el fondo gris.
  const GRIS_ROTULO = "#6B6B6B";
  // Borde suave, tambien de la cotizacion: el #ccc de antes pesaba mas que el
  // texto y la hoja parecia una cuadricula.
  const BORDE = "#ddd";

  // Arranca con la obra mas nueva, que es la que casi siempre se busca.
  const firstObraId = obrasMasNuevasPrimero(obras)[0]?.id || "";

  // El informe no se escribe desde cero: la persona que estuvo en la obra ya
  // dejo el avance del dia con sus fotos en la pestana «Avance y fotos». Aqui
  // solo se traen los registros que caen dentro del periodo del informe.
  const actividadesDesdeObra = (obraId, desde, hasta)=>{
    const obraSel = obras.find(o=>o.id===obraId);
    if(!obraSel) return [];
    return bitacoraAActividades(registrosDelPeriodo(obraSel.bitacora, desde, hasta));
  };

  const normalizeInformeActividades = normalizarActividadesInforme;

  const buildInformeForm = (data={})=>{
    // Se resuelve la obra aqui y se traen sus datos de una: el efecto que
    // rellenaba estos campos solo corre cuando cambian las obras, no al
    // abrir un informe nuevo, y el proyecto quedaba en blanco.
    const obraBase = obras.find((o)=>o.id===(data.obraId ?? firstObraId)) || obras[0] || null;

    // En un informe nuevo el periodo se deduce de la bitacora de la obra o sus horarios
    const registrosObra = normalizarBitacora(obraBase?.bitacora);
    const fechasAvance = registrosObra.map((r)=>r.fecha).filter(Boolean);
    const fechasHorarios = (horarios || [])
      .filter((h) => coincideObra(h, obraBase?.id))
      .map((h) => h.fecha)
      .filter(Boolean);
    const todasFechas = [...fechasAvance, ...fechasHorarios].sort();
    const periodoInicio = data.periodoInicio ?? todasFechas[0] ?? today();
    const periodoFin = data.periodoFin ?? todasFechas[todasFechas.length-1] ?? today();

    // Si el informe ya venia con actividades escritas (se esta editando), se
    // respetan. Si es nuevo, se llena con lo que se alimento en la obra.
    const traeActividadesPropias = (Array.isArray(data.actividades) && data.actividades.length)
      || data.actividad || data.descripcion || data.observaciones
      || (Array.isArray(data.fotos) && data.fotos.length);
    const desdeObra = traeActividadesPropias
      ? []
      : actividadesDesdeObra(obraBase?.id, periodoInicio, periodoFin);

    const cotBase = cotizaciones.find((c) => c.id === (data.cotizacionId || obraBase?.cotizacionId))
      || (obraBase?.cliente ? cotizaciones.find((c) => c.cliente && normalizarRazonSocial(c.cliente) === normalizarRazonSocial(obraBase.cliente)) : null);

    const personalInicial = Array.isArray(data.personal) && data.personal.length
      ? data.personal
      : (obraBase ? buildPersonalDesdeObra(obraBase.id, periodoInicio, periodoFin, []) : []);
    const coordinadorInicial = extraerCoordinadorDeInforme(
      { ...data, personal: personalInicial },
      { empleados, empresaConfig }
    ) || (!data.id
      ? detectarCoordinadorEnSesion({
          membresia: ctx?.membresia,
          authUserEmail: ctx?.authUserEmail,
          empleados,
          empresaConfig,
        })
      : null);

    return {
    obraId:data.obraId ?? obraBase?.id ?? firstObraId,
    cotizacionId:data.cotizacionId ?? cotBase?.id ?? obraBase?.cotizacionId ?? "",
    cotizacionNumero:data.cotizacionNumero ?? cotBase?.numero ?? "",
    // Se acomodan al traerlos: las obras cargadas antes del cambio tienen
    // el proyecto y la ciudad en minuscula, y el informe los imprime tal cual.
    proyecto:normalizarMayusculas(data.proyecto ?? obraBase?.proyecto ?? ""),
    localizacion:normalizarMayusculas(data.localizacion ?? obraBase?.ciudad ?? ""),
    fechaInforme:data.fechaInforme ?? today(),
    periodoInicio,
    periodoFin,
    personal: personalVisibleEnInforme(personalInicial),
    coordinador: coordinadorInicial,
    recomendaciones:data.recomendaciones ?? DEFAULT_INFORME_RECOMENDACIONES,
    actividades:desdeObra.length ? desdeObra : normalizeInformeActividades(data),
    };
  };

  // Obra que llega desde el detalle de obra ("Crear informe"). Se lee al
  // montar, asi el formulario abre ya con esa obra y sus datos.
  const obraSolicitada = intencion?.pantalla==="informes" ? intencion.obraId : null;
  const [form,setForm]=useState(()=>buildInformeForm(obraSolicitada?{
    obraId:obraSolicitada,
    ...(intencion?.itemDesc ? {
      actividades: [construirActividadDesdeItemCot({
        desc: intencion.itemDesc,
        cant: intencion.itemCant || 1,
        unit: intencion.itemUnit || "Und",
      })],
    } : {}),
  }:{}));

  const obraSeleccionada = obras.find((x) => x.id === form.obraId) || null;
  const informesDeEstaObra = (informes || []).filter((inf) => inf?.obraId && inf.obraId === form.obraId);
  const cotizacionVinculadaForm = cotizaciones.find((c) => c.id === form.cotizacionId)
    || (form.cotizacionNumero ? cotizaciones.find((c) => c.numero === form.cotizacionNumero) : null)
    || cotizaciones.find((c) => c.id === obraSeleccionada?.cotizacionId)
    || (obraSeleccionada?.cliente ? cotizaciones.find((c) => c.cliente && normalizarRazonSocial(c.cliente) === normalizarRazonSocial(obraSeleccionada.cliente)) : null);
  const itemsCotizacionForm = cotizacionVinculadaForm
    ? normalizeProposalItems((getQuoteActiveProposal(cotizacionVinculadaForm) || {}).items || cotizacionVinculadaForm.items || [])
    : [];

  // El aviso de acta es únicamente informativo; nunca bloquea a los usuarios.
  const { estados: estadosActas, listo: estadosActasListos } = useEstadosFirmaActas();
  const motivoActa = obraSeleccionada ? motivoActaPendiente(obraSeleccionada, estadosActas) : "";
  const faltaActaEnObra = !editId && Boolean(obraSeleccionada) && estadosActasListos && Boolean(motivoActa);
  const avisoActa = faltaActaEnObra ? textoActaPendiente(obraSeleccionada, estadosActas) : "";

  // La intencion se descarta al salir de la pantalla, para que al volver por
  // el menu no se reabra el formulario.
  useEffect(()=>()=>limpiarIntencion("informes"),[limpiarIntencion]);
  useEffect(() => {
    if (intencion?.pantalla === "informes" && intencion?.obraId) {
      setEditId(null);
      setSel(null);
      fotoRefs.current = {};
      setForm(buildInformeForm({
        obraId: intencion.obraId,
        ...(intencion.itemDesc ? {
          actividades: [construirActividadDesdeItemCot({
            desc: intencion.itemDesc,
            cant: intencion.itemCant || 1,
            unit: intencion.itemUnit || "Und",
          })],
        } : {}),
      }));
      setNuevo(true);
    }
  }, [intencion]); // eslint-disable-line react-hooks/exhaustive-deps




  useEffect(()=>{
    if(!obras.length) return;
    setForm(prev=>{
      const obraSel = obras.find(o=>o.id===prev.obraId) || obras[0];
      if(!obraSel) return prev;
      const nextProyecto = normalizarMayusculas(prev.proyecto || obraSel.proyecto || '');
      const nextLocal = normalizarMayusculas(prev.localizacion || obraSel.ciudad || '');
      const nextPersonal = buildPersonalDesdeObra(obraSel.id, prev.periodoInicio, prev.periodoFin, prev.personal);
      const sameProyecto = nextProyecto===prev.proyecto;
      const sameLocal = nextLocal===prev.localizacion;
      const samePersonal = JSON.stringify(nextPersonal)===JSON.stringify(prev.personal);
      if(sameProyecto && sameLocal && samePersonal && obraSel.id===prev.obraId) return prev;
      return {...prev,obraId:obraSel.id,proyecto:nextProyecto,localizacion:nextLocal,personal:nextPersonal};
    });
    // buildPersonalDesdeObra ya cambia cuando cambian empleados u horarios, asi
    // que nombrarla cubre lo mismo que listarlos aqui otra vez.
  },[obras,buildPersonalDesdeObra]);

  useEffect(()=>{
    if(!form.obraId) return;
    const obraSel = obras.find(o=>o.id===form.obraId);
    setForm(prev=>{
      const nextPersonal = buildPersonalDesdeObra(prev.obraId, prev.periodoInicio, prev.periodoFin, prev.personal);
      const nextProyecto = normalizarMayusculas(prev.proyecto || obraSel?.proyecto || '');
      const nextLocal = normalizarMayusculas(prev.localizacion || obraSel?.ciudad || '');
      const samePersonal = JSON.stringify(nextPersonal)===JSON.stringify(prev.personal);
      if(samePersonal && nextProyecto===prev.proyecto && nextLocal===prev.localizacion) return prev;
      return {...prev,proyecto:nextProyecto,localizacion:nextLocal,personal:nextPersonal};
    });
  },[form.obraId,form.periodoInicio,form.periodoFin,obras,buildPersonalDesdeObra]);

  const updPersonal=(i,f,v)=>setForm(p=>({...p,personal:p.personal.map((x,j)=>j===i?{...x,[f]:v}:x)}));
  const updActividad=(ai,field,val)=>setForm(p=>({...p,actividades:p.actividades.map((a,i)=>i===ai?{...a,[field]:val}:a)}));

  // Actividades cuyo titulo se esta escribiendo a mano, por su posicion.
  const [escribiendoTitulo,setEscribiendoTitulo]=useState([]);
  const marcarLibre=(ai,libre)=>setEscribiendoTitulo((prev)=>
    libre ? [...new Set([...prev,ai])] : prev.filter((i)=>i!==ai));

  // El titulo de la actividad trae consigo sus textos (desde ítem de cotización o plantilla).
  const elegirTitulo=async(ai,valor)=>{
    if(valor==="__libre__"){ marcarLibre(ai,true); return; }
    marcarLibre(ai,false);

    // "— Elige el trabajo —": se limpia el titulo y se deja el resto como esta.
    if(!valor){ updActividad(ai,"titulo",""); return; }

    if(valor.startsWith("__cot__:")){
      const idxItem = Number(valor.slice("__cot__:".length));
      const itemCot = itemsCotizacionForm[idxItem];
      if(!itemCot) return;
      const act = form.actividades[ai] || {};
      if(!esTextoDePlantilla(act.actividadesRealizadas, act.descripcion)
         && (act.actividadesRealizadas || "").trim()
         && !(await confirmar(`¿Reemplazar el texto por el del ítem «${itemCot.desc}»?\n\nYa hay texto escrito en esta actividad.`))){
        updActividad(ai, "titulo", itemCot.desc || "");
        return;
      }
      const generada = construirActividadDesdeItemCot(itemCot, cotizacionVinculadaForm?.numero || "", act.fecha || form.fechaInforme || today());
      setForm(p=>({...p,actividades:p.actividades.map((a,i)=>i===ai?{
        ...a,
        titulo: generada.titulo,
        actividadesRealizadas: generada.actividadesRealizadas,
        descripcion: generada.descripcion,
        observaciones: a.observaciones || generada.observaciones,
      }:a)}));
      return;
    }

    const plantilla=buscarPlantillaActividad(valor);
    if(!plantilla){ updActividad(ai,"titulo",valor); return; }

    const act=form.actividades[ai]||{};
    if(!esTextoDePlantilla(act.actividadesRealizadas,act.descripcion)
       && !(await confirmar(`¿Reemplazar el texto por el de «${plantilla.titulo}»?\n\nYa hay texto escrito en esta actividad.`))){
      updActividad(ai,"titulo",valor);
      return;
    }

    setForm(p=>({...p,actividades:p.actividades.map((a,i)=>i===ai?{
      ...a,
      titulo:plantilla.titulo,
      actividadesRealizadas:plantilla.actividadesRealizadas,
      descripcion:plantilla.descripcion,
    }:a)}));
  };
  const updFotoAct=(ai,fi,field,val)=>setForm(p=>({...p,actividades:p.actividades.map((a,i)=>i===ai?{...a,fotos:a.fotos.map((ft,j)=>j===fi?{...ft,[field]:val}:ft)}:a)}));

  // Se reduce la imagen antes de guardarla: van como dataURL dentro del
  // informe y una foto de celular sin comprimir hace fallar el guardado.
  //
  // Se admiten VARIAS de una vez: en obra se toman diez o quince fotos y
  // subirlas de una en una -crear el recuadro, clic, buscar el archivo, y
  // otra vez- era el rato mas largo de hacer el informe. La primera ocupa el
  // recuadro donde se hizo clic y las demas van llenando los que esten
  // vacios; si se acaban, se crean.
  const [subiendoFotos,setSubiendoFotos]=useState(null);

  const quitarFotoAct=(ai,fi)=>{
    setForm(p=>({...p,actividades:p.actividades.map((a,i)=>{
      if(i!==ai) return a;
      return {...a,fotos:(a.fotos||[]).filter((_,idx)=>idx!==fi)};
    })}));
  };

  const cargarFotos=async(ai,archivos)=>{
    const lista=[...(archivos||[])].filter(Boolean);
    if(!lista.length)return;

    setSubiendoFotos({actividad:ai,hechas:0,total:lista.length});
    const imagenes=[];
    let fallidas=0;
    for(const archivo of lista){
      try{ imagenes.push(await leerImagenComprimida(archivo)); }
      catch{ fallidas+=1; }
      setSubiendoFotos({actividad:ai,hechas:imagenes.length+fallidas,total:lista.length});
    }
    setSubiendoFotos(null);

    if(imagenes.length){
      setForm(p=>({...p,actividades:p.actividades.map((a,i)=>{
        if(i!==ai)return a;
        const existentes=(a.fotos||[]).filter(f=>f.img);
        const nuevas=imagenes.map(img=>({img,comentario:""}));
        return {...a,fotos:[...existentes,...nuevas]};
      })}));
    }

    if(fallidas){
      window.alert(fallidas===lista.length
        ? "No se pudo cargar ninguna de esas fotos. Intenta con otras imágenes."
        : `Se subieron ${imagenes.length} fotos. ${fallidas} no se pudieron cargar.`);
    }
  };

  // Avances de la obra que caen en el periodo elegido. Se muestra el conteo en
  // pantalla para que la persona entienda por que el informe trae 3 y no 8:
  // casi siempre es que el periodo no cubre todas las fechas.
  const avancesDisponibles = actividadesDesdeObra(form.obraId, form.periodoInicio, form.periodoFin);
  const avancesTotalesObra = actividadesDesdeObra(form.obraId, null, null);

  const hayContenidoEscrito = form.actividades.some((a)=>
    a.titulo?.trim() || a.descripcion?.trim() || a.observaciones?.trim() || (a.fotos||[]).some((f)=>f.img)
  );

  // La bitacora de la obra no viene en la carga inicial: solo llega al abrir
  // la obra. Un informe nuevo hecho desde aqui, de una obra que no se abrio en
  // esta sesion, salia vacio y decia «No hay avances registrados». Se pide la
  // obra completa y, cuando llega, se arma el periodo y las actividades con
  // ella, siempre que no se haya escrito nada todavia.
  const obraDelFormParcial = obraSeleccionada?.__parcial === true;
  const esperandoBitacora = useRef("");
  useEffect(()=>{
    if(!nuevo || editId || !form.obraId) return;
    if(obraDelFormParcial){
      esperandoBitacora.current = form.obraId;
      asegurarDetalle("obras", form.obraId);
      return;
    }
    if(esperandoBitacora.current !== form.obraId) return;
    esperandoBitacora.current = "";
    if(hayContenidoEscrito) return;
    const armado = buildInformeForm({ obraId: form.obraId });
    fotoRefs.current={};
    setForm(p=>p.obraId!==armado.obraId ? p : ({
      ...p,
      periodoInicio:armado.periodoInicio,
      periodoFin:armado.periodoFin,
      personal:armado.personal,
      actividades:armado.actividades,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nuevo, editId, form.obraId, obraDelFormParcial]);

  // Trae los avances de la obra SIN duplicar ni pisar lo escrito.
  //
  // Cada avance viaja con la marca del registro del que salio
  // (`origenBitacoraId`), asi que se sabe cual ya esta en el informe. Se puede
  // pulsar el boton las veces que haga falta -se registro un avance mas en
  // campo y se quiere completar el informe- y solo entran los que faltan.
  //
  // Lo escrito a mano, que no tiene esa marca, no se toca nunca.
  const traerAvancesDeLaObra = ()=>{
    if(!avancesDisponibles.length){
      window.alert(
        "No hay avances registrados en esta obra dentro del período elegido.\n\n" +
        "Ve a Ejecución de obra → abre la obra → pestaña «Avance y fotos» y registra allí lo que se hizo, con las fotos.\n\n" +
        "Si ya los registraste, revisa que las fechas del período cubran esos días."
      );
      return;
    }

    const yaEstan = new Set(
      form.actividades.map((a)=>a.origenBitacoraId).filter(Boolean)
    );
    const nuevos = avancesDisponibles.filter((a)=>!yaEstan.has(a.origenBitacoraId));

    if(!nuevos.length){
      window.alert(
        `Los ${avancesDisponibles.length} avance(s) de la obra ya están en este informe.\n\n` +
        "No se agregó nada para no repetirlos. Si registras un avance nuevo en la obra, " +
        "vuelve a pulsar este botón y se añadirá solo ese."
      );
      return;
    }

    // Las actividades vacías que hubiera -las que se crean al abrir el
    // informe- estorban: se quitan para que no queden huecos en el documento.
    const propias = form.actividades.filter((a)=>
      a.origenBitacoraId
      || a.titulo?.trim() || a.descripcion?.trim() || a.observaciones?.trim()
      || (a.fotos||[]).some((f)=>f.img)
    );

    fotoRefs.current={};
    setForm(p=>({...p,actividades:[...propias,...nuevos]}));
    // Confirmacion de algo que salio bien: aviso flotante, no una hoja que
    // obliga a pulsar «Entendido».
    toast.exito(
      nuevos.length===avancesDisponibles.length
        ? `Se agregaron ${nuevos.length} avance(s) de la obra.`
        : `Se agregaron ${nuevos.length} avance(s) nuevo(s). Los otros ${avancesDisponibles.length-nuevos.length} ya estaban.`
    );
  };

  const abrirNuevoInformeRef = useRef(null);
  useEffect(()=>{ abrirNuevoInformeRef.current = abrirNuevoInforme; });

  // El editor y la vista de un informe reemplazan al listado dentro del mismo
  // <main>, que conservaba el scroll: «Editar» o «Ver» en un informe de abajo
  // abria a media pagina. Al cambiar de vista se empieza arriba.
  useEffect(()=>{
    if(nuevo || sel) scrollAppToTop("auto");
  }, [nuevo, editId, sel?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const enriquecerInforme = (inf) => {
    if (!inf) return inf;
    const obra = obras?.find((o) => o.id === inf.obraId);
    const cotVinc = cotizaciones?.find((c) => c.id === inf.cotizacionId)
      || (inf.cotizacionNumero ? cotizaciones?.find((c) => c.numero === inf.cotizacionNumero) : null)
      || (obra?.cotizacionId ? cotizaciones?.find((c) => c.id === obra.cotizacionId) : null)
      || (obra?.cliente ? cotizaciones?.find((c) => c.cliente && normalizarRazonSocial(c.cliente) === normalizarRazonSocial(obra.cliente)) : null);

    const nombreEscrito = inf.cliente || inf.contratante || obra?.cliente || "";
    // La razon social de la ficha manda sobre lo que se escribio a la carrera
    // en la obra o en el informe: en la hoja que se le entrega al cliente va
    // su nombre legal completo -«INTECKNO S.A.S», no «INTECKNO»-.
    const ficha = clienteDeObra(clientes, obra || { cliente: nombreEscrito, nit: inf.nit });
    const clienteFinal = ficha?.nombre || nombreEscrito;
    const cotNumFinal = inf.cotizacionNumero || cotVinc?.numero || cotVinc?.id || obra?.cotizacionId || "";

    // La localizacion llevaba solo la ciudad. Se le antepone la direccion -la
    // de la obra si la tiene, si no la de la ficha del cliente- sin pisar lo
    // que alguien haya escrito ahi.
    const direccion = String(obra?.direccion || ficha?.direccion || "").trim();
    const localizacionFinal = (() => {
      const actual = String(inf.localizacion || "").trim();
      if (!direccion) return actual;
      if (actual.toUpperCase().includes(direccion.toUpperCase())) return actual;
      return [direccion, actual].filter(Boolean).join(", ");
    })();

    const coordinadorEnriquecido = extraerCoordinadorDeInforme(inf, { empleados, empresaConfig });

    return {
      ...inf,
      cliente: clienteFinal,
      contratante: clienteFinal,
      localizacion: localizacionFinal,
      cotizacionNumero: cotNumFinal,
      cotizacionRef: inf.cotizacionRef || cotNumFinal,
      coordinador: coordinadorEnriquecido,
      // A quien proponer el envio a firma de recibido: quien recibe en la
      // obra, si no el contacto de la cotizacion, si no el del directorio.
      ...(() => {
        const contactoCelular = celularDeInforme({ obra: obra || { cliente: clienteFinal }, cotizacion: cotVinc, clientes });
        if (correoValido(inf.recibeEmail)) return { contactoEmail: normalizarCorreo(inf.recibeEmail), contacto: inf.recibeNombre || "", contactoCelular };
        const d = destinatarioDeInforme({ obra: obra || { cliente: clienteFinal }, cotizacion: cotVinc, clientes });
        return { contactoEmail: d.email, contacto: d.nombre, contactoCelular };
      })(),
    };
  };

  // El PDF sale por la impresion del navegador, no fotografiando la pantalla.
  //
  // Antes descargarInformePdf dibujaba el informe con html2canvas a escala 2
  // -192 puntos por pulgada- y lo guardaba como JPEG, asi que el PDF era una
  // foto del documento: el texto dejaba de ser texto y se veia pixelado al
  // ampliarlo o al imprimirlo. Desde la pestaña de impresion, «Guardar como
  // El envio firmado del informe, si lo hay. Del informe abierto ya se tiene;
  // desde la lista se consulta en el momento.
  const envioFirmadoDe = async (inf) => {
    const lista = inf?.id === sel?.id && enviosFirma.length
      ? enviosFirma
      : await listarEnviosFirma("informe", inf?.id).catch(() => []);
    return lista.find((e) => e.estado === "firmado") || null;
  };

  // La misma firma, para la vista en pantalla: lo que se ve antes de imprimir
  // tiene que ser lo que sale impreso.
  const [firmaActa, setFirmaActa] = useState(null);
  useEffect(() => {
    let vivo = true;
    setFirmaActa(null);
    if (!sel?.obraId) return undefined;
    firmaDelActaDeLaObra(sel).then((f) => { if (vivo) setFirmaActa(f); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.id, sel?.obraId]);

  // La firma del ACTA de entrega de la obra del informe, si ya esta firmada.
  //
  // Quien recibe la obra y quien recibe el informe son la misma persona, asi
  // que esa firma vale para los dos documentos: el informe deja de salir con
  // la casilla en blanco para completarla a mano. Se mira de la ultima acta
  // hacia atras, que es la que corresponde a la entrega mas reciente.
  //
  // Si no hay conexion o la obra no tiene acta firmada, devuelve null y el
  // informe sale como siempre, con sus rayas.
  const firmaDelActaDeLaObra = async (inf) => {
    const obra = obras?.find((o) => o.id === inf?.obraId);
    const actas = normalizarActas(obra);
    for (let i = actas.length - 1; i >= 0; i -= 1) {
      const envios = await listarEnviosFirma("acta", actas[i].id).catch(() => []);
      const firmada = envios.find((e) => e.estado === "firmado");
      if (firmada) return firmada;
    }
    return null;
  };

  // El informe con sus actividades y fotos. Desde la lista llega el registro
  // de la carga inicial, que no las trae: sin esto el PDF salia solo con el
  // texto de la primera actividad y sin el registro fotografico.
  // Devuelve null si todavia no se pudo traer: mejor no generar que entregar
  // un informe incompleto.
  const informeCompleto = async (inf) => {
    if (!inf?.id || inf.__parcial !== true) return inf;
    const traido = await asegurarDetalle("informes", inf.id);
    if (traido) return traido;
    const enEstado = informes.find((x) => x.id === inf.id);
    if (enEstado && enEstado.__parcial !== true) return enEstado;
    window.alert("Todavía se están cargando las fotos de este informe. Intenta de nuevo en unos segundos.");
    return null;
  };

  // El PDF que se le envia al cliente sale de `sel`: tiene que estar completo.
  // Solo al enviar a firma se solicita el correo si falta; guardar, imprimir y
  // descargar PDF nunca bloquean a los usuarios.
  const abrirEnvioFirma = async () => {
    const completo = await informeCompleto(sel);
    if (!completo) return;
    if (completo !== sel) setSel(completo);
    const listo = enriquecerInforme(completo);
    if (!correoValido(listo.contactoEmail)) {
      setPidiendoQuienRecibe("firma");
      return;
    }
    setModalFirma(true);
  };

  const descargarPdf = async (infEntrada = sel) => {
    if (!infEntrada || generandoPdf) return;
    const inf = await informeCompleto(infEntrada);
    if (!inf) return;
    const listo = enriquecerInforme(inf);
    setGenerandoPdf(true);
    try {
      const firmado = await envioFirmadoDe(inf);
      const firmaCliente = firmado || (await firmaDelActaDeLaObra(listo));
      if (firmado) {
        // Genera el nuevo diseño nítido a 336 DPI PNG con las firmas del
        // coordinador SST y del cliente ya estampadas, y adjunta la constancia
        // oficial de recepción electrónica al final.
        const { blob } = await generarInformePdf(listo, { empresaConfig, firmaImg, firmaCliente });
        const bytesNuevo = new Uint8Array(await blob.arrayBuffer());
        descargarBlob(await armarPdfConConstancia(bytesNuevo, firmado), nombreConConstancia(firmado));
      } else {
        await descargarInformePdf(listo, { empresaConfig, firmaImg, firmaCliente });
      }
    } catch (fallo) {
      console.error("Error al generar PDF del informe:", fallo);
      window.alert(fallo?.message || "No se pudo generar el PDF.");
    } finally {
      setGenerandoPdf(false);
    }
  };

  // El mismo informe en Word, para editarlo, con las firmas que tenga. La
  // libreria de Word se trae solo al pedirla.
  const [generandoWord, setGenerandoWord] = useState(false);
  const descargarWord = async (infEntrada = sel) => {
    if (!infEntrada || generandoWord) return;
    setGenerandoWord(true);
    try {
      const inf = await informeCompleto(infEntrada);
      if (!inf) return;
      const listo = enriquecerInforme(inf);
      const firmaCliente = (await envioFirmadoDe(inf)) || (await firmaDelActaDeLaObra(listo));
      const { generarInformeWord } = await import("../../lib/word/informeWord");
      const { blob, nombre } = await generarInformeWord(listo, { empresaConfig, firmaImg, firmaCliente });
      descargarBlob(blob, nombre);
    } catch (fallo) {
      console.error("Error al generar el Word del informe:", fallo);
      window.alert("No se pudo generar el Word. Inténtalo de nuevo.");
    } finally {
      setGenerandoWord(false);
    }
  };

  const imprimirInforme = async (infEntrada = sel) => {
    if (!infEntrada) return;
    const inf = await informeCompleto(infEntrada);
    if (!inf) return;
    const listo = enriquecerInforme(inf);
    const firmaCliente = (await envioFirmadoDe(inf)) || (await firmaDelActaDeLaObra(listo));
    const html = buildInformePrintHtml(listo, { empresaConfig, firmaImg, firmaCliente });
    openPrintTab(
      html,
      nombreDocumento("Informe de actividades", [
        listo?.id || listo?.numero,
        listo?.proyecto,
        listo?.cliente,
      ])
    );
  };

  // En la barra superior, que no se mueve al bajar:
  //   - en el listado, la pildora oscura de crear;
  //   - con un informe abierto, Volver, Editar, Imprimir y Descargar PDF.
  //     Antes iban en la cabecera del informe y se perdian al bajar por el
  //     documento.
  // Las acciones leen la version vigente de cada funcion por medio de la ref.
  const viendoInforme = Boolean(sel && !nuevo && !editId);
  const accionesInformeRef = useRef({});
  useEffect(() => {
    accionesInformeRef.current = {
      editar: () => editarInforme(sel),
      imprimir: () => imprimirInforme(sel),
      descargar: () => descargarPdf(sel),
      word: () => descargarWord(sel),
      enviarFirma: () => abrirEnvioFirma(),
      eliminar: () => eliminarInforme(sel),
    };
  });
  useAccionesPantalla(
    (!sel && !nuevo && !editId) ? (
      <Button variante="oscuro" tam="sm" icono="mas" onClick={() => abrirNuevoInformeRef.current()}>
        Nuevo informe
      </Button>
    ) : viendoInforme ? (
      <div style={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "nowrap" }}>
        <Button variante="texto" tam="sm" icono="flechaIzq" onClick={() => setSel(null)}>Informes</Button>
        <Button variante="texto" tam="sm" onClick={() => accionesInformeRef.current.editar()}>Editar</Button>
        <Button variante="texto" tam="sm" onClick={() => accionesInformeRef.current.imprimir()} title="Abre la pestaña de impresión del navegador">
          Imprimir
        </Button>
        <Button variante="texto" tam="sm" onClick={() => accionesInformeRef.current.enviarFirma()} title="Envía el informe al cliente para que firme el recibido">
          Enviar para firma
        </Button>
        {puedeEliminar && (
          <Button variante="texto" tam="sm" icono="papelera" title="Eliminar este informe"
            style={{ color: "var(--danger, #b3261e)" }}
            onClick={() => accionesInformeRef.current.eliminar()}>
            Eliminar
          </Button>
        )}
        <Button variante="texto" tam="sm" icono="documento" disabled={generandoWord}
          onClick={() => accionesInformeRef.current.word()} title="Descargar el informe en Word para editarlo">
          {generandoWord ? "Generando…" : "Word"}
        </Button>
        <Button
          variante="oscuro"
          tam="sm"
          icono="descargar"
          style={{ marginLeft: 6 }}
          disabled={generandoPdf}
          onClick={() => accionesInformeRef.current.descargar()}
          title="Descarga el informe oficial en PDF directamente"
        >
          {generandoPdf ? "Generando…" : enviosFirma.some((e) => e.estado === "firmado") ? "Descargar PDF firmado" : "Descargar PDF"}
        </Button>
      </div>
    ) : null,
    [sel, nuevo, editId, generandoPdf, generandoWord, enviosFirma]
  );
  useTituloPantalla(viendoInforme ? `Informe ${String(sel?.id || sel?.numero || "").trim()}`.trim() : null);

  const abrirNuevoInforme = ()=>{
    setEditId(null);
    setSel(null);
    fotoRefs.current={};
    setForm(buildInformeForm());
    setNuevo(true);
  };

  const editarInforme = async (inf)=>{
    // Las fotos no vienen en la carga inicial. Se piden ANTES de llenar el
    // formulario: con las actividades vacias, guardar borraria el registro
    // fotografico entero.
    const completo = (await asegurarDetalle("informes", inf.id)) || inf;
    setEditId(completo.id);
    fotoRefs.current={};
    setForm(buildInformeForm(completo));
    setSel(completo);
    setNuevo(true);
  };

  // Quien recibe segun el formulario: lo escrito, o lo que propone el sistema
  // (la obra, la cotizacion o el directorio) mientras no se haya tocado.
  const recibeDelFormulario = () => {
    const obraAct = obras?.find((o) => o.id === form.obraId);
    const cotVinc = cotizaciones?.find((c) => c.id === form.cotizacionId)
      || (form.cotizacionNumero ? cotizaciones?.find((c) => c.numero === form.cotizacionNumero) : null)
      || (obraAct?.cotizacionId ? cotizaciones?.find((c) => c.id === obraAct.cotizacionId) : null);
    const sugerido = destinatarioDeInforme({
      obra: obraAct || { cliente: form.cliente || form.contratante || "" },
      cotizacion: cotVinc,
      clientes,
    });
    return { email: form.recibeEmail ?? sugerido.email, nombre: form.recibeNombre ?? sugerido.nombre };
  };

  // Un segundo clic en «Guardar» antes de cerrar el editor creaba otro
  // informe igual.
  const guardandoRef = useRef(false);

  const guardar=async()=>{
    if (guardandoRef.current) return;
    // Guardar a mitad de la carga dejaba fuera las fotos que faltaban: se
    // agregan al formulario cuando terminan, despues de haber guardado.
    if (subiendoFotos) {
      toast.mostrar(`Espera a que terminen de cargar las fotos (${subiendoFotos.hechas} de ${subiendoFotos.total}).`);
      return;
    }
    guardandoRef.current = true;
    try {
      await guardarInforme();
    } finally {
      setTimeout(() => { guardandoRef.current = false; }, 800);
    }
  };

  const guardarInforme=async()=>{
    // Alerta de acta de entrega (FORM-SST-89): solo informativa, nunca bloquea el guardado.
    if (faltaActaEnObra && obraSeleccionada) {
      toast.mostrar(avisoActa);
    }

    // Correo de quien recibe y múltiples informes por obra: nunca bloquean al usuario.
    const recibe = recibeDelFormulario();
    const evaluacion = evaluarGuardadoInforme({
      informes,
      form,
      editId,
      recibeEmail: recibe.email,
    });
    if (evaluacion.formatoCorreoInvalido) {
      setIntentoGuardar(true);
      document.getElementById("informe-quien-recibe")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setIntentoGuardar(false);

    const actividades = normalizeInformeActividades(form);
    if (evaluacion.requiereConfirmarDuplicado && evaluacion.informeSimilar) {
      const repetido = evaluacion.informeSimilar;
      const crearOtro = await confirmar({
        titulo: "Ya existe un informe con estas mismas actividades",
        mensaje: `El informe ${repetido.id} de ${repetido.proyecto || repetido.cliente || "esta obra"} (${fmtPeriodo(repetido.periodoInicio, repetido.periodoFin) || "mismo período"}) ya registra este mismo contenido. ¿Deseas guardar otro informe adicional de todas formas?`,
        textoConfirmar: "Sí, guardar adicional",
        textoCancelar: `Ver ${repetido.id}`,
        destructivo: false,
        conGuardando: false,
      });
      if (!crearOtro) {
        setNuevo(false);
        setEditId(null);
        setSel(repetido);
        return;
      }
    }
    const prev = editId ? informes.find((item) => item.id === editId) : null;
    const miUserId = ctx?.membresia?.userId || null;
    const miNombre = resolverAutorGuardado(ctx?.membresia, prev?.modificadoPorNombre);
    const legacyActividad = actividades[0] || emptyActividad();
    // Se habia perdido en un cambio posterior a 645fbec y guardar lanzaba
    // ReferenceError: el informe no se guardaba.
    const obraIdNormalizado = form.obraId || null;
    const obraAct = obras?.find((o) => o.id === obraIdNormalizado);
    const cotVinc = cotizaciones?.find((c) => c.id === form.cotizacionId)
      || (form.cotizacionNumero ? cotizaciones?.find((c) => c.numero === form.cotizacionNumero) : null)
      || (obraAct?.cotizacionId ? cotizaciones?.find((c) => c.id === obraAct.cotizacionId) : null)
      || (obraAct?.cliente ? cotizaciones?.find((c) => c.cliente && normalizarRazonSocial(c.cliente) === normalizarRazonSocial(obraAct.cliente)) : null);

    const clienteFinal = form.cliente || form.contratante || obraAct?.cliente || "";
    const cotNumFinal = form.cotizacionNumero || cotVinc?.numero || cotVinc?.id || obraAct?.cotizacionId || "";
    const coordinadorFinal = form.coordinador?.nombre ? form.coordinador : null;
    const personalFinal = aplicarCoordinadorAPersonal(form.personal, coordinadorFinal);

    const inf={
      ...(editId
        ? {id:editId,...form,personal:personalFinal,coordinador:coordinadorFinal,obraId:obraIdNormalizado,cliente:clienteFinal,contratante:clienteFinal,cotizacionNumero:cotNumFinal,cotizacionRef:cotNumFinal,actividades,actividad:legacyActividad.titulo,descripcion:legacyActividad.descripcion,observaciones:legacyActividad.observaciones,fotos:legacyActividad.fotos}
        : {id:siguienteIdUnico(conRetirados(informes),"INF"),...form,personal:personalFinal,coordinador:coordinadorFinal,obraId:obraIdNormalizado,cliente:clienteFinal,contratante:clienteFinal,cotizacionNumero:cotNumFinal,cotizacionRef:cotNumFinal,actividades,actividad:legacyActividad.titulo,descripcion:legacyActividad.descripcion,observaciones:legacyActividad.observaciones,fotos:legacyActividad.fotos}),
      creadoPor: prev?.creadoPor || miUserId,
      creadoPorNombre: prev?.creadoPorNombre ? normalizarNombrePersona(prev.creadoPorNombre, "Camila Sepúlveda") : (resolverAutorGuardado(ctx?.membresia) || "Camila Sepúlveda"),
      creadoEn: prev?.creadoEn || new Date().toISOString(),
      modificadoPor: miUserId,
      modificadoPorNombre: miNombre || resolverAutorGuardado(ctx?.membresia, prev?.modificadoPorNombre) || "Camila Sepúlveda",
      modificadoEn: new Date().toISOString(),
    };
    setInformes(prevList=>editId ? prevList.map(item=>item.id===editId?{...item,...inf}:item) : [...prevList,inf]);
    // Quien recibe queda en la obra y sube al directorio de clientes solo cuando hay dato válido.
    const recibeNombre = normalizarNombrePropio(recibe.nombre || "");
    const recibeEmail = correoValido(recibe.email) ? normalizarCorreo(recibe.email) : "";
    if (obraAct && ((recibeEmail && obraAct.recibeEmail !== recibeEmail) || (recibeNombre && obraAct.recibeNombre !== recibeNombre))) {
      setObras((p) => p.map((o) => (o.id === obraAct.id ? {
        ...o,
        ...(recibeNombre ? { recibeNombre } : {}),
        ...(recibeEmail ? { recibeEmail } : {}),
      } : o)));
    }
    if (recibeEmail || recibeNombre) {
      setClientes?.((prevCli) => clientesConQuienRecibe(prevCli, obraAct || { cliente: clienteFinal }, { nombre: recibeNombre, email: recibeEmail }));
    }
    setNuevo(false);
    setEditId(null);
    setSel(inf);
  };

  const importarItemsDeCotizacion = async (itemsCot, cot) => {
    if (!itemsCot || !itemsCot.length) {
      window.alert("Esta cotización no tiene ítems registrados para importar.");
      return;
    }

    const tieneContenido = form.actividades.some((a) => a.titulo?.trim() || a.fotos?.length);
    if (tieneContenido && !(await confirmar(`¿Agregar ${itemsCot.length} actividades basadas en los ítems de la cotización ${cot?.numero || ""}?`))) {
      return;
    }

    const nuevas = itemsCot.map((it) => {
      const cantStr = `${it.cant || 1} ${it.unit || "Und"}`;
      return {
        titulo: it.desc || "Actividad cotizada",
        actividadesRealizadas: `Suministro e instalación de ${cantStr} de ${it.desc || "ítem contractual"}. Fijación, alineación e inspección técnica conforme a requerimiento.`,
        descripcion: `Trabajos ejecutados según las especificaciones técnicas de la cotización ${cot?.numero || ""}. Verificación de condiciones de anclaje y seguridad en alturas.`,
        observaciones: "Instalación completada y verificada.",
        fecha: form.fechaInforme || today(),
        fotos: [],
      };
    });

    setForm((prev) => {
      const soloVacia = prev.actividades.length === 1 && !prev.actividades[0].titulo?.trim() && !prev.actividades[0].fotos?.length;
      return {
        ...prev,
        actividades: soloVacia ? nuevas : [...prev.actividades, ...nuevas],
      };
    });

    toast.exito(`Se agregaron ${itemsCot.length} actividades al informe basadas en la cotización ${cot?.numero || ""}.`);
  };

  return(
    <div
      style={{
        maxWidth: 1360,
        margin: "0 auto",
        padding: isMobile ? "10px 8px 24px" : "14px 16px 28px",
        width: "100%",
        boxSizing: "border-box",
      }}
    >


      {obras.length===0 && (
        <AvisoFlujo
          tono="falta"
          titulo="Primero hay que crear la obra"
          pasos={[
            "Ve a Ejecución de obra y dale «+ Nueva Obra» (o aprueba la cotización, que la crea sola).",
            "Abre la obra y asigna el personal que trabajó.",
            "En la pestaña «Avance y fotos» registra qué se hizo cada día, con fotos y comentarios.",
            "Vuelve aquí: el informe se arma solo con todo eso.",
          ]}
          accion={
            <button
              onClick={()=>irAPantalla("obras")}
              style={{...B("#1d1d1f"),fontSize:11.5,padding:"8px 14px",flexShrink:0,alignSelf:"center"}}
            >
              Ir a Obras
            </button>
          }
        >
          Todavía no hay obras en el sistema, y el informe de actividades se hace sobre una obra.
        </AvisoFlujo>
      )}

      {nuevo&&(
        <div style={{marginBottom:28}}>
          <div style={{padding:"4px 4px 14px"}}>
            <h1 style={{margin:0,fontSize:18,fontWeight:700,letterSpacing:"-0.015em",lineHeight:1.25,color:"var(--text-primary)"}}>
              {editId ? "Editar informe" : "Nuevo informe"}
            </h1>
          </div>

          {/* Datos generales */}
          <section style={BLOQUE}>
          <TituloPaso as="h2" numero={1} style={{marginBottom:16}}>Datos generales</TituloPaso>
          <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr":"1fr 1fr",gap:14}}>
            <div><LBL>Obra asociada</LBL><select value={form.obraId} onChange={e=>{
              const nuevaObraId=e.target.value;
              const o=obras.find(x=>x.id===nuevaObraId);
              const nuevaCot = cotizaciones.find((c) => c.id === o?.cotizacionId)
                || (o?.cliente ? cotizaciones.find((c) => c.cliente && normalizarRazonSocial(c.cliente) === normalizarRazonSocial(o.cliente)) : null);
              // Al cambiar de obra se reencuadra el periodo con las fechas de
              // avance o de turnos de esa obra y se traen sus registros.
              const registros=normalizarBitacora(o?.bitacora);
              const fechasBitacora=registros.map(r=>r.fecha).filter(Boolean);
              const fechasHorarios=(horarios||[]).filter(h=>coincideObra(h, nuevaObraId)).map(h=>h.fecha).filter(Boolean);
              const todasFechas=[...fechasBitacora, ...fechasHorarios].sort();
              setForm(p=>{
                const inicio=todasFechas[0]||p.periodoInicio;
                const fin=todasFechas[todasFechas.length-1]||p.periodoFin;
                const traidas=actividadesDesdeObra(nuevaObraId,inicio,fin);
                const nuevoPersonal = buildPersonalDesdeObra(nuevaObraId,inicio,fin,[]);
                const nuevoCoord = extraerCoordinadorDeInforme({ personal: nuevoPersonal }, { empleados, empresaConfig });
                return {
                  ...p,
                  obraId:nuevaObraId,
                  cotizacionId:nuevaCot?.id || o?.cotizacionId || "",
                  cotizacionNumero:nuevaCot?.numero || "",
                  proyecto:normalizarMayusculas(o?.proyecto||""),
                  localizacion:normalizarMayusculas(o?.ciudad||""),
                  periodoInicio:inicio,
                  periodoFin:fin,
                  personal:personalVisibleEnInforme(nuevoPersonal),
                  coordinador:nuevoCoord || p.coordinador || null,
                  actividades:(!hayContenidoEscrito && traidas.length) ? traidas : p.actividades,
                };
              });
            }} style={CAMPO}>{obrasMasNuevasPrimero(obras).map(o=><option key={o.id} value={o.id}>{o.id} · {o.cliente}</option>)}</select>
              {!editId && informesDeEstaObra.length > 0 && (
                <div style={{ marginTop: 6, fontSize: 11.5, color: "var(--text-tertiary)", lineHeight: 1.45 }}>
                  Esta obra ya tiene {informesDeEstaObra.length} informe{informesDeEstaObra.length === 1 ? "" : "s"} ({informesDeEstaObra.map((i) => i.id).join(", ")}). Puedes crear todos los informes adicionales que necesites por actividad, frente o período.
                </div>
              )}
              {faltaActaEnObra && (
                <div style={{ marginTop: 8, padding: "10px 14px", borderRadius: 10, background: "var(--danger-bg)", color: "var(--danger-text)", fontSize: 12, lineHeight: 1.45 }}>
                  <strong>
                    {motivoActa === "sin-acta"
                      ? "Esta obra no tiene acta de entrega (FORM-SST-89)."
                      : "El cliente todavía no ha firmado el acta de entrega (FORM-SST-89)."}
                  </strong>{" "}
                  {AVISO_ACTA_SIN_FIRMAR}
                </div>
              )}
            </div>
            <div><LBL>Nombre del proyecto</LBL><input value={form.proyecto} onChange={e=>setForm(p=>({...p,proyecto:e.target.value}))} onBlur={e=>{const v=normalizarMayusculas(e.target.value);if(v!==form.proyecto)setForm(p=>({...p,proyecto:v}));}} autoCapitalize="characters" style={CAMPO}/></div>
            <div><LBL>Localización</LBL><input value={form.localizacion} onChange={e=>setForm(p=>({...p,localizacion:e.target.value}))} onBlur={e=>{const v=normalizarMayusculas(e.target.value);if(v!==form.localizacion)setForm(p=>({...p,localizacion:v}));}} autoCapitalize="characters" style={CAMPO}/></div>
            <div><LBL>Fecha del informe</LBL><input type="date" value={form.fechaInforme} onChange={e=>setForm(p=>({...p,fechaInforme:e.target.value}))} style={CAMPO}/></div>
            <div><LBL>Período desde</LBL><input type="date" value={form.periodoInicio} onChange={e=>setForm(p=>({...p,periodoInicio:e.target.value}))} style={CAMPO}/></div>
            <div><LBL>Período hasta</LBL><input type="date" value={form.periodoFin} onChange={e=>setForm(p=>({...p,periodoFin:e.target.value}))} style={CAMPO}/></div>
          </div>
          </section>

          {/* Quien recibe: opcional al guardar. Se usa cuando se envia a firma electronica. */}
          {(() => {
            const r = recibeDelFormulario();
            const emailEscrito = String(r.email || "").trim();
            const formatoInvalido = Boolean(emailEscrito) && !correoValido(emailEscrito);
            return (
              <section id="informe-quien-recibe" style={BLOQUE}>
                <TituloPaso as="h2" numero={2} style={{marginBottom:16}}>Quién recibe el informe</TituloPaso>
                <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr":"1fr 1fr",gap:14}}>
                  <div><LBL>Nombre de quien recibe</LBL>
                    <input value={r.nombre} onChange={e=>setForm(p=>({...p,recibeNombre:e.target.value,recibeEmail:p.recibeEmail ?? r.email}))}
                      onBlur={e=>setForm(p=>({...p,recibeNombre:normalizarNombrePropio(e.target.value)}))} placeholder="Residente o interventor de la obra" style={CAMPO}/>
                  </div>
                  <div><LBL>Correo de quien recibe</LBL>
                    <input type="email" inputMode="email" value={r.email} onChange={e=>setForm(p=>({...p,recibeEmail:e.target.value,recibeNombre:p.recibeNombre ?? r.nombre}))}
                      onBlur={e=>setForm(p=>({...p,recibeEmail:normalizarCorreo(e.target.value)}))} placeholder="residente@constructora.com (opcional)"
                      style={{...CAMPO,...(formatoInvalido && intentoGuardar ? {borderColor:"var(--danger, #b3261e)"} : {})}}/>
                    {formatoInvalido && intentoGuardar && (
                      <div style={{fontSize:12,color:"var(--danger, #b3261e)",marginTop:4}}>Revisa el formato del correo o déjalo vacío por ahora.</div>
                    )}
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Cotización de Referencia */}
          {(() => {
            const obraAct = obras.find((o) => o.id === form.obraId);
            const cotVinc = cotizaciones.find((c) => c.id === form.cotizacionId)
              || (form.cotizacionNumero ? cotizaciones.find((c) => c.numero === form.cotizacionNumero) : null)
              || cotizaciones.find((c) => c.id === obraAct?.cotizacionId)
              || (obraAct?.cliente ? cotizaciones.find((c) => c.cliente && normalizarRazonSocial(c.cliente) === normalizarRazonSocial(obraAct.cliente)) : null);

            return (
              <TarjetaCotizacionRef
                cotizacion={cotVinc}
                todasCotizaciones={cotizaciones}
                obra={obraAct}
                onSeleccionarCotizacion={(cotId) => {
                  const selCot = cotizaciones.find((c) => c.id === cotId);
                  setForm((p) => ({
                    ...p,
                    cotizacionId: selCot?.id || cotId || "",
                    cotizacionNumero: selCot?.numero || "",
                  }));
                }}
                onVerDetalle={() => {
                  setCotizacionModalData(cotVinc);
                  setModalCotizacion(true);
                }}
                onImportarItems={importarItemsDeCotizacion}
                numero={3}
              />
            );
          })()}

          {/* Coordinador de obra / SST con firma automática JPEG */}
          <PanelCoordinadorFirma
            coordinador={form.coordinador}
            empleados={empleados}
            empresaConfig={empresaConfig}
            isMobile={isMobile}
            onCambiarCoordinador={(nuevoCoord) => setForm((p) => ({ ...p, coordinador: nuevoCoord }))}
            onGuardarFirma={guardarPerfilFirmaCoordinador}
            onQuitarFirma={quitarPerfilFirmaCoordinador}
            numero={4}
          />

          {/* Personal */}
          <section style={BLOQUE}>
            {/* Titulo numerado y los botones debajo, a la izquierda: en la
                esquina derecha se veian perdidos. */}
            <TituloPaso as="h2" numero={5} style={{marginBottom:10}} acciones={
              <Button
                variante="secondary"
                tam="sm"
                onClick={() => {
                  setForm((p) => {
                    const nuevoPersonal = buildPersonalDesdeObra(p.obraId, p.periodoInicio, p.periodoFin, []);
                    const coordDetectado = extraerCoordinadorDeInforme({ personal: nuevoPersonal }, { empleados, empresaConfig });
                    return {
                      ...p,
                      personal: personalVisibleEnInforme(nuevoPersonal),
                      coordinador: p.coordinador?.nombre ? p.coordinador : (coordDetectado || null),
                    };
                  });
                }}
                title="Recargar el personal asignado a esta obra"
              >
                Sincronizar de la obra ({form.personal.length})
              </Button>
            }>Personal en obra</TituloPaso>
            {form.personal.length === 0 && (
              <div style={{ ...NOTA, padding: "18px 0", color: "var(--text-tertiary)" }}>
                No hay personal asignado a esta obra todavía. Sincroniza desde la obra o agrega personas a mano.
              </div>
            )}
            {form.personal.map((p, i) => {
              const empObj = empleados.find(x => x.id === p.empleadoId);
              const nombreDisplay = p.nombre || empObj?.nombre || "Técnico";
              const initials = (nombreDisplay.split(" ").map(w => w[0]).filter(Boolean).slice(0, 2).join("") || "TE").toUpperCase();

              return (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 32px", gap: 10, alignItems: "center", padding: "10px 0", borderTop: i === 0 ? "none" : "1px solid var(--separator)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                    <Av init={initials} size={28} color="#101828" />
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1, minWidth: 0 }}>
                      <select
                        value={p.manual ? "__manual__" : (p.empleadoId || "")}
                        onChange={e => {
                          const v = e.target.value;
                          if (v === "__manual__") {
                            setForm(pf => ({ ...pf, personal: pf.personal.map((x, j) => j === i ? { ...x, empleadoId: "", nombre: "", manual: true } : x) }));
                            return;
                          }
                          const emp = empleados.find(x => x.id === v);
                          setForm(pf => ({ ...pf, personal: pf.personal.map((x, j) => j === i ? {
                            ...x,
                            empleadoId: v,
                            nombre: emp?.nombre || "",
                            cargo: String(emp?.cargo || x.cargo || "").trim().toUpperCase(),
                            manual: false,
                          } : x) }));
                        }}
                        style={{ ...CAMPO, fontSize: 12, padding: "5px 8px" }}
                      >
                        <option value="">Seleccionar técnico…</option>
                        {empleados.filter(e => e.activo !== false).map(e => (
                          <option key={e.id} value={e.id}>{e.nombre}{e.cargo ? ` · ${String(e.cargo).toUpperCase()}` : ""}</option>
                        ))}
                        <option value="__manual__">Escribir a mano…</option>
                      </select>
                      {p.manual && (
                        <input
                          value={p.nombre}
                          onChange={e => updPersonal(i, "nombre", e.target.value)}
                          onBlur={e => { const v = normalizarNombrePropio(e.target.value); if (v !== p.nombre) updPersonal(i, "nombre", v); }}
                          placeholder="Nombre completo"
                          autoCapitalize="words"
                          style={{ ...CAMPO, fontSize: 12, padding: "5px 8px" }}
                        />
                      )}
                    </div>
                  </div>
                  <input value={p.cargo || ""} onChange={e => updPersonal(i, "cargo", e.target.value.toUpperCase())} onBlur={e => { const v = normalizarMayusculas(e.target.value); if (v !== p.cargo) updPersonal(i, "cargo", v); }} placeholder="CARGO TÉCNICO" style={{ ...CAMPO, fontSize: 12, padding: "5px 8px", textTransform: "uppercase" }} />
                  <button
                    type="button"
                    title="Quitar técnico"
                    onClick={() => setForm(pf => ({ ...pf, personal: pf.personal.filter((_, j) => j !== i) }))}
                    style={{ background: "transparent", border: "none", color: "var(--text-quaternary)", borderRadius: 6, cursor: "pointer", fontSize: 16, padding: 2, lineHeight: 1 }}
                    onMouseEnter={e => { e.currentTarget.style.color = "#d92d20"; }}
                    onMouseLeave={e => { e.currentTarget.style.color = "#98a2b3"; }}
                  >×</button>
                </div>
              );
            })}
            <Button variante="texto" tam="sm" icono="mas" style={{marginTop:6,marginLeft:-10}} onClick={()=>setForm(p=>({...p,personal:[...p.personal,emptyPersona()]}))}>
              Agregar persona
            </Button>
          </section>

          {/* Actividades */}
          <section style={BLOQUE}>
            <TituloPaso as="h2" numero={6} style={{marginBottom:10}} acciones={<>
                <Button variante="oscuro" tam="sm" icono="mas" onClick={()=>setForm(p=>({...p,actividades:[...p.actividades,emptyActividad()]}))}>
                  Agregar actividad
                </Button>
                <Button variante="secondary" tam="sm" onClick={traerAvancesDeLaObra}>
                  Traer avances de la obra ({avancesDisponibles.length})
                </Button>
              </>}>Actividades ejecutadas</TituloPaso>
            {avancesTotalesObra.length>avancesDisponibles.length && (
              <div style={{...NOTA,color:"var(--warning-text, #b54708)",marginBottom:4}}>
                Ojo: la obra tiene <strong>{avancesTotalesObra.length}</strong> avance(s) en total,
                pero solo <strong>{avancesDisponibles.length}</strong> caen entre el
                {" "}{fmtD(form.periodoInicio)} y el {fmtD(form.periodoFin)}. Amplía el período de
                arriba si quieres incluirlos todos.
              </div>
            )}
            {form.actividades.map((act,ai)=>(
              <div key={ai} style={{borderTop:"1px solid var(--separator)",paddingTop:22,marginTop:22}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
                  <div style={{fontSize:13,fontWeight:600,color:"var(--text-primary)"}}>Actividad {ai+1}</div>
                  {form.actividades.length>1&&<button onClick={()=>{
                    setForm(p=>({...p,actividades:p.actividades.filter((_,i)=>i!==ai)}));
                    // Las actividades se guardan por su posicion, asi que al
                    // quitar una hay que correr las de despues; si no, la
                    // marca de "titulo escrito a mano" se queda en la de al
                    // lado.
                    setEscribiendoTitulo((prev)=>prev
                      .filter((i)=>i!==ai)
                      .map((i)=>(i>ai ? i-1 : i)));
                  }} className="ui-btn ui-btn--texto ui-btn--sm">Eliminar</button>}
                </div>
                <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr":"1fr 190px",gap:14,marginBottom:12}}>
                  <div>
                    <LBL>Título / nombre de la actividad</LBL>
                    {/* Desplegable de verdad y no una lista de sugerencias.
                        Con la lista de sugerencias habia que BORRAR lo escrito
                        para volver a ver las opciones -solo enseña las que
                        empiezan por lo que hay puesto-, y ademas no se notaba
                        que aquello se pudiera desplegar. */}
                    <select
                      value={(() => {
                        if (escribiendoTitulo.includes(ai)) return "__libre__";
                        const idxCot = itemsCotizacionForm.findIndex(
                          (it) => String(it?.desc || "").trim().toLowerCase() === String(act.titulo || "").trim().toLowerCase()
                        );
                        if (idxCot >= 0) return `__cot__:${idxCot}`;
                        return buscarPlantillaActividad(act.titulo) ? act.titulo : "";
                      })()}
                      onChange={e=>elegirTitulo(ai,e.target.value)}
                      style={CAMPO}>
                      <option value="">— Elige el trabajo o ítem contratado —</option>
                      {itemsCotizacionForm.length > 0 && (
                        <optgroup label="Ítems contratados en cotización">
                          {itemsCotizacionForm.map((it, idx) => (
                            <option key={`cot-${idx}`} value={`__cot__:${idx}`}>
                              {it.desc} ({it.cant || 1} {it.unit || "Und"})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Plantillas de actividad">
                        {PLANTILLAS_ACTIVIDAD.map((p)=>(
                          <option key={p.titulo} value={p.titulo}>{p.titulo}</option>
                        ))}
                      </optgroup>
                      <option value="__libre__">Otro (lo escribo yo)</option>
                    </select>

                    {/* El campo de escribir solo aparece cuando hace falta:
                        si se eligio "Otro" o si lo que hay puesto no sale en
                        la lista -por ejemplo un informe de los de antes-. */}
                    {(escribiendoTitulo.includes(ai) || (act.titulo && !buscarPlantillaActividad(act.titulo) && !itemsCotizacionForm.some((it) => String(it?.desc || "").trim().toLowerCase() === String(act.titulo || "").trim().toLowerCase()))) && (
                      <input
                        value={act.titulo}
                        onChange={e=>updActividad(ai,"titulo",e.target.value)}
                        placeholder="Escribe el nombre de la actividad"
                        style={{...CAMPO,marginTop:6}}/>
                    )}
                  </div>
                  <div><LBL>Fecha de ejecución</LBL><input type="date" value={act.fecha||""} onChange={e=>updActividad(ai,"fecha",e.target.value)} style={CAMPO}/></div>
                </div>
                {/* Dos campos y no uno solo con los encabezados dentro: puestos
                    seguidos en el mismo recuadro se leian como un ladrillo, y
                    el rotulo de cada bloque ya lo pone la tabla del documento.

                    normalizarParrafos y no normalizarFrase: estos campos llevan
                    varios parrafos y el otro los aplasta en uno solo. */}
                <div style={{marginBottom:10}}><div style={ROTULO_CON_BOTONES}><LBL>Actividades realizadas</LBL><BotonCorregir valor={act.actividadesRealizadas||""} onChange={(v)=>updActividad(ai,"actividadesRealizadas",v)} compacto/></div><textarea value={act.actividadesRealizadas||""} onChange={e=>updActividad(ai,"actividadesRealizadas",e.target.value)} onBlur={e=>{const v=normalizarParrafos(e.target.value);if(v!==act.actividadesRealizadas)updActividad(ai,"actividadesRealizadas",v);}} rows={7} placeholder="Qué se ejecutó en campo: inspección, ajustes, limpieza..." spellCheck lang="es" style={{...CAMPO,resize:"vertical",lineHeight:1.5}}/></div>
                <div style={{marginBottom:10}}><div style={ROTULO_CON_BOTONES}><LBL>Descripción</LBL><BotonCorregir valor={act.descripcion} onChange={(v)=>updActividad(ai,"descripcion",v)} compacto/></div><textarea value={act.descripcion} onChange={e=>updActividad(ai,"descripcion",e.target.value)} onBlur={e=>{const v=normalizarParrafos(e.target.value);if(v!==act.descripcion)updActividad(ai,"descripcion",v);}} rows={10} placeholder="Descripción del proceso ejecutado..." spellCheck lang="es" style={{...CAMPO,resize:"vertical",minHeight:200,lineHeight:1.5,fontSize:13}}/></div>
                <div style={{marginBottom:12}}><div style={ROTULO_CON_BOTONES}><LBL>Observaciones</LBL><BotonCorregir valor={act.observaciones} onChange={(v)=>updActividad(ai,"observaciones",v)} compacto/></div><input value={act.observaciones} onChange={e=>updActividad(ai,"observaciones",e.target.value)} onBlur={e=>{const v=normalizarFrase(e.target.value);if(v!==act.observaciones)updActividad(ai,"observaciones",v);}} placeholder="Ej: 1 Línea de vida horizontal de 119 metros" spellCheck lang="es" style={CAMPO}/></div>
                {/* Fotos de esta actividad */}
                <div style={{display:"flex",alignItems:"center",marginBottom:8,marginTop:12}}>
                  <LBL>Registro fotográfico</LBL>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12, alignItems: "start" }}>
                  {(act.fotos || []).map((ft, fi) => (
                    <div key={fi} style={{ background: "var(--fill)", borderRadius: 16, overflow: "hidden" }}>
                      <div style={{ padding: 8, minHeight: 130, display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
                        <span style={{ position: "absolute", top: 6, left: 6, background: "rgba(16,24,40,0.75)", color: "#fff", fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 4 }}>
                          Evidencia #{fi + 1}
                        </span>
                        <img src={ft.img} alt="" style={{ width: "100%", height: "auto", maxHeight: 180, objectFit: "contain", display: "block", borderRadius: 10 }} />
                      </div>
                      <div style={{ padding: "0 8px 8px", display: "flex", gap: 4, alignItems: "center" }}>
                        <input
                          value={ft.comentario || ""}
                          onChange={e => updFotoAct(ai, fi, "comentario", e.target.value)}
                          onBlur={e => {
                            const limpio = normalizarFrase(e.target.value);
                            if (limpio !== ft.comentario) updFotoAct(ai, fi, "comentario", limpio);
                          }}
                          placeholder={`Descripción evidencia ${fi + 1}`}
                          style={{ ...CAMPO, fontSize: 11.5, padding: "4px 6px", flex: 1 }}
                        />
                        <button
                          type="button"
                          onClick={() => quitarFotoAct(ai, fi)}
                          title="Eliminar foto"
                          style={{ background: "transparent", border: "none", color: "var(--text-quaternary)", borderRadius: 6, width: 22, height: 22, cursor: "pointer", fontSize: 16, flexShrink: 0, lineHeight: 1 }}
                          onMouseEnter={e => { e.currentTarget.style.color = "#d92d20"; }}
                          onMouseLeave={e => { e.currentTarget.style.color = "#98a2b3"; }}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}

                  <div
                    onClick={() => { const k = "lote-" + ai; if (fotoRefs.current[k]) fotoRefs.current[k].click(); }}
                    style={{
                      borderRadius: 16,
                      minHeight: 150,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      background: "var(--fill)",
                      color: "var(--text-primary)",
                      gap: 6,
                      padding: 12,
                      textAlign: "center",
                      transition: "opacity .2s ease",
                    }}
                    onMouseEnter={e => { e.currentTarget.style.opacity = "0.8"; }}
                    onMouseLeave={e => { e.currentTarget.style.opacity = "1"; }}
                  >
                    <span style={{ width: 34, height: 34, borderRadius: "50%", background: "var(--text-primary)", color: "var(--surface)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 20, lineHeight: 1 }}>+</span>
                    <span style={{ fontSize: 13.5, fontWeight: 600 }}>Subir fotos</span>
                    <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>Toca para elegirlas</span>
                  </div>
                </div>

                <input
                  ref={el=>{fotoRefs.current["lote-"+ai]=el;}}
                  type="file"
                  accept="image/*"
                  multiple
                  style={{display:"none"}}
                  onChange={e=>{
                    cargarFotos(ai,e.target.files);
                    e.target.value="";
                  }}
                />

                {subiendoFotos?.actividad===ai && (
                  <div style={{fontSize:11.5,color:"var(--warning)",marginTop:8,fontWeight:600}}>
                    Cargando fotos… {subiendoFotos.hechas} de {subiendoFotos.total}
                  </div>
                )}
              </div>
            ))}
          </section>

          <section style={BLOQUE}><TituloPaso as="h2" numero={7} style={{marginBottom:12}} acciones={<BotonCorregir valor={form.recomendaciones} onChange={(v)=>setForm(p=>({...p,recomendaciones:v}))} compacto/>}>Recomendaciones generales</TituloPaso><textarea value={form.recomendaciones} onChange={e=>setForm(p=>({...p,recomendaciones:e.target.value}))} onBlur={e=>{const v=normalizarParrafos(e.target.value);if(v!==form.recomendaciones)setForm(p=>({...p,recomendaciones:v}));}} rows={6} placeholder="Recomendaciones para el cliente..." spellCheck lang="es" style={{...CAMPO,resize:"vertical",minHeight:130,lineHeight:1.5,fontSize:13}}/></section>
          {/* En el telefono queda pegada abajo: el formulario es largo.
              «Guardar | Cancelar» a la izquierda, el mismo orden que en la
              certificacion: antes aqui era «Cancelar | Guardar» a la derecha. */}
          <div style={{display:"flex",gap:8,alignItems:"center",justifyContent:"flex-start",flexWrap:"wrap",paddingTop:8,
            ...(isMobile ? {...BARRA_GUARDAR_MOVIL, paddingTop:8} : {})}}>
            <Button
              variante="oscuro"
              tam="lg"
              style={isMobile ? {flex:1} : undefined}
              onClick={guardar}
              disabled={!!subiendoFotos}
              title={faltaActaEnObra ? avisoActa : ""}
            >
              {subiendoFotos ? "Cargando fotos…" : editId ? "Guardar cambios" : "Guardar informe"}
            </Button>
            <Button variante="texto" onClick={()=>{setNuevo(false);setEditId(null);}}>Cancelar</Button>
          </div>
        </div>
      )}

      {/* Lista de informes. Se esconde mientras se esta escribiendo uno: la
          pantalla se dedica al formulario y no a los que ya estan hechos. */}
      {!sel&&!nuevo&&(
        <ListaInformes
          informes={informes}
          estadosFirma={estadosFirma}
          acciones={{
            ver: async (inf)=>{
              setSel(inf);
              const completo = await asegurarDetalle("informes", inf.id);
              if(completo) setSel(completo);
            },
            editar: (inf)=>editarInforme(inf),
            // El puente informe -> certificacion ya existia, pero habia que
            // salir a Certificaciones y buscar la obra a mano. Se pasa tambien
            // CUAL informe, que es lo que decide el proyecto y el detalle
            // cuando la obra tiene varios -una sede por informe-.
            certificar: (inf)=>irAPantalla("certificaciones",{obraId:inf.obraId,informeId:inf.id}),
            descargarPdf: (inf)=>descargarPdf(inf),
            word: (inf)=>descargarWord(inf),
            imprimir: (inf)=>imprimirInforme(inf),
            ...(puedeEliminar ? { eliminar: (inf)=>eliminarInforme(inf) } : {}),
          }}
        />
      )}

      {/* Vista detalle + impresión */}
      {sel && !nuevo && !editId && (() => {
        const control = getControlDocumental(empresaConfig)?.informe;
        const docCodigo = control?.codigo || "FO-ACT-04";
        const docVersion = control?.version || "03";
        const proyecto = normalizarMayusculas(sel?.proyecto || "");
        const localizacion = normalizarMayusculas(sel?.localizacion || "");
        const cliente = normalizarMayusculas(sel?.cliente || (obras?.find(o => o.id === sel?.obraId)?.cliente) || "");
        const fechaInforme = fmtL(sel?.fechaInforme);
        const periodo = fmtPeriodo(sel?.periodoInicio, sel?.periodoFin);
        const personal = personalVisibleEnInforme(sel?.personal);
        const coordinadorSel = extraerCoordinadorDeInforme(sel, { empleados, empresaConfig });
        const claveCoordSel = coordinadorSel?.nombre ? claveCoordinador(coordinadorSel.nombre) : "";
        const firmaClienteVista = enviosFirma.find((e) => e.estado === "firmado") || firmaActa;
        const numDoc = sel?.id ? String(sel.id).trim() : (sel?.numero ? String(sel.numero).trim() : "");
        const rawActividades = (sel.actividades || [{ titulo: sel.actividad, descripcion: sel.descripcion, observaciones: sel.observaciones, fotos: sel.fotos || [] }]).map(conActividadSeparada);
        const obraDeSel = obras?.find(o => o.id === sel?.obraId);
        const cotVincSel = cotizaciones.find(c => c.id === sel?.cotizacionId)
          || (sel?.cotizacionNumero ? cotizaciones.find(c => c.numero === sel?.cotizacionNumero) : null)
          || (obraDeSel?.cotizacionId ? cotizaciones.find(c => c.id === obraDeSel.cotizacionId) : null)
          || (obraDeSel?.cliente ? cotizaciones.find(c => c.cliente && normalizarRazonSocial(c.cliente) === normalizarRazonSocial(obraDeSel.cliente)) : null);

        return (
          <div style={{ padding: isMobile ? "8px 10px 16px" : "8px 18px 16px" }}>
            {/* El numero del informe y sus acciones (Volver, Editar, Imprimir,
                Descargar PDF) van en la barra de arriba, que no se mueve al
                bajar. Aqui queda de quien es. */}
            <div style={{ margin: "4px 0 16px", minWidth: 0 }}>
              <h1 style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.015em", lineHeight: 1.25, margin: 0, color: "var(--text-primary)" }}>
                Informe {numDoc || sel?.id || sel?.numero || "técnico"}
              </h1>
              <div style={{ fontSize: 12, color: "var(--text-tertiary)", marginTop: 3 }}>
                {[cliente, proyecto].filter(Boolean).join(" · ") || "Informe de actividades en obra"}
              </div>
            </div>

            {cotVincSel && (
              <div style={{ maxWidth: 920, margin: "0 auto 16px", width: "100%" }}>
                <TarjetaCotizacionRef
                  cotizacion={cotVincSel}
                  todasCotizaciones={cotizaciones}
                  obra={obraDeSel}
                  onVerDetalle={() => {
                    setCotizacionModalData(cotVincSel);
                    setModalCotizacion(true);
                  }}
                />
              </div>
            )}
            {!enviosFirma.length && !destinatarioDeInforme({ obra: obraDeSel, cotizacion: cotVincSel, clientes }).email && (
              <div style={{ maxWidth: 920, margin: "0 auto 16px", width: "100%" }}>
                <Callout tono="aviso" titulo="Falta el correo de quien recibe">
                  Para enviar este informe al cliente y que firme el recibido, la obra necesita el correo de quien recibe
                  (el residente o el interventor).
                  <div style={{ marginTop: 10 }}>
                    <Button tam="sm" onClick={() => setPidiendoQuienRecibe("firma")}>
                      Agregar correo
                    </Button>
                  </div>
                </Callout>
              </div>
            )}
            <PanelFirmaRecibido
              celular={celularDeInforme({ obra: obraDeSel || { cliente }, cotizacion: cotVincSel, clientes })}
              proyecto={proyecto}
              envios={enviosFirma}
              onRecargar={recargarEnviosFirma}
              onEnviar={abrirEnvioFirma}
              onDescargarConstancia={() => descargarPdf(sel)}
            />
            <PanelCoordinadorFirma
              compacto
              coordinador={coordinadorSel}
              empleados={empleados}
              empresaConfig={empresaConfig}
              isMobile={isMobile}
              onCambiarCoordinador={cambiarCoordinadorEnInformeAbierto}
              onGuardarFirma={guardarPerfilFirmaCoordinador}
              onQuitarFirma={quitarPerfilFirmaCoordinador}
            />
            <input
              ref={firmaCoordPreviewRef}
              type="file"
              accept={TIPOS_FIRMA_ACEPTADOS}
              style={{ display: "none" }}
              onChange={async (ev) => {
                const archivo = ev.target.files?.[0];
                ev.target.value = "";
                if (!archivo || !coordinadorSel?.nombre) return;
                try {
                  const dataUri = await leerFirmaCoordinadorComoDataUri(archivo);
                  const actualizado = { ...coordinadorSel, firmaImg: dataUri };
                  guardarPerfilFirmaCoordinador(actualizado);
                  cambiarCoordinadorEnInformeAbierto(actualizado);
                } catch (err) {
                  toast.mostrar(err?.message || "No se pudo subir la firma.");
                }
              }}
            />
            <div className="doc-paper-wrapper" style={{ maxWidth: 920, margin: "0 auto", width: "100%" }}>
              <div
                id="pz"
                className="doc-shell"
                style={{
                  background: "#ffffff",
                  color: "#1d1d1f",
                  fontFamily: FUENTE,
                  fontSize: 12,
                  lineHeight: 1.5,
                  border: "1px solid rgba(15,23,42,0.08)",
                  boxShadow: "0 14px 36px rgba(15, 23, 42, 0.08)",
                  padding: isMobile ? "18px 14px 18px" : "34px 42px 28px",
                  borderRadius: 16,
                  maxWidth: 920,
                  width: "100%",
                  boxSizing: "border-box",
                  margin: "0 auto",
                }}
              >
                {/* Encabezado Ejecutivo Grafito + Rojo (Opción B) */}
                <div style={{ border: "1px solid #E4E4E7", borderRadius: 11, overflow: "hidden", marginBottom: 14, background: "#ffffff" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: isMobile ? "auto" : "fixed", background: "#18181B" }}>
                    <tbody>
                      <tr>
                        {!isMobile && (
                          <td style={{ width: "27%", padding: "11px 14px", borderRight: "1px solid #27272A", verticalAlign: "middle", textAlign: "center" }}>
                            {LOGO_INGEANCLAJES ? (
                              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", background: "#ffffff", borderRadius: 8, padding: "6px 11px" }}>
                                <img src={LOGO_INGEANCLAJES} alt="Ingeanclajes" style={{ height: 38, maxWidth: "100%", objectFit: "contain", display: "block" }} />
                              </span>
                            ) : (
                              <div style={{ fontSize: 18, fontWeight: 800, color: "#ffffff" }}><span style={{ color: "#E0342A" }}>INGE</span>ANCLAJES</div>
                            )}
                          </td>
                        )}
                        <td style={{ padding: "11px 14px", verticalAlign: "middle", textAlign: "center" }}>
                          {isMobile && LOGO_INGEANCLAJES && (
                            <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", background: "#ffffff", borderRadius: 7, padding: "4px 9px", margin: "0 auto 7px" }}>
                              <img src={LOGO_INGEANCLAJES} alt="Ingeanclajes" style={{ height: 30, objectFit: "contain", display: "block" }} />
                            </span>
                          )}
                          <div>
                            <span style={{ display: "inline-block", background: "rgba(255,255,255,0.10)", color: "#E4E4E7", border: "1px solid rgba(255,255,255,0.20)", fontSize: 8.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", padding: "2px 9px", borderRadius: 999 }}>
                              Sistema de gestión de calidad
                            </span>
                          </div>
                          <div style={{ fontSize: isMobile ? 13 : 14.5, fontWeight: 800, color: "#ffffff", letterSpacing: "-0.01em", textTransform: "uppercase", marginTop: 5, lineHeight: 1.22 }}>
                            Informe técnico de actividades en obra
                          </div>
                          <div style={{ fontSize: 9.5, color: "#A1A1AA", marginTop: 4 }}>
                            Ingeanclajes S.A.S. · NIT 900.193.965-4 · PBX (604) 448 26 86
                          </div>
                        </td>
                        <td style={{ width: isMobile ? "38%" : "25%", padding: 0, borderLeft: "1px solid #27272A", verticalAlign: "middle", background: "rgba(255,255,255,0.04)" }}>
                          <table style={{ width: "100%", borderCollapse: "collapse" }}>
                            <tbody>
                              {[["Código", docCodigo, false], ["Versión", docVersion, false], ["Consecutivo", numDoc || "INF-OFICIAL", true]].map(([rotulo, valor, dest], i) => (
                                <tr key={rotulo}>
                                  <td style={{ padding: "5.5px 10px", fontSize: 9, fontWeight: 700, color: "#A1A1AA", textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: i < 2 ? "1px solid rgba(255,255,255,0.12)" : "none" }}>{rotulo}</td>
                                  <td style={{ padding: "5.5px 10px", fontSize: 10, fontWeight: 700, color: "#ffffff", textAlign: "right", whiteSpace: "nowrap", borderBottom: i < 2 ? "1px solid rgba(255,255,255,0.12)" : "none", fontVariantNumeric: "tabular-nums" }}>
                                    {dest ? (
                                      <span style={{ background: "#E0342A", color: "#ffffff", padding: "1.5px 7px", borderRadius: 999, fontSize: 9.5, fontWeight: 800 }}>{valor}</span>
                                    ) : valor}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <div style={{ height: 3, background: "#E0342A" }} />
                </div>

                {/* Ficha de Datos del Proyecto */}
                <div style={{ border: "1px solid #E4E4E7", borderRadius: 10, padding: "10px 14px", marginBottom: 15, background: "#F8F8FA" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10 }}>
                    <tbody>
                      <tr>
                        <td style={{ width: "17%", fontWeight: 700, color: "#52525B", letterSpacing: "0.04em", textTransform: "uppercase", padding: "4px 6px", fontSize: 9 }}>PROYECTO:</td>
                        <td style={{ width: "39%", fontWeight: 700, color: "#18181B", fontSize: 11, padding: "4px 6px" }}>{proyecto || "OBRA GENERAL"}</td>
                        <td style={{ width: "17%", fontWeight: 700, color: "#52525B", letterSpacing: "0.04em", textTransform: "uppercase", padding: "4px 6px", borderLeft: "1px solid #E4E4E7", fontSize: 9 }}>PERÍODO:</td>
                        <td style={{ width: "27%", color: "#18181B", fontWeight: 600, fontSize: 10, padding: "4px 6px" }}>{periodo}</td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 700, color: "#52525B", letterSpacing: "0.04em", textTransform: "uppercase", padding: "4px 6px", borderTop: "1px solid #E4E4E7", fontSize: 9 }}>CONTRATANTE:</td>
                        <td style={{ color: "#18181B", fontWeight: 600, fontSize: 10.5, padding: "4px 6px", borderTop: "1px solid #E4E4E7" }}>{cliente || "A QUIEN INTERESE"}</td>
                        <td style={{ fontWeight: 700, color: "#52525B", letterSpacing: "0.04em", textTransform: "uppercase", padding: "4px 6px", borderLeft: "1px solid #E4E4E7", borderTop: "1px solid #E4E4E7", fontSize: 9 }}>FECHA EMISIÓN:</td>
                        <td style={{ color: "#18181B", fontWeight: 600, fontSize: 10, padding: "4px 6px", borderTop: "1px solid #E4E4E7" }}>{fechaInforme}</td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 700, color: "#52525B", letterSpacing: "0.04em", textTransform: "uppercase", padding: "4px 6px", borderTop: "1px solid #E4E4E7", fontSize: 9 }}>LOCALIZACIÓN:</td>
                        <td style={{ color: "#18181B", fontWeight: 600, fontSize: 10, padding: "4px 6px", borderTop: "1px solid #E4E4E7" }}>{localizacion || "MEDELLÍN"}</td>
                        <td style={{ fontWeight: 700, color: "#52525B", letterSpacing: "0.04em", textTransform: "uppercase", padding: "4px 6px", borderLeft: "1px solid #E4E4E7", borderTop: "1px solid #E4E4E7", fontSize: 9 }}>NORMATIVA:</td>
                        <td style={{ padding: "4px 6px", borderTop: "1px solid #E4E4E7" }}>
                          <span style={{ background: "#ffffff", color: "#18181B", border: "1px solid #D4D4D8", fontSize: 9, fontWeight: 700, padding: "2px 8px", borderRadius: 999, display: "inline-block" }}>
                            Res. 4272/2021 · OSHA 1926
                          </span>
                        </td>
                      </tr>
                      {((sel.cotizacionNumero || cotVincSel?.numero) || coordinadorSel?.nombre) && (
                        <tr>
                          {(sel.cotizacionNumero || cotVincSel?.numero) && (
                            <>
                              <td style={{ fontWeight: 700, color: "#52525B", letterSpacing: "0.04em", textTransform: "uppercase", padding: "4px 6px", borderTop: "1px solid #E4E4E7", fontSize: 9 }}>REF. COTIZACIÓN:</td>
                              <td colSpan={coordinadorSel?.nombre ? 1 : 3} style={{ color: "#18181B", fontWeight: 700, padding: "4px 6px", borderTop: "1px solid #E4E4E7", fontVariantNumeric: "tabular-nums" }}>
                                <span style={{ background: "#ffffff", color: "#18181B", padding: "2px 8px", borderRadius: 999, border: "1px solid #D4D4D8", fontSize: 9.5 }}>
                                  {sel.cotizacionNumero || cotVincSel?.numero}
                                </span>
                                {cotVincSel && (
                                  <button
                                    type="button"
                                    className="no-print"
                                    onClick={() => {
                                      setCotizacionModalData(cotVincSel);
                                      setModalCotizacion(true);
                                    }}
                                    style={{
                                      marginLeft: 8,
                                      background: "#ffffff",
                                      color: "#18181B",
                                      border: "1px solid #D4D4D8",
                                      borderRadius: 999,
                                      padding: "2px 9px",
                                      fontSize: 9.5,
                                      fontWeight: 600,
                                      cursor: "pointer",
                                    }}
                                  >
                                    Ver detalle
                                  </button>
                                )}
                              </td>
                            </>
                          )}
                          {coordinadorSel?.nombre && (
                            <>
                              <td style={{ fontWeight: 700, color: "#52525B", letterSpacing: "0.04em", textTransform: "uppercase", padding: "4px 6px", borderLeft: (sel.cotizacionNumero || cotVincSel?.numero) ? "1px solid #E4E4E7" : "none", borderTop: "1px solid #E4E4E7", fontSize: 9 }}>COORD. OBRA / SST:</td>
                              <td colSpan={(sel.cotizacionNumero || cotVincSel?.numero) ? 1 : 3} style={{ padding: "4px 6px", borderTop: "1px solid #E4E4E7" }}>
                                <span style={{ background: "#18181B", color: "#ffffff", border: "1px solid #18181B", fontSize: 9.5, fontWeight: 700, padding: "2px 9px", borderRadius: 999, display: "inline-block" }}>
                                  {coordinadorSel.nombre}
                                </span>
                              </td>
                            </>
                          )}
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Sección 1: Personal Técnico Asignado en Sitio */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 7 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span style={{ width: 20, height: 20, borderRadius: 6, background: "#18181B", color: "#ffffff", fontSize: 9.5, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>1</span>
                    <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.04em", textTransform: "uppercase", color: "#18181B" }}>Personal Técnico Asignado en Sitio</span>
                  </div>
                  <span style={{ fontSize: 9, fontWeight: 600, color: "#52525B", background: "#F4F4F5", border: "1px solid #E4E4E7", padding: "2px 8px", borderRadius: 999 }}>Personal certificado en alturas</span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : `repeat(${Math.min(3, Math.max(1, personal.length))}, 1fr)`, gap: 8, marginBottom: 15 }}>
                  {personal.length > 0 ? (
                    personal.map((p, idx) => {
                      const esCoordCard = Boolean(
                        p.esCoordinadorInforme ||
                        esCargoCoordinador(p.cargo) ||
                        (claveCoordSel && claveCoordinador(p.nombre) === claveCoordSel)
                      );
                      return (
                        <div key={idx} style={{ border: `1px solid ${esCoordCard ? "#A1A1AA" : "#E4E4E7"}`, borderRadius: 9, padding: "6px 9px", background: esCoordCard ? "#F4F4F5" : "#ffffff", display: "flex", alignItems: "center", gap: 8 }}>
                          <div style={{ width: 23, height: 23, background: esCoordCard ? "#18181B" : "#ffffff", border: `1px solid ${esCoordCard ? "#18181B" : "#E4E4E7"}`, borderRadius: 6, color: esCoordCard ? "#ffffff" : "#52525B", fontVariantNumeric: "tabular-nums", fontSize: 9, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                            {String(idx + 1).padStart(2, "0")}
                          </div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 8, fontWeight: 700, color: esCoordCard ? "#18181B" : "#52525B", textTransform: "uppercase", letterSpacing: "0.04em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{String(p.cargo || "TÉCNICO ESPECIALISTA").toUpperCase()}</div>
                            <div style={{ fontSize: 10.5, fontWeight: 700, color: "#18181B", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.nombre || "Sin nombre registrado"}</div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div style={{ border: "1px dashed #D4D4D8", borderRadius: 8, padding: "8px 12px", color: "#52525B", fontSize: 9.5, fontStyle: "italic", background: "#F4F4F5" }}>
                      Personal asignado conforme a programación de cuadrilla en obra.
                    </div>
                  )}
                </div>

                {/* Sección 2: Metodología y Registro de Actividades Ejecutadas */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 7, paddingTop: 2 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span style={{ width: 20, height: 20, borderRadius: 6, background: "#18181B", color: "#ffffff", fontSize: 9.5, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>2</span>
                    <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.04em", textTransform: "uppercase", color: "#18181B" }}>Metodología y Registro de Actividades Ejecutadas</span>
                  </div>
                  <span style={{ fontSize: 9, fontWeight: 600, color: "#52525B" }}>Control y Trazabilidad Operativa</span>
                </div>

                {rawActividades.map((act, ai) => (
                  <div key={ai} style={{ marginBottom: 15 }}>
                    <div style={{ border: "1px solid #E4E4E7", borderLeft: "4px solid #18181B", borderRadius: 10, background: "#ffffff", padding: "11px 14px", marginBottom: 12, boxShadow: "0 1px 3px rgba(24,24,27,0.03)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #E4E4E7", paddingBottom: 6, marginBottom: 8, gap: 8, flexWrap: "wrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span style={{ background: "#18181B", color: "#ffffff", fontVariantNumeric: "tabular-nums", fontSize: 9, fontWeight: 800, padding: "2px 8px", borderRadius: 6, letterSpacing: "0.02em" }}>
                            ACT-{String(ai + 1).padStart(2, "0")}
                          </span>
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: "#18181B" }}>
                            {act.titulo || "Actividad Ejecutada"}
                          </span>
                          <button
                            type="button"
                            className="no-print"
                            onClick={() => irAPantalla("certificaciones", {
                              obraId: sel?.obraId,
                              informeId: sel?.id,
                              itemDesc: act.observaciones || act.titulo
                            })}
                            style={{
                              background: "#F4F4F5",
                              border: "1px solid #D4D4D8",
                              color: "#18181B",
                              borderRadius: 999,
                              padding: "2px 9px",
                              fontSize: 10,
                              fontWeight: 600,
                              cursor: "pointer",
                              marginLeft: 4,
                            }}
                            title="Crear certificación para esta actividad específica"
                          >
                            Certificar
                          </button>
                        </div>
                        {act.fecha && (
                          <span style={{ fontSize: 9, color: "#52525B", background: "#F4F4F5", border: "1px solid #E4E4E7", padding: "2px 8px", borderRadius: 999, fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
                            {fmtL(act.fecha)}
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: 10.5, color: "#18181B", lineHeight: 1.52, textAlign: "justify" }}>
                        {(act.actividadesRealizadas || "").trim() && (
                          <div style={{ marginBottom: 6 }}>
                            <strong style={{ color: "#18181B", textTransform: "uppercase", fontSize: 8.5, letterSpacing: "0.05em", display: "block", marginBottom: 2 }}>Actividades Realizadas:</strong>
                            <span style={{ whiteSpace: "pre-line" }}>{act.actividadesRealizadas}</span>
                          </div>
                        )}
                        {(act.descripcion || "").trim() && (
                          <div style={{ marginBottom: 4 }}>
                            <strong style={{ color: "#18181B", textTransform: "uppercase", fontSize: 8.5, letterSpacing: "0.05em", display: "block", marginBottom: 2 }}>Descripción Técnica:</strong>
                            <span style={{ whiteSpace: "pre-line" }}>{act.descripcion}</span>
                          </div>
                        )}
                      </div>

                      <div style={{ marginTop: 8, paddingTop: 6, borderTop: "1px solid #E4E4E7", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 9.5 }}>
                        <span style={{ color: "#18181B", flex: 1, minWidth: 180 }}>
                          <strong style={{ color: "#18181B" }}>✓ Conforme:</strong> {(act.observaciones || "").trim() ? act.observaciones : "Ejecutado a conformidad sin novedades reportadas."}
                        </span>
                        <span style={{ background: "#18181B", color: "#ffffff", border: "1px solid #18181B", borderRadius: 999, padding: "2px 9px", fontSize: 8.5, fontWeight: 800, letterSpacing: "0.03em", whiteSpace: "nowrap" }}>
                          ESTADO: CONCLUIDO · 100%
                        </span>
                      </div>
                    </div>

                    {/* Fotos de la actividad */}
                    {(act.fotos || []).some(ft => ft.img || ft.url) && (
                      <div style={{ marginBottom: 16 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
                          <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: "0.05em", textTransform: "uppercase", color: "#ffffff", background: "#18181B", border: "1px solid #18181B", padding: "2px 9px", borderRadius: 999 }}>
                            Evidencias fotográficas · ACT-{String(ai + 1).padStart(2, "0")}
                          </span>
                          <span style={{ flex: 1, height: 1, background: "#E4E4E7" }} />
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 10 }}>
                          {(act.fotos || []).filter(ft => ft.img || ft.url).map((ft, fi) => (
                            <div key={fi} style={{ border: "1px solid #E4E4E7", borderRadius: 10, overflow: "hidden", background: "#ffffff", boxShadow: "0 1px 3px rgba(24,24,27,0.03)", display: "flex", flexDirection: "column" }}>
                              <div style={{ height: 200, display: "flex", alignItems: "center", justifyContent: "center", background: "#F4F4F5", borderBottom: "1px solid #E4E4E7", overflow: "hidden", position: "relative" }}>
                                <img src={ft.img || ft.url} alt={`Evidencia ${fi + 1}`} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", background: "#F4F4F5" }} onError={e => { e.target.style.display = "none"; }} />
                                {/* El rotulo solo sale si la foto tiene descripcion (igual que en el impreso). */}
                                {String(ft.comentario || "").trim() && (
                                  <span style={{ position: "absolute", top: 7, left: 7, background: "rgba(24,24,27,0.84)", color: "#ffffff", fontSize: 8.5, fontVariantNumeric: "tabular-nums", fontWeight: 700, padding: "2.5px 8px", borderRadius: 999, letterSpacing: "0.03em" }}>
                                    EVIDENCIA {ai + 1}.{fi + 1}
                                  </span>
                                )}
                              </div>
                              {String(ft.comentario || "").trim() && (
                                <div style={{ padding: "7px 10px", fontSize: 9.5, color: "#18181B", lineHeight: 1.4, background: "#ffffff" }}>
                                  {ft.comentario}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* Dictamen Técnico y Recomendaciones */}
                {sel.recomendaciones && (
                  <div style={{ border: "1px solid #D4D4D8", borderLeft: "4px solid #18181B", borderRadius: 10, overflow: "hidden", marginBottom: 15, background: "#F4F4F5", padding: "10px 14px" }}>
                    <div style={{ fontSize: 9, fontWeight: 800, color: "#18181B", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>
                      DICTAMEN TÉCNICO Y RECOMENDACIONES
                    </div>
                    <div style={{ fontSize: 10, color: "#18181B", lineHeight: 1.5, textAlign: "justify", whiteSpace: "pre-line" }}>
                      {sel.recomendaciones}
                    </div>
                  </div>
                )}

                {/* Bloque de Firmas Ejecutivo (Contratista + Coordinador SST/Obra + Interventoría) */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: isMobile
                      ? "1fr"
                      : coordinadorSel?.nombre
                      ? "repeat(3, 1fr)"
                      : "repeat(2, 1fr)",
                    gap: 10,
                    marginTop: 16,
                  }}
                >
                  {/* 1. Contratista Especialista */}
                  <div style={{ border: "1px solid #E4E4E7", borderTop: "3px solid #E0342A", borderRadius: 10, padding: "10px 12px", background: "#ffffff" }}>
                    <div style={{ fontSize: 8.5, fontWeight: 800, color: "#18181B", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 5 }}>
                      Por el Contratista Especialista
                    </div>
                    <div style={{ height: 48, display: "flex", alignItems: "flex-end", marginBottom: 5, borderBottom: "1px solid #E4E4E7", paddingBottom: 4 }}>
                      {firmaImg ? (
                        <img src={firmaImg} alt="Firma" style={{ maxHeight: 44, maxWidth: 175, objectFit: "contain" }} />
                      ) : (
                        <div style={{ fontFamily: "'Segoe Script', cursive, sans-serif", fontSize: 14.5, fontWeight: 700, color: "#18181B" }}>
                          Jhon Jaime Sepúlveda L.
                        </div>
                      )}
                    </div>
                    <div style={{ fontWeight: 800, fontSize: 10, color: "#18181B", letterSpacing: "0.01em", lineHeight: 1.25 }}>
                      ING. JHON JAIME SEPÚLVEDA LONDOÑO
                    </div>
                    <div style={{ fontSize: 8.5, color: "#52525B", marginTop: 2 }}>Gerente General · MP. 05256-409949</div>
                    <div style={{ fontSize: 8.5, color: "#52525B", marginTop: 1 }}>Ingeanclajes S.A.S. · NIT. 900.193.965-4</div>
                  </div>

                  {/* 2. Coordinador de Obra / SST (Encargado del personal con auto-firma JPEG) */}
                  {coordinadorSel?.nombre && (
                    <div style={{ border: "1px solid #D4D4D8", borderTop: "3px solid #18181B", borderRadius: 10, padding: "10px 12px", background: "#F8F8FA" }}>
                      <div style={{ fontSize: 8.5, fontWeight: 800, color: "#18181B", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 5 }}>
                        Coordinador de Obra / SST
                      </div>
                      <div style={{ height: 48, display: "flex", alignItems: "flex-end", marginBottom: 5, borderBottom: "1px solid #D4D4D8", paddingBottom: 4, fontSize: 9, color: "#52525B", fontStyle: "italic" }}>
                        {coordinadorSel.firmaImg ? (
                          <img src={coordinadorSel.firmaImg} alt="Firma del coordinador" style={{ maxHeight: 44, maxWidth: 175, objectFit: "contain", fontStyle: "normal" }} />
                        ) : (
                          <button
                            type="button"
                            className="no-print"
                            onClick={() => firmaCoordPreviewRef.current?.click()}
                            style={{
                              background: "#18181B",
                              color: "#ffffff",
                              border: "none",
                              borderRadius: 999,
                              padding: "4px 10px",
                              fontSize: 10,
                              fontWeight: 600,
                              fontStyle: "normal",
                              cursor: "pointer",
                              fontFamily: "inherit",
                            }}
                          >
                            + Subir firma PDF / JPEG
                          </button>
                        )}
                      </div>
                      <div style={{ fontWeight: 800, fontSize: 10, color: "#18181B", lineHeight: 1.25, textTransform: "uppercase" }}>
                        {coordinadorSel.nombre}
                      </div>
                      {coordinadorSel.cedula && (
                        <div style={{ fontSize: 8.5, color: "#18181B", marginTop: 2, fontVariantNumeric: "tabular-nums" }}>
                          C.C.: {coordinadorSel.cedula}
                        </div>
                      )}
                      <div style={{ fontSize: 8.5, color: "#52525B", fontWeight: 600, marginTop: 1.5 }}>
                        {coordinadorSel.cargo || "COORDINADOR SST"}
                      </div>
                      <div style={{ fontSize: 8, color: "#52525B", marginTop: 1 }}>
                        Encargado del personal · Ingeanclajes S.A.S.
                      </div>
                    </div>
                  )}

                  {/* 3. Recibido por Interventoría / Constructora */}
                  <div style={{ border: `1px solid ${firmaClienteVista?.firmaImagen ? "#D4D4D8" : "#E4E4E7"}`, borderTop: `3px solid ${firmaClienteVista?.firmaImagen ? "#18181B" : "#52525B"}`, borderRadius: 10, padding: "10px 12px", background: "#ffffff" }}>
                    <div style={{ fontSize: 8.5, fontWeight: 800, color: "#18181B", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 5 }}>
                      Recibido Interventoría / Constructora
                    </div>
                    <div style={{ height: 48, display: "flex", alignItems: "flex-end", marginBottom: 5, borderBottom: `1px solid ${firmaClienteVista?.firmaImagen ? "#D4D4D8" : "#E4E4E7"}`, paddingBottom: 4, fontSize: 9, color: "#71717A", fontStyle: "italic" }}>
                      {firmaClienteVista?.firmaImagen
                        ? <img src={firmaClienteVista.firmaImagen} alt="Firma del cliente" style={{ maxHeight: 44, maxWidth: 175, objectFit: "contain", fontStyle: "normal" }} />
                        : "(Firma y sello de recepción a satisfacción)"}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 9, color: "#18181B" }}>
                      NOMBRE: {firmaClienteVista?.firmanteNombre || (coordinadorSel?.nombre ? "_______________________" : "____________________________________")}
                    </div>
                    <div style={{ fontSize: 8.5, color: "#52525B", marginTop: 2.5 }}>
                      C.C.: {firmaClienteVista?.firmanteDocumento || (coordinadorSel?.nombre ? "____________________" : "______________________________")}
                    </div>
                    <div style={{ fontSize: 8.5, color: "#52525B", marginTop: 2.5 }}>
                      CARGO: {firmaClienteVista?.firmanteCargo || (coordinadorSel?.nombre ? "__________________" : "____________________________")}
                    </div>
                    <div style={{ fontSize: 8.5, color: "#52525B", marginTop: 2 }}>EMPRESA: {cliente || "Constructora / Contratante"}</div>
                    {firmaClienteVista?.firmadoEn && (
                      <div style={{ fontSize: 8, color: "#18181B", fontWeight: 600, marginTop: 3 }}>
                        Firmado electrónicamente · {fmtL(firmaClienteVista.firmadoEn)}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Oficial */}
                <div style={{ borderTop: "1px solid #E4E4E7", paddingTop: 8, marginTop: 16, display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 8.5, color: "#52525B" }}>
                  <span><strong style={{ color: "#18181B" }}>Ingeanclajes S.A.S.</strong> · Documento Técnico Oficial SGC · {docCodigo} (V-{docVersion})</span>
                  <span style={{ fontWeight: 700, color: "#18181B" }}>Informe Técnico de Actividades</span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {pidiendoQuienRecibe && sel && (() => {
        // Un informe sin obra igual lo pide: queda en el informe abierto y
        // en el directorio de clientes.
        const obraDelInforme = obras?.find((o) => o.id === sel.obraId);
        const destino = obraDelInforme || { cliente: sel.cliente || sel.contratante || "", proyecto: sel.proyecto };
        return (
          <ModalQuienRecibe
            obra={destino}
            motivo={pidiendoQuienRecibe === "firma" ? "" : "Falta el correo de quien recibe: sin él no se genera el informe, porque no se le podría enviar al cliente para la firma de recibido."}
            onCerrar={() => setPidiendoQuienRecibe(false)}
            sugerido={quienRecibeDeCliente(clientes, destino)}
            onGuardar={({ nombre, email, telefono, cargo }) => {
              if (obraDelInforme) {
                setObras((p) => p.map((o) => (o.id === obraDelInforme.id ? { ...o, recibeNombre: nombre, recibeEmail: email, recibeCargo: cargo || o.recibeCargo, tel: telefono || o.tel } : o)));
              }
              setClientes?.((prev) => clientesConQuienRecibe(prev, destino, { nombre, email, telefono, cargo }));
              const conRecibe = { ...sel, recibeNombre: nombre, recibeEmail: email, recibeCargo: cargo || sel.recibeCargo };
              setInformes((p) => p.map((i) => (i.id === sel.id ? { ...i, recibeNombre: nombre, recibeEmail: email, recibeCargo: cargo || i.recibeCargo } : i)));
              setSel(conRecibe);
              const seguir = pidiendoQuienRecibe;
              setPidiendoQuienRecibe(false);
              if (seguir === "pdf") descargarPdf(conRecibe);
              else if (seguir === "imprimir") imprimirInforme(conRecibe);
              else setModalFirma(true);
            }}
          />
        );
      })()}

      {modalFirma && sel && (() => {
        const listo = enriquecerInforme(sel);
        return (
          <ModalEnviarFirma
            documento={listo}
            tipo="informe"
            etiqueta="Informe"
            tituloFormato="Informe técnico de actividades"
            generarPdf={generarInformePdf}
            mensajePorDefecto={
              `Le enviamos el informe de actividades ${listo.id || listo.numero || ""}` +
              `${listo.proyecto ? ` de ${listo.proyecto}` : ""}, con el registro de los trabajos ejecutados ` +
              "y las evidencias fotográficas."
            }
            contactoEmail={listo.contactoEmail}
            contactoNombre={listo.contacto}
            celular={listo.contactoCelular}
            empresaConfig={empresaConfig}
            firmaImg={firmaImg}
            onCerrar={() => setModalFirma(false)}
            onEnviado={recargarEnviosFirma}
          />
        );
      })()}

      {modalCotizacion && cotizacionModalData && (
        <ModalCotizacionDetalle
          cotizacion={cotizacionModalData}
          onClose={() => {
            setModalCotizacion(false);
            setCotizacionModalData(null);
          }}
          onImportarItems={nuevo ? importarItemsDeCotizacion : undefined}
        />
      )}
    </div>
  );
}

