import AvisoFlujo from "../../components/AvisoFlujo";
import Badge from "../../components/ui/Badge";
import CertificacionDetalle from "./CertificacionDetalle";
import H1 from "../../components/ui/H1";
import LBL from "../../components/ui/LBL";
import { useEffect, useRef, useState } from "react";
import { useSubirAlFormulario } from "../../hooks/useSubirAlFormulario";
import { B, CD, SI, ST } from "../../styles/tokens";
import { MATERIALES_CAMINADERO, SISTEMA_CAMINADERO, TIPO_CERT_CAMINADEROS, buildCertForm, construirTextoSistema, esCertificacionCaminadero, getCertDefaultElements, tipoEscaleraDesdeTexto, unAnoDespues } from "./certConfig";
import { getQuoteActiveProposal, tipoCotizacionCanonico } from "../../lib/cotizaciones";
import { buscarDireccionFiscalCliente, limpiarDireccionFiscal, sanitizarCertificado, sanitizarTextoSistema } from "./certSanitizer";
import { redactarSistemasDesdeCotizacion, esItemAdministrativo, formatearItemParaCertificado, itemsDeCotizacionActiva } from "../../lib/certificacionTexto";
import { fmtD, fmtL, scrollAppToTop } from "../../lib/format";
import { normalizarRazonSocial, normalizarFrase, normalizarTextoCertificacion } from "../../lib/normalizarEntrada";
import { clienteDeObra, claveRazonSocial } from "../../lib/quienRecibe";
import { corregirOrtografiaLocal } from "../../lib/correctorTexto";
import BotonCorregir from "../../components/ui/BotonCorregir";
import { printCurrentPz } from "../../lib/print";
import {
  abrirPestanaImpresionPdf,
  DIBUJO_LIVIANO,
  descargarDocumentoPdf,
  errorEnPestanaImpresion,
  mostrarPdfParaImprimir,
  prepararDocumentoPdf,
} from "../../lib/documentoPdf";
import { nombreDocumento } from "../../lib/nombreArchivo";
import { siguienteIdUnico } from "../../lib/identificadores";
import { nuevoCodigoVerificacion } from "../../lib/verificacionCertificados";
import ListaCertificaciones from "./ListaCertificaciones";
import { useAccionesPantalla, useTituloPantalla } from "../../context/accionesPantalla";
import { Button } from "../../components/ui";
import { resolverAutorGuardado, normalizarNombrePersona } from "../../lib/autorAuditoria";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { obrasMasNuevasPrimero } from "../../lib/identificadores";
import { avisar, confirmar } from "../../lib/dialogos";
import { urlFicha } from "../../lib/fichasTecnicas";
import HojaFichasTecnicas from "./HojaFichasTecnicas";
import { descargarCertificacionWord } from "./descargarCertificacionWord";
import { puedeEscribirTabla } from "../../lib/permisos";
import { useConsecutivosRetirados } from "../../hooks/useConsecutivosRetirados";
import { certificacionRepetida } from "../../lib/duplicados";
import { AVISO_ACTA_SIN_FIRMAR, motivoActaPendiente } from "../../lib/actaEntrega";
import { useEstadosFirmaActas } from "../../hooks/useEnviosFirma";
import TituloPaso from "../../components/TituloPaso";
import EnviarCertificacion from "./EnviarCertificacion";
import { BARRA_GUARDAR_MOVIL } from "../../styles/designTokens";

// Separacion entre pasos dentro de la misma tarjeta del formulario.
const PASO_SEPARADO = { marginTop: 18, paddingTop: 16, borderTop: "1px solid var(--separator)" };
// Informes de una obra. Si se indica uno concreto, solo ese.
const informesFuente = (informes, obraId, informeId = "")=>{
  if(!obraId) return [];
  const elegido = informeId ? (informes||[]).find((i)=>i?.id===informeId) : null;
  return elegido && elegido.obraId===obraId
    ? [elegido]
    : (informes||[]).filter((i)=>i?.obraId===obraId);
};

// La fecha del trabajo: el fin del periodo del informe, o su fecha de emision.
const fechaDesdeInformes = (informes, obraId, informeId = "")=>{
  const fechas = informesFuente(informes, obraId, informeId)
    .map((i)=>String(i.periodoFin || i.fechaInforme || "").trim())
    .filter(Boolean)
    .sort();
  return fechas.length ? fechas[fechas.length-1] : "";
};

const desduplicarTextos = (lista) => {
  const vistos = new Set();
  const salida = [];
  for (const item of lista) {
    const limpio = String(item || "").trim().replace(/[.\s]+$/, "");
    if (!limpio) continue;
    const clave = limpio.toLowerCase().replace(/\s+/g, " ");
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    salida.push(limpio);
  }
  return salida;
};

// El nombre del proyecto del informe: "CREAFAM SEDE SAN BLAS". Es el DONDE
// del certificado, y distingue una sede de otra dentro de la misma obra.
const proyectoDesdeInformes = (informes, obraId, informeId = "")=>{
  const nombres = desduplicarTextos(
    informesFuente(informes, obraId, informeId).map((i)=>i.proyecto)
  );
  return nombres[0] || "";
};

// Lo que se hizo, tal como se anoto al registrar el avance de la obra:
// "Creafam san blas recertificacion 1 linea de vida". Sirve de respaldo
// cuando el informe no trae observaciones.
const actividadesDesdeInformes = (informes, obraId, informeId = "")=>{
  const titulos = desduplicarTextos(
    informesFuente(informes, obraId, informeId)
      .flatMap((i)=>(i.actividades||[]).map((a)=>a?.titulo))
  );
  return titulos.join("; ");
};

// Lo anotado en las observaciones de esos informes, sin repetir.
const observacionesDesdeInformes = (informes, obraId, informeId = "")=>{
  const textos = desduplicarTextos(
    informesFuente(informes, obraId, informeId)
      .flatMap((i)=>(i.actividades||[]).map((a)=>a?.observaciones))
  );
  return textos.join(". ");
};


function detectarTipoSistema(texto = "") {
  const t = String(texto || "").toLowerCase();
  if (/caminader|pasarel/i.test(t)) return SISTEMA_CAMINADERO;
  if (/escalera|escala/i.test(t)) return "Escalera fija";
  if (/l[ií]nea\s+de\s+vida\s+vertical|\blvv\b/i.test(t)) return "Línea de vida vertical";
  if (/l[ií]nea\s+de\s+vida\s+horizontal|\blvh\b/i.test(t)) return "Líneas de vida horizontales";
  if (/anclaje|punto|artico/i.test(t)) return "Puntos de anclaje";
  return "";
}

export default function Certificaciones({ctx}){
  const isMobile = useIsMobile();
  const {certs,setCerts,obras,clientes,cotizaciones,informes,intencion,limpiarIntencion,irAPantalla,empresaConfig}=ctx;
  // Estado de firma de las actas, solo para el aviso del formulario: sin acta
  // firmada se avisa, pero igual se puede certificar.
  const { estados: estadosActas, listo: estadosActasListos } = useEstadosFirmaActas();
  const [sel,setSel]=useState(null);
  // Puede borrar quien puede modificar certificaciones: la misma regla que
  // aplica la base (migracion 069). Antes era solo Camila Sepúlveda; el dueño
  // pidio abrirlo a todos los que tienen acceso al modulo.
  const puedeEliminar = puedeEscribirTabla(ctx?.membresia, "certificaciones");
  // Al numerar se saltan los numeros de certificaciones borradas: si se
  // borra CERT-059, la siguiente es CERT-060 y no otra CERT-059.
  const conRetirados = useConsecutivosRetirados("certificaciones", certs);

  // Borra la certificacion. El QR que ya se entrego deja de validarla: la
  // pagina de verificacion dira que no existe. Por eso se pregunta con el
  // folio y el cliente a la vista.
  const eliminarCertificacion = async (c) => {
    if (!puedeEliminar) return;
    const folio = c?.numero || c?.id || "";
    const ok = await confirmar({
      titulo: `Eliminar la certificación ${folio}`,
      mensaje: `Se borrará la certificación ${folio}${c?.cliente ? ` de ${c.cliente}` : ""}. `
        + "Si ya se entregó, su código QR dejará de validarla. Esta acción no se puede deshacer.",
      textoConfirmar: "Eliminar certificación",
      destructivo: true,
    });
    if (!ok) return;
    setCerts((prev) => prev.filter((x) => x.id !== c.id));
    if (sel?.id === c.id) setSel(null);
  };
  // Obra que llega desde el detalle de obra ("Crear certificación").
  const obraSolicitada = intencion?.pantalla==="certificaciones" ? intencion.obraId : null;
  // Al llegar desde el boton «Certificar» de un informe viene tambien de cual,
  // para no tener que elegirlo a mano cuando la obra tiene varios.
  const informeSolicitado = intencion?.pantalla==="certificaciones" ? (intencion.informeId || "") : "";
  const obraInicial = obras.find((x)=>x.id===obraSolicitada) || obras[0] || null;
  // El NIT no se escribe a mano: ya esta en algun lado del sistema. Se busca
  // en la propia obra, luego en la ficha del cliente y por ultimo en la
  // cotizacion que dio origen a la obra. Se compara por razon social
  // acomodada, para que "Proco Inc" encuentre a "PROCO INC".
  const buscarNit=(obra,clienteTexto)=>{
    if(obra?.nit) return obra.nit;
    const c = obra ? clienteDeObra(clientes, obra) : null;
    if (c?.nit?.trim()) return c.nit.trim();

    const nombre = normalizarRazonSocial(clienteTexto || obra?.cliente || "");
    if (!nombre) return "";

    const ficha = (clientes || []).find((x) =>
      normalizarRazonSocial(x?.nombre || "") === nombre ||
      claveRazonSocial(x?.nombre || "") === claveRazonSocial(nombre)
    );
    if (ficha?.nit?.trim()) return ficha.nit.trim();

    const vinculada = obra?.cotizacionId
      ? (cotizaciones || []).find((item) => item.id === obra.cotizacionId)
      : null;
    if (vinculada?.nit?.trim()) return vinculada.nit.trim();

    const porNombre = (cotizaciones || []).find((item) => normalizarRazonSocial(item.cliente) === nombre && item.nit);
    return porNombre?.nit || "";
  };

  // La direccion debe salir de la ficha del cliente en el directorio, nunca de los datos o nombre de la obra.
  const buscarDireccionCliente=(obra,clienteTexto)=>{
    return buscarDireccionFiscalCliente(clientes, obra, clienteTexto);
  };

  const [nueva,setNueva]=useState(()=>Boolean(obraSolicitada));
  const [editId,setEditId]=useState(null);
  const [form,setForm]=useState(()=>{
    // La fecha del informe TAMBIEN al montar, no solo al elegir obra a mano.
    const fechaObra = fechaDesdeInformes(ctx.informes, obraInicial?.id, informeSolicitado);
    const cotIni = obraInicial?.cotizacionId ? (cotizaciones||[]).find(c=>c.id===obraInicial.cotizacionId) : null;
    const cotRedactada = cotIni ? redactarSistemasDesdeCotizacion(cotIni) : null;
    const cantIni = cotRedactada?.cantidadTotal || 1;
    const inicial = buildCertForm({
      elementos:getCertDefaultElements("Certificación"),
      obraId: obraInicial?.id || "",
      cliente: obraInicial?.cliente || "",
      direccion: buscarDireccionCliente(obraInicial),
      nit: buscarNit(obraInicial),
      cantidad: cantIni,
      ...(fechaObra ? {fecha:fechaObra} : {}),
    });
    if(obraInicial?.id){
      const detalleIni = cotRedactada?.texto
        || observacionesDesdeInformes(ctx.informes, obraInicial.id, informeSolicitado)
        || actividadesDesdeInformes(ctx.informes, obraInicial.id, informeSolicitado);
      const t = construirTextoSistema({
        tipo: inicial.tipo,
        tipoSistema: inicial.tipoSistema,
        cantidad: inicial.cantidad,
        cliente: inicial.cliente,
        nit: inicial.nit,
        direccion: inicial.direccion,
        fechaLarga: fmtL(inicial.fecha),
        normativa: inicial.normativa,
        lugar: inicial.lugar || proyectoDesdeInformes(ctx.informes, obraInicial.id, informeSolicitado) || obraInicial.proyecto || "",
        detalle: detalleIni,
      });
      if(t) inicial.sistema = t;
    }
    return inicial;
  });

  // Se descarta al salir, para que al volver por el menu no se reabra.
  useEffect(()=>()=>limpiarIntencion("certificaciones"),[limpiarIntencion]);
  const [nuevoElem,setNuevoElem]=useState("");
  const [actividadSeleccionadaKey, setActividadSeleccionadaKey] = useState("");

  // Una obra puede tener VARIOS informes -una sede por informe- y de cada uno
  // sale su propia certificacion. Por eso se elige de cual se toman los datos
  // en vez de juntarlos todos: certificar "San Blas" y "Medellin" en el mismo
  // documento seria decir que se hizo en un sitio lo que se hizo en otro.
  const informesDeObra = (obraId)=>
    (informes||[]).filter((inf)=>inf?.obraId===obraId);

  // El informe elegido en el formulario, si hay mas de uno.
  const [informeRef,setInformeRef]=useState(informeSolicitado);

  const proyectoDeObra = (obraId)=>
    proyectoDesdeInformes(informes, obraId, informeRef)
    || String((obras||[]).find((o)=>o.id===obraId)?.proyecto || "").trim();

  // Obtiene los sistemas redactados gramaticalmente con cantidades en letras y números
  // a partir de la cotización que dio origen a la obra.
  const sistemasDesdeCotizacionDeObra = (obraId) => {
    const o = (obras || []).find((x) => x.id === obraId);
    if (!o?.cotizacionId) return null;
    const cot = (cotizaciones || []).find((c) => c.id === o.cotizacionId);
    if (!cot) return null;
    return redactarSistemasDesdeCotizacion(cot);
  };

  // QUE se certifica:
  // 1. Si la obra proviene de una cotización con sistemas aprobados, se redactan
  //    automáticamente: "cuatro (4) líneas de vida horizontales de 12 m...".
  // 2. Si no, se toma la observación escrita a mano en el informe de actividades.
  // 3. Como respaldo, las actividades registradas.

  // Extrae los ítems individuales de la cotización vinculada para poder certificar cada uno por separado
  const itemsIndividualesCotizacion = (obraId) => {
    const o = (obras || []).find((x) => x.id === obraId);
    if (!o?.cotizacionId) return [];
    const cot = (cotizaciones || []).find((c) => c.id === o.cotizacionId);
    if (!cot) return [];
    const items = itemsDeCotizacionActiva(cot);
    return items
      .filter((it) => !esItemAdministrativo(it?.desc || it?.descripcion || ""))
      .map((it, idx) => {
        const cant = Number(it.cant || it.cantidad || 1);
        const desc = it.desc || it.descripcion || "";
        const textoRedactado = formatearItemParaCertificado(it);
        const tipoSis = detectarTipoSistema(desc);
        return {
          id: it.id || `item-${idx}`,
          cant,
          desc,
          unidad: it.unit || it.unidad || "UND",
          textoRedactado: textoRedactado || desc,
          tipoSistema: tipoSis,
        };
      });
  };

  // ¿La obra salio de una cotizacion de caminaderos? Entonces su certificacion
  // nace como «Certificación de Caminaderos»: el tipo de la cotizacion manda y,
  // si no lo dice, que todo lo cotizado (sin lo administrativo) sea caminadero.
  const esObraDeCaminaderos = (obraId) => {
    const o = (obras || []).find((x) => x.id === obraId);
    if (!o?.cotizacionId) return false;
    const cot = (cotizaciones || []).find((c) => c.id === o.cotizacionId);
    if (!cot) return false;
    const tipoCot = tipoCotizacionCanonico(getQuoteActiveProposal(cot)?.tipoCotizacion || cot.tipoCotizacion || "");
    if (tipoCot === "caminaderos") return true;
    const items = itemsDeCotizacionActiva(cot).filter((it) => !esItemAdministrativo(it?.desc || it?.descripcion || ""));
    return items.length > 0 && items.every((it) => /caminader|pasarel/i.test(it?.desc || it?.descripcion || ""));
  };
  // El tipo y el sistema que le tocan a la obra elegida, sin tocar una
  // recertificacion ni una de escaleras.
  const tipoParaObra = (obraId, tipoActual) => {
    if (tipoActual === "Recertificación" || tipoActual === "Certificación de Escaleras") return null;
    if (esObraDeCaminaderos(obraId)) {
      return { tipo: TIPO_CERT_CAMINADEROS, tipoSistema: SISTEMA_CAMINADERO, formatoEscalera: false,
        normativa: "Resolución 4272 de 2021", elementos: getCertDefaultElements(TIPO_CERT_CAMINADEROS, SISTEMA_CAMINADERO) };
    }
    if (tipoActual === TIPO_CERT_CAMINADEROS) {
      return { tipo: "Certificación", tipoSistema: "", elementos: getCertDefaultElements("Certificación", "") };
    }
    return null;
  };

  const certificarItemIndividual = (item) => {
    const tipoSis = item.tipoSistema || form.tipoSistema || "";
    const esEsc = tipoSis === "Escalera fija";
    const esCam = tipoSis === SISTEMA_CAMINADERO;
    const elementos = getCertDefaultElements(esEsc ? "Certificación de Escaleras" : esCam ? TIPO_CERT_CAMINADEROS : form.tipo, tipoSis);
    const detalle = item.textoRedactado || item.desc;
    const cant = Number(item.cant) || 1;
    const mLong = detalle.match(/(\d+(?:[.,]\d+)?)\s*(?:m\b|mts\b|metros)/i);
    const longDetectada = mLong ? `${mLong[1]} metros` : (esEsc ? "5.5 metros" : "");
    const norm = esEsc ? "ANSI ASC A14.5-2017 & Resolución 4272 de 2021" : (form.normativa?.includes("ANSI ASC") ? "Resolución 4272 de 2021" : form.normativa);
    const tipoFinal = esEsc ? "Certificación de Escaleras"
      : esCam ? (form.tipo === "Recertificación" ? "Recertificación" : TIPO_CERT_CAMINADEROS)
      : ([ "Certificación de Escaleras", TIPO_CERT_CAMINADEROS ].includes(form.tipo) ? "Certificación" : form.tipo);
    // El tipo de escalera sale de como esta escrito el item de la cotizacion.
    const tipoEsc = tipoEscaleraDesdeTexto(detalle) || form.tipoEscalera || "TIPO GATO";
    const texto = construirTextoSistema({
      tipo: tipoFinal,
      tipoSistema: tipoSis,
      cantidad: cant,
      cliente: form.cliente,
      nit: form.nit,
      direccion: form.direccion,
      fechaLarga: fmtL(form.fecha),
      normativa: norm?.includes("ANSI ASC") ? "Resolución 4272 de 2021" : norm,
      lugar: form.lugar || proyectoDeObra(form.obraId),
      detalle: detalle,
      escalera: { tipo: tipoEsc, longitud: longDetectada || form.longitudEscalera },
    });
    setForm((prev) => ({
      ...prev,
      tipo: tipoFinal,
      tipoSistema: tipoSis,
      formatoEscalera: esEsc,
      longitudEscalera: longDetectada || prev.longitudEscalera || (esEsc ? "5.5 metros" : ""),
      tipoEscalera: esEsc ? tipoEsc : (prev.tipoEscalera || "TIPO GATO"),
      normativa: norm,
      cantidad: cant,
      elementos,
      sistema: texto,
      sistemaAuto: true,
    }));
  };

  const detalleDeActividadSeleccionada = (obraId, key = actividadSeleccionadaKey) => {
    if (!key || !key.startsWith("cot-")) return "";
    const idx = Number(key.replace("cot-", ""));
    const item = itemsIndividualesCotizacion(obraId)[idx];
    return item ? (item.textoRedactado || item.desc || "") : "";
  };

  const queSeCertifica = (obraId, fuente = "auto") => {
    const desdeCot = sistemasDesdeCotizacionDeObra(obraId);
    const obsInf = observacionesDesdeInformes(informes, obraId, informeRef);
    const actInf = actividadesDesdeInformes(informes, obraId, informeRef);

    if (fuente === "cotizacion" && desdeCot?.texto) return desdeCot.texto;
    if (fuente === "informe" && (obsInf || actInf)) return obsInf || actInf;

    if (desdeCot?.texto) return desdeCot.texto;
    return obsInf || actInf;
  };

  // La fecha del certificado sale del informe de actividades de esa obra.
  //
  // Se certifica lo que se termino de hacer, y esa fecha esta en el periodo del
  // informe. Antes el certificado nacia con la fecha de hoy, que es la de
  // escribirlo, no la del trabajo: si se certificaba una semana despues, el
  // documento decia una fecha en la que no se hizo nada.
  //
  // Se toma el FIN del periodo -el ultimo dia trabajado- y, si hay varios
  // informes de la obra, el mas reciente.
  const fechaDeLaObra = (obraId)=>fechaDesdeInformes(informes, obraId, informeRef);

  // Cambia algo del encabezado -tipo, sistema, cantidad, cliente, dirección o
  // fecha- y el párrafo se rehace. Solo mientras nadie lo haya editado a mano:
  // en cuanto se toca, manda lo escrito y esto deja de pisarlo.
  const aplicarCambio=(patch, refInforme=informeRef, fuente="auto", keyAct=actividadSeleccionadaKey)=>{
    setForm((prev)=>{
      const siguiente={...prev,...patch};
      if(siguiente.sistemaAuto!==false){
        const detalleIndiv = fuente === "auto" ? detalleDeActividadSeleccionada(siguiente.obraId, keyAct) : "";
        const detalleTexto = detalleIndiv || queSeCertifica(siguiente.obraId, fuente);
        const texto=construirTextoSistema({
          tipo:siguiente.tipo,
          tipoSistema:siguiente.tipoSistema,
          cantidad:siguiente.cantidad,
          cliente:siguiente.cliente,
          nit:siguiente.nit,
          direccion:siguiente.direccion,
          fechaLarga:fmtL(siguiente.fecha),
          normativa:siguiente.normativa?.includes("ANSI ASC") ? "Resolución 4272 de 2021" : siguiente.normativa,
          lugar:siguiente.lugar
            || proyectoDesdeInformes(informes, siguiente.obraId, refInforme)
            || String((obras||[]).find((o)=>o.id===siguiente.obraId)?.proyecto || "").trim(),
          detalle: detalleTexto,
          escalera: { tipo: siguiente.tipoEscalera, longitud: siguiente.longitudEscalera },
          caminadero: { material: siguiente.materialCaminadero, longitud: siguiente.longitudCaminadero, baranda: siguiente.barandaCaminadero },
        });
        if(texto) siguiente.sistema=texto;
      }
      // El proximo mantenimiento va pegado a la fecha del certificado -un año
      // justo, que es lo que promete el documento- mientras nadie lo haya
      // escrito a mano.
      if(patch.fecha!==undefined && siguiente.proxMantAuto!==false){
        siguiente.proxMant=unAnoDespues(siguiente.fecha);
      }
      return siguiente;
    });
  };

  const rehacerTexto=(fuente="auto")=>{
    // Rehacer es volver a armarlo con los datos buenos, asi que la direccion
    // se vuelve a traer de la ficha del cliente en vez de usar la que quedo.
    const obraSel=obras.find((x)=>x.id===form.obraId);
    const direccionCliente=buscarDireccionCliente(obraSel, form.cliente) || form.direccion;
    const detalleTexto = (fuente === "auto" ? detalleDeActividadSeleccionada(form.obraId) : "") || queSeCertifica(form.obraId, fuente);
    const texto=construirTextoSistema({
      tipo:form.tipo,
      tipoSistema:form.tipoSistema,
      cantidad:form.cantidad,
      cliente:form.cliente,
      nit:form.nit,
      direccion:direccionCliente,
      fechaLarga:fmtL(form.fecha),
      normativa:form.normativa?.includes("ANSI ASC") ? "Resolución 4272 de 2021" : form.normativa,
      lugar:form.lugar || proyectoDeObra(form.obraId),
      detalle:detalleTexto,
      escalera:{ tipo: form.tipoEscalera, longitud: form.longitudEscalera },
      caminadero:{ material: form.materialCaminadero, longitud: form.longitudCaminadero, baranda: form.barandaCaminadero },
    });
    if(!texto){
      window.alert("Para armar el texto hace falta el cliente. Elige la obra y se completa solo.");
      return;
    }
    setForm((prev)=>({...prev,direccion:direccionCliente,sistema:texto,sistemaAuto:true}));
  };

  // Al abrir una certificacion nueva se preselecciona la primera obra real
  // y se traen sus datos, para no tener que reescribir cliente y direccion.
  // El formulario va arriba del listado (o del detalle): «Editar» y «+ Certificación»
  // desde abajo lo abrian fuera de la vista. Sube solo hasta el.
  const [formRef, subirAlFormulario] = useSubirAlFormulario();
  // Abrir el detalle de una certificacion de abajo tambien empieza arriba.
  useEffect(()=>{
    if(sel && !nueva) scrollAppToTop("auto");
  }, [sel?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const abrirNuevaCertificacion = (tipo="Certificación", obraId=null, itemDesc = "", itemCant = 0, informeId = "")=>{
    const obra = obras.find((x)=>x.id===obraId) || obras[0] || null;
    setEditId(null);
    setNuevoElem("");
    setInformeRef(informeId);
    setActividadSeleccionadaKey("");
    const fechaObra = fechaDesdeInformes(informes, obra?.id, informeId);
    const cotDeObra = sistemasDesdeCotizacionDeObra(obra?.id);
    const cantSugerida = itemCant || (itemDesc ? 1 : (cotDeObra?.cantidadTotal || 1));
    let tipoSis = itemDesc ? detectarTipoSistema(itemDesc) : "";
    // Una obra de caminaderos se certifica como caminaderos sin tener que
    // cambiar el tipo a mano.
    const porObra = !itemDesc && tipoParaObra(obra?.id, tipo);
    if (porObra?.tipo === TIPO_CERT_CAMINADEROS) { tipo = porObra.tipo; tipoSis = SISTEMA_CAMINADERO; }
    if (itemDesc && tipoSis === SISTEMA_CAMINADERO && tipo === "Certificación") tipo = TIPO_CERT_CAMINADEROS;
    const nuevo = buildCertForm({
      tipo,
      tipoSistema: tipoSis,
      // Si se certifica un item de escalera de la cotizacion, su tipo sale de
      // como esta escrito («escalera tipo gato con linea de vida...»).
      tipoEscalera: tipoEscaleraDesdeTexto(itemDesc) || undefined,
      elementos: getCertDefaultElements(tipo, tipoSis),
      obraId: obra?.id || "",
      cliente: obra?.cliente || "",
      direccion: buscarDireccionCliente(obra),
      nit: buscarNit(obra),
      cantidad: cantSugerida,
      ...(fechaObra ? {fecha:fechaObra} : {}),
    });
    if(obra?.id){
      const detalleTexto = itemDesc
        || cotDeObra?.texto
        || observacionesDesdeInformes(informes, obra.id, informeId)
        || actividadesDesdeInformes(informes, obra.id, informeId);
      const lugarObra = nuevo.lugar
        || proyectoDesdeInformes(informes, obra.id, informeId)
        || String(obra.proyecto || "").trim();
      const t = construirTextoSistema({
        tipo: nuevo.tipo,
        tipoSistema: tipoSis,
        cantidad: nuevo.cantidad,
        cliente: nuevo.cliente,
        nit: nuevo.nit,
        direccion: nuevo.direccion,
        fechaLarga: fmtL(nuevo.fecha),
        normativa: nuevo.normativa,
        lugar: lugarObra,
        detalle: detalleTexto,
        escalera: { tipo: nuevo.tipoEscalera, longitud: nuevo.longitudEscalera },
          caminadero: { material: nuevo.materialCaminadero, longitud: nuevo.longitudCaminadero, baranda: nuevo.barandaCaminadero },
      });
      if(t) nuevo.sistema = t;
      if (itemDesc) nuevo.sistemaAuto = false;
    }
    setForm(nuevo);
    setNueva(true);
    subirAlFormulario();
  };

  useEffect(() => {
    if (intencion?.pantalla === "certificaciones" && intencion?.obraId) {
      abrirNuevaCertificacion("Certificación", intencion.obraId, intencion.itemDesc || "", intencion.itemCant || 0, intencion.informeId || "");
    }
  }, [intencion]); // eslint-disable-line react-hooks/exhaustive-deps

  const editarCertificacion = (cert)=>{
    setEditId(cert.id);
    setNuevoElem("");
    setActividadSeleccionadaKey("");
    const saneado = sanitizarCertificado(cert, { clientes, obras });
    setForm(buildCertForm(saneado));
    setNueva(true);
    setSel(saneado);
    subirAlFormulario();
  };

  // Un segundo clic en «Guardar» antes de que se cierre el formulario creaba
  // otra certificación igual.
  const guardandoRef = useRef(false);

  const guardar=async()=>{
    if (guardandoRef.current) return;
    // El acta de entrega (FORM-SST-89) no bloquea el guardado: si falta o el
    // cliente no la ha firmado, solo se avisa en el banner superior del formulario.
    guardandoRef.current = true;
    try {
      // Una obra puede tener varias certificaciones (por ejemplo una para escalera,
      // otra para línea de vida vertical y otra para puntos de anclaje).
      // Si ya existe una certificación con el mismo texto exacto, se consulta para confirmar,
      // pero NUNCA se bloquea a la persona de crear varias certificaciones por obra.
      const repetida = editId ? null : certificacionRepetida(certs, { ...form, obraId: form.obraId || null });
      if (repetida) {
        const folio = repetida.numero || repetida.id;
        const textoIdentico = String(repetida.sistema || "").trim().toLowerCase() === String(form.sistema || "").trim().toLowerCase();
        if (textoIdentico) {
          const crearOtra = await confirmar({
            titulo: "Ya existe una certificación con este mismo texto",
            mensaje: `La certificación ${folio} de ${repetida.cliente || "esta obra"} ya tiene registrado exactamente este sistema. ¿Deseas guardar otra certificación adicional de todas formas?`,
            textoConfirmar: "Sí, guardar adicional",
            textoCancelar: `Ver ${folio}`,
            destructivo: false,
            conGuardando: false,
          });
          if (!crearOtra) {
            setNueva(false);
            setEditId(null);
            setSel(repetida);
            return;
          }
        }
      }
      guardarSinRepetir();
    } finally {
      setTimeout(() => { guardandoRef.current = false; }, 800);
    }
  };

  const guardarSinRepetir=()=>{
    const prev = editId ? certs.find((item) => item.id === editId) : null;
    const miUserId = ctx?.membresia?.userId || null;
    const miNombre = resolverAutorGuardado(ctx?.membresia, prev?.modificadoPorNombre);
    const obraIdNormalizado = form.obraId || null;
    const direccionSaneada = limpiarDireccionFiscal(form.direccion);
    const sistemaSaneado = sanitizarTextoSistema(form.sistema, direccionSaneada, form.lugar);
    const formLimpio = { ...form, direccion: direccionSaneada, sistema: sistemaSaneado };
    const c = {
      ...(editId
        ? { ...formLimpio, obraId: obraIdNormalizado, id: editId, estado: form.estado || "Vigente" }
        : { id: siguienteIdUnico(conRetirados(certs), "CERT"), estado: "Vigente", ...formLimpio, obraId: obraIdNormalizado }),
      // El codigo del QR no cambia nunca: un QR ya impreso tiene que seguir
      // sirviendo despues de editar el certificado.
      codigoVerificacion: prev?.codigoVerificacion || form.codigoVerificacion || nuevoCodigoVerificacion(),
      creadoPor: prev?.creadoPor || miUserId,
      creadoPorNombre: prev?.creadoPorNombre ? normalizarNombrePersona(prev.creadoPorNombre, "Camila Sepúlveda") : (resolverAutorGuardado(ctx?.membresia) || "Camila Sepúlveda"),
      creadoEn: prev?.creadoEn || new Date().toISOString(),
      modificadoPor: miUserId,
      modificadoPorNombre: miNombre || resolverAutorGuardado(ctx?.membresia, prev?.modificadoPorNombre) || "Camila Sepúlveda",
      modificadoEn: new Date().toISOString(),
    };
    setCerts(prevList=>editId ? prevList.map(item=>item.id===editId?{...item,...c}:item) : [...prevList,c]);
    setNueva(false);
    setSel(c);
    setEditId(null);
  };

  // El certificado se descarga solo, con su nombre, sin pasar por el cuadro
  // de impresion de Chrome. Igual que la cotizacion y el informe.
  const [descargandoPdf, setDescargandoPdf] = useState(false);
  // Antes de descargar o imprimir se eligen las fichas tecnicas que van al
  // final: { cert, accion: "descargar" | "imprimir" }.
  const [hojaFichas, setHojaFichas] = useState(null);

  const descargarPdf = (c = sel) => {
    if (!c || descargandoPdf) return;
    setHojaFichas({ cert: c, accion: "descargar" });
  };

  // La certificacion en Word, para editarla (sin las fichas tecnicas: son PDF).
  const [bajandoWord, setBajandoWord] = useState(false);
  const descargarWord = async (c = sel) => {
    if (!c || bajandoWord) return;
    setBajandoWord(true);
    try {
      await descargarCertificacionWord(c, { empresaConfig, clientes, obras });
    } catch (e) {
      console.error("Error al generar el Word de la certificación:", e);
      alert("No se pudo generar el Word. Inténtalo de nuevo.");
    } finally {
      setBajandoWord(false);
    }
  };

  const tituloDe = (c) => nombreDocumento(c?.tipo || "Certificación", [c?.numero || c?.id, c?.lugar, c?.cliente]);

  // Con `ventana` (la pestaña de impresion ya abierta) el PDF se manda a
  // imprimir en vez de descargarse.
  const generarPdf = async (c, fichas = [], { ventana = null } = {}) => {
    if (!c || descargandoPdf) return;
    setDescargandoPdf(true);
    try {
      if (!sel || sel.id !== c.id) {
        setSel(c);
        await new Promise((r) => setTimeout(r, 260));
      }
      let nodo = document.getElementById("pz");
      const topeQr = Date.now() + 1200;
      while (Date.now() < topeQr && (!nodo || !nodo.querySelector('img[alt="QR Validación"]'))) {
        await new Promise((r) => setTimeout(r, 50));
        nodo = document.getElementById("pz");
      }
      if (!nodo) {
        errorEnPestanaImpresion(ventana);
        alert("No se encontró el documento para generar el PDF.");
        return;
      }
      // Con la obra dentro: en una carpeta con veinte certificaciones,
      // «CERT-002» a secas no dice de cual es.
      const anexos = fichas.map((f) => ({ url: urlFicha(f), nombre: f.nombre }));
      let faltantes = [];
      if (ventana) {
        const listo = await prepararDocumentoPdf(nodo, tituloDe(c), { anexos, dibujo: DIBUJO_LIVIANO });
        faltantes = listo.faltantes;
        mostrarPdfParaImprimir(ventana, listo.blob);
      } else {
        ({ faltantes } = await descargarDocumentoPdf(nodo, tituloDe(c), { anexos, dibujo: DIBUJO_LIVIANO }));
      }
      if (faltantes.length) {
        avisar(`El documento salió sin ${faltantes.length === 1 ? "una ficha" : "algunas fichas"}\n\nNo se pudo anexar: ${faltantes.join(", ")}. Revisa la conexión e inténtalo otra vez.`);
      }
    } catch (err) {
      console.error("Error al preparar el PDF del certificado:", err);
      errorEnPestanaImpresion(ventana);
      alert(ventana
        ? "No se pudo preparar el documento con las fichas. Puedes imprimir la certificación sola eligiendo «Imprimir sin fichas»."
        : "No se pudo generar el PDF. Puedes imprimirlo con el botón de Imprimir.");
    } finally {
      setDescargandoPdf(false);
    }
  };

  const imprimir = (c) => {
    if (!c || descargandoPdf) return;
    setHojaFichas({ cert: c, accion: "imprimir" });
  };

  // Enviar por correo: primero se eligen las fichas (como al descargar) y
  // despues se revisa el correo. { cert, fichas } mientras esta abierta.
  const [enviandoCert, setEnviandoCert] = useState(null);
  const enviarPorCorreo = (c) => {
    if (!c || descargandoPdf) return;
    setHojaFichas({ cert: c, accion: "enviar" });
  };
  // El PDF que va adjunto: el mismo que se descarga, armado desde la hoja en
  // pantalla y con las fichas elegidas.
  const pdfParaEnviar = async (c, fichas = []) => {
    if (!sel || sel.id !== c.id) {
      setSel(c);
      await new Promise((r) => setTimeout(r, 260));
    }
    let nodo = document.getElementById("pz");
    const topeQr = Date.now() + 1200;
    while (Date.now() < topeQr && (!nodo || !nodo.querySelector('img[alt="QR Validación"]'))) {
      await new Promise((r) => setTimeout(r, 50));
      nodo = document.getElementById("pz");
    }
    if (!nodo) throw new Error("No se encontró el documento para generar el PDF.");
    const anexos = fichas.map((f) => ({ url: urlFicha(f), nombre: f.nombre }));
    return prepararDocumentoPdf(nodo, tituloDe(c), { anexos, dibujo: DIBUJO_LIVIANO });
  };
  // A quien va: quien recibe en la obra o, si no, el correo de la ficha del
  // cliente.
  const destinatarioDe = (c) => {
    const obra = (obras || []).find((o) => o.id === c?.obraId);
    const ficha = obra ? clienteDeObra(clientes || [], obra) : null;
    return {
      correo: obra?.recibeEmail || ficha?.email || "",
      contacto: obra?.recibeEmail ? (obra?.recibeNombre || "") : (ficha?.contacto || obra?.recibeNombre || ""),
    };
  };
  const marcarCertEnviada = (certId, { para, fecha }) => {
    setCerts((prev) => prev.map((x) => (x.id === certId ? { ...x, enviadaEn: fecha, enviadaA: para } : x)));
    setSel((prev) => (prev && prev.id === certId ? { ...prev, enviadaEn: fecha, enviadaA: para } : prev));
  };

  // Sin fichas se imprime como siempre: la pagina tal cual, con su texto
  // nitido. Con fichas se imprime el PDF ya unido (ver generarPdf).
  const imprimirCon = (c, fichas) => {
    if (!fichas.length) {
      setSel(c);
      setTimeout(() => printCurrentPz(tituloDe(c)), 250);
      return;
    }
    // La pestaña se abre aqui, en el clic: abierta despues de armar el PDF,
    // el navegador la bloquearia como ventana emergente.
    const ventana = abrirPestanaImpresionPdf(tituloDe(c));
    if (!ventana) {
      alert("El navegador bloqueó la ventana emergente. Permite las ventanas emergentes para este sitio.");
      return;
    }
    generarPdf(c, fichas, { ventana });
  };

  // En la barra superior: botones de acción fija para detalle (Volver, Editar, Descargar, Imprimir)
  // o botones de creación (+ Certificación, + Recertificación) en la lista.
  // Mismos botones y mismo orden que en informes y cotizaciones.
  const accionesCertRef = useRef({});
  // abrirNuevaCertificacion tambien va por la ref: el boton de la barra se
  // publica una vez y, sin esto, abria el formulario con las obras y
  // cotizaciones de cuando se entro a la pantalla.
  useEffect(() => { accionesCertRef.current = { editarCertificacion, descargarPdf, descargarWord, imprimir, enviarPorCorreo, abrirNuevaCertificacion, eliminarCertificacion }; });
  useAccionesPantalla(
    sel && !nueva ? (
      <div style={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "nowrap" }}>
        <Button variante="texto" tam="sm" icono="flechaIzq" onClick={() => setSel(null)}>
          Certificaciones
        </Button>
        <Button variante="texto" tam="sm" onClick={() => accionesCertRef.current.editarCertificacion(sel)}>
          Editar
        </Button>
        <Button variante="texto" tam="sm" onClick={() => accionesCertRef.current.imprimir(sel)}>
          Imprimir
        </Button>
        <Button variante="texto" tam="sm" icono="enviar" title="Enviar la certificación al cliente por correo"
          onClick={() => accionesCertRef.current.enviarPorCorreo(sel)}>
          Enviar
        </Button>
        {puedeEliminar && (
          <Button variante="texto" tam="sm" icono="papelera" title="Eliminar esta certificación"
            style={{ color: "var(--danger, #b3261e)" }}
            onClick={() => accionesCertRef.current.eliminarCertificacion(sel)}>
            Eliminar
          </Button>
        )}
        <Button variante="texto" tam="sm" icono="documento" disabled={bajandoWord}
          title="Descargar la certificación en Word para editarla"
          onClick={() => accionesCertRef.current.descargarWord(sel)}>
          {bajandoWord ? "Generando…" : "Word"}
        </Button>
        <Button
          variante="oscuro"
          tam="sm"
          icono="descargar"
          style={{ marginLeft: 6 }}
          disabled={descargandoPdf}
          onClick={() => accionesCertRef.current.descargarPdf(sel)}
        >
          {descargandoPdf ? "Generando…" : "Descargar PDF"}
        </Button>
      </div>
    ) : (!sel && !nueva) ? (
      // Botones del kit con icono: en el telefono quedan solo con el «+» y el
      // titulo del modulo ya no se corta. Ahi va solo el de certificacion: la
      // recertificacion se elige en el tipo, dentro del formulario.
      <div style={{ display: "flex", gap: 7, alignItems: "center" }}>
        {!isMobile && (
          <Button variante="secondary" tam="sm" icono="mas" onClick={() => accionesCertRef.current.abrirNuevaCertificacion("Recertificación")}>
            Recertificación
          </Button>
        )}
        <Button variante="oscuro" tam="sm" icono="mas" title="Nueva certificación" onClick={() => accionesCertRef.current.abrirNuevaCertificacion("Certificación")}>
          Certificación
        </Button>
      </div>
    ) : null,
    [sel, nueva, descargandoPdf, bajandoWord, isMobile]
  );
  useTituloPantalla(sel && !nueva ? `Certificación ${sel.numero || sel.id}` : null);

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
          titulo="Primero hay que aprobar la obra"
          pasos={[
            "Ve a Cotizaciones y abre la cotización que el cliente aceptó.",
            "Dale «Aprobar». El sistema crea la obra solo, con el mismo número.",
            "Cuando terminen el trabajo, vuelve aquí y genera el certificado.",
          ]}
          accion={
            <button
              onClick={()=>irAPantalla("cotizacion")}
              style={{...B("#1d1d1f"),fontSize:12,padding:"8px 14px",flexShrink:0,alignSelf:"center",borderRadius:10}}
            >
              Ir a Cotizaciones
            </button>
          }
        >
          Todavía no hay obras en el sistema, y el certificado se genera a partir de una obra.
        </AvisoFlujo>
      )}

      {nueva&&(
        <div ref={formRef} style={{
          ...CD,
          marginBottom: 24,
          scrollMarginTop: 16,
        }}>
          {/* Cabecera como la del informe: titulo en su tamaño de siempre, la
              norma en gris debajo y los dos datos clave como texto, sin la
              caja rosada ni la etiqueta roja. */}
          <div style={{
            marginBottom: 18,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            flexWrap: "wrap",
            gap: 12
          }}>
            <div>
              <div style={{fontSize:18,fontWeight:700,letterSpacing:"-0.015em",lineHeight:1.25,color:"var(--text-primary)"}}>
                {editId ? `Editar ${form.tipo || "Certificación"} ${form.numero || ""}` : `Nueva ${(form.tipo || "Certificación").toLowerCase()} de seguridad`}
              </div>
              <div style={{fontSize:12,color:"var(--text-tertiary)",marginTop:3}}>
                Protocolo técnico oficial · Resolución 4272 de 2021 y ANSI Z359
              </div>
            </div>

            <div style={{display:"flex",gap:20,flexWrap:"wrap"}}>
              <div>
                <div style={{fontSize:11,color:"var(--text-tertiary)"}}>Validez máxima</div>
                <div style={{fontSize:13,fontWeight:600,color:"var(--text-primary)"}}>12 meses</div>
              </div>
              <div>
                <div style={{fontSize:11,color:"var(--text-tertiary)"}}>Folio</div>
                <div style={{fontSize:13,fontWeight:600,color:"var(--text-primary)",fontVariantNumeric:"tabular-nums"}}>{form.numero || "Automático"}</div>
              </div>
            </div>
          </div>

          {/* El formulario va en pasos numerados, como cotizaciones e
              informes, con los botones de cada paso a la izquierda. */}
          <TituloPaso numero={1}>Obra y cliente</TituloPaso>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,marginBottom:12}}>
            <div><LBL>Obra asociada</LBL>{!obras.length && <div style={{fontSize:11,color:"var(--warning-text)",marginBottom:4}}>No hay obras. Aprueba una cotización para crear la obra.</div>}<select value={form.obraId} onChange={e=>{const id=e.target.value;setInformeRef("");setActividadSeleccionadaKey("");const o=obras.find(x=>x.id===id);const f=fechaDeLaObra(id);const c=sistemasDesdeCotizacionDeObra(id);aplicarCambio({obraId:id,cliente:o?.cliente||"",direccion:buscarDireccionCliente(o),nit:buscarNit(o),cantidad:c?.cantidadTotal || 1,...(f?{fecha:f}:{}),...(tipoParaObra(id, form.tipo)||{})}, "", "auto", "");}} style={SI}>{obrasMasNuevasPrimero(obras).map(o=><option key={o.id} value={o.id}>{o.id} · {o.cliente}</option>)}</select></div>
            {/* Una obra con varias sedes lleva un informe por sede, y de cada
                uno sale su propia certificacion. Aqui se elige cual. */}
            {informesDeObra(form.obraId).length > 1 && (
              <div style={{gridColumn:"span 2"}}>
                <LBL>¿De cuál informe?</LBL>
                <select
                  value={informeRef}
                  onChange={e=>{
                    const id=e.target.value;
                    setInformeRef(id);
                    const inf=(informes||[]).find((x)=>x.id===id);
                    if(!inf) return;
                    // El "instalados en" es el NOMBRE del proyecto del informe
                    // -"CREAFAM SEDE SAN BLAS"-, no su localizacion, que es la
                    // direccion de la sede y no pinta nada ahi.
                    //
                    // La direccion se vuelve a traer de la ficha del cliente:
                    // antes se pisaba con la del informe y en el documento
                    // salia la de la sede en vez de la del cliente.
                    const obraSel=obras.find((x)=>x.id===form.obraId);
                    aplicarCambio({
                      direccion:buscarDireccionCliente(obraSel, form.cliente),
                      lugar:proyectoDesdeInformes(informes, form.obraId, id),
                      ...(inf.periodoFin || inf.fechaInforme ? {fecha:inf.periodoFin || inf.fechaInforme} : {}),
                    }, id);
                  }}
                  style={SI}
                >
                  <option value="">Todos los informes de la obra</option>
                  {informesDeObra(form.obraId).map((inf)=>(
                    <option key={inf.id} value={inf.id}>
                      {inf.id} · {inf.proyecto || inf.localizacion || "sin nombre"}
                      {inf.periodoFin ? ` · hasta ${fmtD(inf.periodoFin)}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Aviso del acta de entrega con tokens minimalistas */}
            {(() => {
              if (editId || !estadosActasListos) return null;
              const obraSel = obras.find((x) => x.id === form.obraId);
              const motivo = obraSel ? motivoActaPendiente(obraSel, estadosActas) : "";
              if (!motivo) return null;
              return (
                <div style={{gridColumn:"span 3",padding:"10px 14px",borderRadius:10,background:"var(--danger-bg)",color:"var(--danger-text)",fontSize:12,lineHeight:1.45}}>
                  <strong>
                    {motivo === "sin-acta"
                      ? "Esta obra no tiene acta de entrega (FORM-SST-89)."
                      : "El cliente todavía no ha firmado el acta de entrega (FORM-SST-89)."}
                  </strong>{" "}
                  {AVISO_ACTA_SIN_FIRMAR}
                </div>
              );
            })()}
            <div><LBL>Tipo</LBL><select value={form.tipo} onChange={e=>{
              const t=e.target.value;
              const esEsc = t === "Certificación de Escaleras";
              const esCam = t === TIPO_CERT_CAMINADEROS;
              // Una recertificacion de un caminadero sigue siendo de caminadero.
              const sigueCaminadero = t === "Recertificación" && form.tipoSistema === SISTEMA_CAMINADERO;
              const nuevoTipoSistema = esEsc ? "Escalera fija"
                : esCam || sigueCaminadero ? SISTEMA_CAMINADERO
                : (["Escalera fija", SISTEMA_CAMINADERO].includes(form.tipoSistema) ? "" : form.tipoSistema);
              aplicarCambio({
                tipo: t,
                tipoSistema: nuevoTipoSistema,
                formatoEscalera: esEsc,
                normativa: esEsc ? "ANSI ASC A14.5-2017 & Resolución 4272 de 2021" : "Resolución 4272 de 2021",
                elementos: getCertDefaultElements(t, nuevoTipoSistema),
              });
            }} style={SI}>{["Certificación","Recertificación","Certificación de Escaleras",TIPO_CERT_CAMINADEROS].map(t=><option key={t}>{t}</option>)}</select></div>
            <div><LBL>Número</LBL><input value={form.numero} onChange={e=>setForm({...form,numero:e.target.value})} placeholder="C-2026-001" style={SI}/></div>
            <div>
              <LBL>Fecha</LBL>
              <input type="date" value={form.fecha} onChange={e=>aplicarCambio({fecha:e.target.value})} style={SI}/>
              {fechaDeLaObra(form.obraId) && (
                <div style={{fontSize:11,color: form.fecha===fechaDeLaObra(form.obraId) ? "var(--success-text)" : "var(--warning-text)", marginTop:3, lineHeight:1.4}}>
                  {form.fecha===fechaDeLaObra(form.obraId)
                    ? <>Es el fin del período del informe de {form.obraId}.</>
                    : <>El informe de {form.obraId} termina el {fmtD(fechaDeLaObra(form.obraId))}.</>}
                </div>
              )}
            </div>
            <div><LBL>Cliente</LBL><input value={form.cliente} onChange={e=>aplicarCambio({cliente:e.target.value})} onBlur={e=>{
              const nombre=normalizarRazonSocial(e.target.value);
              const nit=form.nit || buscarNit(null,nombre);
              const dir=form.direccion || buscarDireccionCliente(null,nombre);
              aplicarCambio({cliente:nombre,nit,direccion:dir});
            }} style={SI}/></div>
            <div><LBL>NIT</LBL><input value={form.nit} onChange={e=>aplicarCambio({nit:e.target.value})} style={SI}/></div>
            <div style={{gridColumn:"span 2"}}><LBL>Dirección del cliente</LBL><input value={form.direccion} onChange={e=>aplicarCambio({direccion:e.target.value})} onBlur={e=>{const v=limpiarDireccionFiscal(normalizarFrase(e.target.value));if(v!==form.direccion)aplicarCambio({direccion:v});}} style={SI}/></div>
            <div>
              <LBL>Próximo mantenimiento</LBL>
              <input type="date" value={form.proxMant}
                onChange={e=>setForm({...form,proxMant:e.target.value,proxMantAuto:false})} style={SI}/>
              {!form.proxMant && (
                <div style={{fontSize:11,color:"var(--warning-text)",marginTop:3,lineHeight:1.4}}>
                  Sin esta fecha la certificación no aparece en Vencimientos ni en las alertas.
                </div>
              )}
            </div>
          </div>

          <TituloPaso numero={2} style={PASO_SEPARADO}>Sistema certificado</TituloPaso>

          {/* Desplegable minimalista estilo Apple para certificar por actividad o sistema individual */}
          {(() => {
            const itemsCot = itemsIndividualesCotizacion(form.obraId);
            if (!itemsCot.length) return null;
            return (
              <div style={{ marginBottom: 12 }}>
                <LBL>Certificar por actividad o sistema individual</LBL>
                <select
                  value={actividadSeleccionadaKey}
                  onChange={(e) => {
                    const val = e.target.value;
                    setActividadSeleccionadaKey(val);
                    if (!val) {
                      const c = sistemasDesdeCotizacionDeObra(form.obraId);
                      const tBase = form.tipo === "Certificación de Escaleras" ? "Certificación" : form.tipo;
                      aplicarCambio({
                        tipo: tBase,
                        tipoSistema: "",
                        formatoEscalera: false,
                        normativa: "Resolución 4272 de 2021",
                        cantidad: c?.cantidadTotal || 1,
                        elementos: getCertDefaultElements(tBase, ""),
                        sistemaAuto: true,
                      }, informeRef, "auto", "");
                      return;
                    }
                    if (val.startsWith("cot-")) {
                      const idx = Number(val.replace("cot-", ""));
                      const item = itemsCot[idx];
                      if (item) certificarItemIndividual(item);
                    }
                  }}
                  style={SI}
                >
                  <option value="">Todos los sistemas contratados en la obra</option>
                  {itemsCot.map((item, idx) => (
                    <option key={`cot-${idx}`} value={`cot-${idx}`}>
                      {item.desc} · {item.cant} {item.unidad}
                    </option>
                  ))}
                </select>
              </div>
            );
          })()}

          {/* Caminaderos: material, longitud y baranda. Arman el parrafo cuando
              la obra no trae una cotizacion de la que sacarlo. */}
          {esCertificacionCaminadero(form) && (
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1.4fr 1fr 1fr", gap: 12, marginBottom: 12 }}>
              <div>
                <LBL>Material del caminadero</LBL>
                <select value={MATERIALES_CAMINADERO.includes(form.materialCaminadero) ? form.materialCaminadero : "OTRO"}
                  onChange={(e) => aplicarCambio({ materialCaminadero: e.target.value === "OTRO" ? "" : e.target.value })} style={SI}>
                  {MATERIALES_CAMINADERO.map((m) => <option key={m} value={m}>{m.charAt(0) + m.slice(1).toLowerCase()}</option>)}
                  <option value="OTRO">Otro material…</option>
                </select>
                {!MATERIALES_CAMINADERO.includes(form.materialCaminadero) && (
                  <input value={form.materialCaminadero || ""} placeholder="Escribe el material…"
                    onChange={(e) => aplicarCambio({ materialCaminadero: e.target.value.toUpperCase() })}
                    style={{ ...SI, marginTop: 6 }} />
                )}
              </div>
              <div>
                <LBL>Longitud (m)</LBL>
                <input value={form.longitudCaminadero || ""} inputMode="decimal" placeholder="Ej: 30"
                  onChange={(e) => aplicarCambio({ longitudCaminadero: e.target.value })} style={SI} />
              </div>
              <div>
                <LBL>¿Lleva baranda?</LBL>
                <select value={form.barandaCaminadero === false ? "no" : "si"}
                  onChange={(e) => {
                    const baranda = e.target.value === "si";
                    const base = getCertDefaultElements(TIPO_CERT_CAMINADEROS, SISTEMA_CAMINADERO);
                    aplicarCambio({
                      barandaCaminadero: baranda,
                      // Sin baranda, la baranda sale de los elementos.
                      elementos: baranda ? base : base.filter((el) => !/baranda/i.test(el)),
                    });
                  }} style={SI}>
                  <option value="si">Sí, con baranda lateral</option>
                  <option value="no">No</option>
                </select>
              </div>
            </div>
          )}

          {/* Parámetros de Escaleras integrados al diseño minimalista (siempre 3 hojas fijas) */}
          {(form.formatoEscalera || form.tipo === "Certificación de Escaleras" || form.tipoSistema === "Escalera fija") && (
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1.4fr 1fr 1fr 0.8fr", gap: 12, marginBottom: 12 }}>
              <div>
                <LBL>Tipo de escalera</LBL>
                <select
                  value={
                    ["TIPO GATO", "TIPO GATO CON LÍNEA DE VIDA VERTICAL", "TIPO GATO CON JAULA DE SEGURIDAD", "ESCALERA MARINERA", "ESCALERA FIJA VERTICAL"].includes(form.tipoEscalera)
                      ? form.tipoEscalera
                      : (form.tipoEscalera ? "OTRO" : "TIPO GATO")
                  }
                  onChange={(e) => {
                    const v = e.target.value;
                    // El tipo y la longitud van en el parrafo del certificado:
                    // se rehace mientras nadie lo haya editado a mano.
                    // «Otro» deja escrito «ESCALERA » para que aparezca el
                    // campo donde se termina de escribir (antes no hacia nada).
                    aplicarCambio({ tipoEscalera: v === "OTRO" ? "ESCALERA " : v });
                  }}
                  style={SI}
                >
                  <option value="TIPO GATO">Tipo gato</option>
                  <option value="TIPO GATO CON LÍNEA DE VIDA VERTICAL">Tipo gato con línea de vida vertical</option>
                  <option value="TIPO GATO CON JAULA DE SEGURIDAD">Tipo gato con jaula de seguridad</option>
                  <option value="ESCALERA MARINERA">Escalera marinera</option>
                  <option value="ESCALERA FIJA VERTICAL">Escalera fija vertical</option>
                  <option value="OTRO">Otro tipo de escalera…</option>
                </select>
                {form.tipoEscalera && !["TIPO GATO", "TIPO GATO CON LÍNEA DE VIDA VERTICAL", "TIPO GATO CON JAULA DE SEGURIDAD", "ESCALERA MARINERA", "ESCALERA FIJA VERTICAL"].includes(form.tipoEscalera) && (
                  <input
                    value={form.tipoEscalera || ""}
                    onChange={e => aplicarCambio({ tipoEscalera: e.target.value.toUpperCase() })}
                    placeholder="Escribe el tipo de escalera…"
                    style={{ ...SI, marginTop: 6 }}
                  />
                )}
              </div>
              <div>
                <LBL>Longitud / altura</LBL>
                <input
                  value={form.longitudEscalera || ""}
                  onChange={e => aplicarCambio({ longitudEscalera: e.target.value })}
                  placeholder="Ej: 5.5 metros"
                  style={SI}
                />
              </div>
              <div>
                <LBL>Carga de prueba</LBL>
                <input
                  value={form.cargaPrueba || "1200 lb – 544,3 kg"}
                  onChange={e => setForm(p => ({ ...p, cargaPrueba: e.target.value }))}
                  placeholder="1200 lb – 544,3 kg"
                  style={SI}
                />
              </div>
              <div>
                <LBL>Garantía (años)</LBL>
                <input
                  type="number"
                  min="1"
                  max="10"
                  inputMode="numeric"
                  value={form.garantiaAnos ?? 2}
                  onChange={e => setForm(p => ({ ...p, garantiaAnos: e.target.value === "" ? "" : Math.max(1, Math.min(10, Math.round(Number(e.target.value) || 1))) }))}
                  style={SI}
                />
              </div>
            </div>
          )}

          <div style={{marginBottom:12}}>
            <LBL>¿Dónde se instaló?</LBL>
            <input
              value={form.lugar || ""}
              onChange={e=>aplicarCambio({lugar:e.target.value})}
              onBlur={e=>{const v=normalizarFrase(e.target.value);if(v!==form.lugar)aplicarCambio({lugar:v});}}
              placeholder={proyectoDeObra(form.obraId) || "El cuarto de ascensores · La cubierta del bloque 2…"}
              style={SI}
            />
          </div>

          <div style={{marginBottom:14}}>
            {/* Rotulo arriba y sus botones debajo, a la izquierda: a la
                derecha se veian perdidos. */}
            <LBL>Texto del certificado</LBL>
            <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:8}}>
              <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
                {sistemasDesdeCotizacionDeObra(form.obraId)?.texto && (
                  <Button
                    variante="secondary"
                    tam="sm"
                    onClick={() => {
                      const c = sistemasDesdeCotizacionDeObra(form.obraId);
                      if (c?.texto) {
                        setActividadSeleccionadaKey(""); aplicarCambio({ cantidad: c.cantidadTotal, sistemaAuto: true }, informeRef, "cotizacion", "");
                      }
                    }}
                    title="Cargar todos los sistemas contratados desde la cotización vinculada"
                  >
                    Desde cotización ({obras.find(o=>o.id===form.obraId)?.cotizacionId ? (cotizaciones.find(c=>c.id===obras.find(o=>o.id===form.obraId)?.cotizacionId)?.numero || "Cot") : "Cot"})
                  </Button>
                )}
                {(observacionesDesdeInformes(informes, form.obraId, informeRef) || actividadesDesdeInformes(informes, form.obraId, informeRef)) && (
                  <Button
                    variante="secondary"
                    tam="sm"
                    onClick={() => { setActividadSeleccionadaKey(""); aplicarCambio({ sistemaAuto: true }, informeRef, "informe", ""); }}
                    title="Cargar la redacción registrada en el informe de actividades"
                  >
                    Desde informe
                  </Button>
                )}
                <BotonCorregir
                  valor={form.sistema}
                  onChange={(v)=>setForm(p=>({...p,sistema:normalizarTextoCertificacion(v),sistemaAuto:false}))}
                  compacto
                />
                <Button variante="secondary" tam="sm" onClick={()=>rehacerTexto("auto")}>
                  Rehacer
                </Button>
              </div>
            </div>
            <textarea
              value={form.sistema}
              onChange={e=>setForm({...form,sistema:e.target.value,sistemaAuto:false})}
              onBlur={e=>{const v=normalizarTextoCertificacion(e.target.value);if(v!==form.sistema)setForm(p=>({...p,sistema:v}));}}
              rows={4}
              placeholder="Se arma solo al llenar el tipo, el sistema y el cliente. También puedes escribirlo a mano."
              spellCheck lang="es"
              style={{...SI,resize:"vertical"}}
            />
          </div>

          <div style={{marginBottom:18}}>
            <TituloPaso numero={3} style={PASO_SEPARADO}>Elementos y componentes ({form.elementos.length})</TituloPaso>

            <div style={{display:"flex",flexDirection:"column",marginBottom:12}}>
              {form.elementos.map((el,i)=>(
                <div key={i} style={{
                  display:"flex",
                  gap:10,
                  alignItems:"center",
                  borderTop: i===0 ? "none" : "1px solid var(--separator)",
                  padding:"4px 2px"
                }}>
                  <span style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: "var(--text-tertiary)",
                    width: 24,
                    textAlign: "center",
                    flexShrink: 0,
                    fontVariantNumeric: "tabular-nums"
                  }}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <input
                    value={el}
                    onChange={e=>setForm({...form,elementos:form.elementos.map((x,j)=>j===i?e.target.value:x)})}
                    onBlur={e=>{
                      const auto=corregirOrtografiaLocal(e.target.value);
                      if(auto!==el)setForm(prev=>({...prev,elementos:prev.elementos.map((x,j)=>j===i?auto:x)}));
                    }}
                    style={{...SI,fontSize:13,border:"none",background:"transparent",padding:"4px 0",boxShadow:"none"}}
                  />
                  <button
                    type="button"
                    onClick={()=>setForm({...form,elementos:form.elementos.filter((_,j)=>j!==i)})}
                    title="Eliminar elemento"
                    style={{
                      background:"transparent",
                      border:"none",
                      color:"var(--text-tertiary)",
                      borderRadius:6,
                      width:28,
                      height:28,
                      cursor:"pointer",
                      fontSize:14,
                      display:"flex",
                      alignItems:"center",
                      justifyContent:"center",
                      flexShrink:0
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <div style={{display:"flex",gap:10}}>
              <input
                value={nuevoElem}
                onChange={e=>setNuevoElem(e.target.value)}
                onKeyDown={e=>{
                  if(e.key==="Enter"){
                    e.preventDefault();
                    if(nuevoElem.trim()){
                      const val=corregirOrtografiaLocal(nuevoElem.trim());
                      setForm({...form,elementos:[...form.elementos,val]});
                      setNuevoElem("");
                    }
                  }
                }}
                placeholder="Escribe un componente y presiona Enter para agregar…"
                style={{...SI,fontSize:13,flex:1}}
              />
              <Button
                variante="secondary"
                onClick={()=>{
                  if(nuevoElem.trim()){
                    const val=corregirOrtografiaLocal(nuevoElem.trim());
                    setForm({...form,elementos:[...form.elementos,val]});
                    setNuevoElem("");
                  }
                }}
                style={{flexShrink:0}}
              >
                + Agregar
              </Button>
            </div>
          </div>
          {/* En el telefono queda pegada abajo: el formulario es largo. */}
          <div style={{display:"flex",gap:10,marginTop:18,paddingTop:14,borderTop:"1px solid var(--separator)",
            ...(isMobile ? BARRA_GUARDAR_MOVIL : {})}}>
            <Button variante="oscuro" tam="lg" style={isMobile ? {flex:1} : undefined} onClick={guardar}>
              {editId ? "Guardar cambios" : "Guardar certificación"}
            </Button>
            <Button variante="texto" onClick={()=>{setNueva(false);setEditId(null);}}>
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {/* Se esconde mientras se esta llenando una certificacion: la pantalla se
          dedica al formulario y no a las que ya estan hechas. */}
      {!sel&&!nueva&&(
        <ListaCertificaciones
          certs={certs}
          acciones={{
            ver: (c)=>setSel(c),
            editar: (c)=>editarCertificacion(c),
            descargarPdf: (c)=>descargarPdf(c),
            word: (c)=>descargarWord(c),
            imprimir: (c)=>imprimir(c),
            // Sin permiso de escritura (rol Consulta, por ejemplo) no sale.
            ...(puedeEliminar ? { eliminar: (c)=>eliminarCertificacion(c) } : {}),
          }}
        />
      )}

      {sel && !nueva && (
        <CertificacionDetalle
          cert={sel}
          onVolver={()=>setSel(null)}
          onEditar={editarCertificacion}
          onImprimir={imprimir}
          onDescargarPdf={descargarPdf}
          accionesEnBarra
        />
      )}

      {hojaFichas && (
        <HojaFichasTecnicas
          key={`${hojaFichas.cert.id}-${hojaFichas.accion}`}
          cert={hojaFichas.cert}
          accion={hojaFichas.accion}
          abierta
          onCerrar={() => setHojaFichas(null)}
          onDescargar={(fichas) => {
            const { cert, accion } = hojaFichas;
            setHojaFichas(null);
            if (accion === "imprimir") imprimirCon(cert, fichas);
            else if (accion === "enviar") setEnviandoCert({ cert, fichas });
            else generarPdf(cert, fichas);
          }}
        />
      )}

      {enviandoCert && (() => {
        const { cert, fichas } = enviandoCert;
        const { correo, contacto } = destinatarioDe(cert);
        return (
          <EnviarCertificacion
            key={cert.id}
            cert={cert}
            correo={correo}
            contacto={contacto}
            prepararPdf={() => pdfParaEnviar(cert, fichas)}
            onCerrar={() => setEnviandoCert(null)}
            onEnviado={(info) => marcarCertEnviada(cert.id, info)}
          />
        );
      })()}
    </div>
  );
}

// ======================================================
// INFORMES DE ACTIVIDADES
// ======================================================

