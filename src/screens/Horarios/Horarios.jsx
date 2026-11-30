import Av from "../../components/ui/Av";
import NuevoEmpleadoRapido from "../../components/NuevoEmpleadoRapido";
import PlanillaDia, { VistaPreviaImagenDia } from "./PlanillaDia";
import HistorialPersonal from "./HistorialPersonal";
import {
  Button, Card, Callout, Icono, Lista, ListRow, Sheet,
} from "../../components/ui";
import { ESPACIO, TIPO } from "../../styles/designTokens";
import { useMemo, useState } from "react";
import { PAL } from "../../styles/tokens";
import { fmtD, fmtL, today } from "../../lib/format";
import { abrirWhatsApp, normalizarCelular } from "../../lib/whatsapp";
import { puedeCrearPersonal } from "../../lib/permisos";
import { normalizarMayusculas } from "../../lib/normalizarEntrada";
import { resolverAutorGuardado } from "../../lib/autorAuditoria";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { confirmar } from "../../lib/dialogos";

// Los turnos se arman en la planilla «Actividades y clientes» (PlanillaDia):
// se elige la obra, se agregan las personas y se escribe la actividad en la
// misma hoja. Antes habia ademas un formulario «Nuevo horario» que hacia lo
// mismo por otro camino; se quito porque ya no se usaba y eran dos formas de
// hacer una sola cosa.

// Aire debajo de cada bloque. El kit no lo trae: lo pone quien coloca la pieza.
const SEPARA = { marginBottom: ESPACIO.lg };

// Fechas como texto AAAA-MM-DD, calculadas con la hora local. Con
// toISOString una fecha de madrugada podia saltar al dia anterior por la zona
// horaria.
const aIso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const desdeIso = (iso) => new Date(`${iso}T12:00:00`);
const sumarDias = (iso, n) => {
  const d = desdeIso(iso);
  d.setDate(d.getDate() + n);
  return aIso(d);
};

// Cabecera de una tarjeta: titulo a la izquierda y, si hay, una accion a la
// derecha. La misma que usa el Dashboard, para que las dos pantallas se lean
// igual.
function CabeceraCard({ titulo, descripcion, accion }) {
  return (
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap",
      gap: ESPACIO.md, paddingBottom: ESPACIO.md, marginBottom: ESPACIO.md,
      borderBottom: "1px solid var(--separator)",
    }}>
      <div style={{ minWidth: 0, flex: "1 1 170px" }}>
        <h2 style={{ ...TIPO.headline, color: "var(--text-primary)", margin: 0 }}>{titulo}</h2>
        {descripcion && (
          <div style={{ ...TIPO.caption, fontWeight: 400, color: "var(--text-tertiary)", marginTop: 2 }}>
            {descripcion}
          </div>
        )}
      </div>
      {accion}
    </div>
  );
}

export default function Horarios({ctx}){
  const isMobile = useIsMobile();
  const {obras,setObras,empleados,horarios,setHorarios,irAPantalla,membresia}=ctx;
  const fmtHora12Local=(hhmm)=>{
    if(!hhmm || !String(hhmm).includes(':')) return hhmm || "";
    const [hs,ms] = String(hhmm).trim().split(':');
    const h = Number(hs);
    if(Number.isNaN(h)) return hhmm;
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = ((h + 11) % 12) + 1;
    return (String(h12).padStart(2,'0')) + ":" + (ms) + " " + (suffix);
  };

  const fmtTurno12Local=(turno)=>{
    if(!turno) return "";
    const raw = String(turno).trim();
    if(raw.toLowerCase()==='turno completo') return 'Turno completo';
    const parts = raw.split('-').map(p=>p.trim()).filter(Boolean);
    if(parts.length===2 && parts[0].includes(':') && parts[1].includes(':')){
      return (fmtHora12Local(parts[0])) + " - " + (fmtHora12Local(parts[1]));
    }
    return raw;
  };

  const [nuevoEmp,setNuevoEmp]=useState(false);
  const [verHistorial,setVerHistorial]=useState(false);
  // La pantalla abre en el proximo dia de trabajo, no en hoy: aqui se arma la
  // programacion de mañana (el sabado, la del lunes). Hoy queda a un toque.
  const [fechaF,setFechaF]=useState(()=>{
    const manana = sumarDias(today(),1);
    return desdeIso(manana).getDay()===0 ? sumarDias(manana,1) : manana;
  });
  // {texto, ok}. Un fallo al abrir WhatsApp salia en verde igual que un envio
  // correcto, asi que se leia como si hubiera salido bien.
  const [notif,setNotif]=useState(null);
  // Cuando el turno se asigna a un grupo no se pueden abrir seis WhatsApp de
  // golpe -el navegador bloquea las ventanas y quedan avisos a medias-, asi que
  // los turnos quedan guardados y el envio se hace de a uno desde aqui.
  const [porAvisar,setPorAvisar]=useState([]);
  // Mensaje del dia listo para pegar en el grupo. Se muestra en pantalla.
  const [mensajeGrupo,setMensajeGrupo]=useState(null);
  const [copiado,setCopiado]=useState(false);
  const dia=horarios.filter(h=>h.fecha===fechaF);

  // La direccion escrita a mano en la planilla (migracion 087). La de la obra
  // viene de la cotizacion y muchas veces no es la del sitio; la corregida se
  // guarda en el turno, sin tocar la obra.
  //
  // Para una obra en un dia: la que ya tengan sus turnos de ese dia y, si
  // todavia no hay, la del ultimo dia que se programo. Asi la correccion se
  // hace una vez y sigue saliendo los dias siguientes. Vacio = la de la obra.
  const direccionVigente=(obraId, fecha)=>{
    const delDia = horarios.find((h)=>h.obraId===obraId && h.fecha===fecha);
    if(delDia) return String(delDia.direccion||"").trim();
    const ultimo = horarios
      .filter((h)=>h.obraId===obraId)
      .sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)))[0];
    return String(ultimo?.direccion||"").trim();
  };

  // El lugar que se le dice a la gente: la direccion corregida si la hay.
  const lugarDe=(o, turnos)=>{
    const manual = (turnos||[]).map((t)=>String(t?.direccion||"").trim()).find(Boolean);
    return manual || o?.direccion || o?.ciudad || "";
  };

  const armarTurno=(inicio,fin)=>{
    if(!inicio || !fin) return "";
    return (inicio) + " - " + (fin);
  };

  // El texto que le llega a una persona. Vive aparte porque lo usan dos cosas:
  // el boton que abre su WhatsApp y la exportacion para el envio automatico.
  const armarMensajePersonal=(e,o,f,turnos)=>{
    const lineaTurno=(item,idx)=>(idx+1) + ". " + (fmtTurno12Local(item.turno)) + (item.tarea ? " - " + (item.tarea) : "");
    // Varios dias en un solo mensaje: los turnos van agrupados por fecha. Si
    // no, la persona recibia una lista de horas sin saber de que dia era cada una.
    const fechas=[...new Set(turnos.map((t)=>t.fecha||f))].sort();
    if(fechas.length>1){
      // Lo normal es el mismo turno todos los dias: entonces va una sola vez,
      // con la lista de dias, en vez de repetirlo dia por dia.
      const firmaDe=(fecha)=>turnos.filter((t)=>(t.fecha||f)===fecha).map((t)=>`${t.turno}|${t.tarea}`).sort().join("§");
      if(fechas.every((fecha)=>firmaDe(fecha)===firmaDe(fechas[0]))){
        const diasTexto=fechas.map((fecha)=>fmtD(fecha)||fecha).join(", ");
        return [
          "Hola " + (e.nombre) + ", has sido asignado a la obra *" + (normalizarMayusculas(o.proyecto)) + "* del cliente *" + (normalizarMayusculas(o.cliente)) + "* en *" + lugarDe(o,turnos) + "* estos " + fechas.length + " días:",
          "*" + diasTexto + "*",
          "",
          "Turnos asignados (cada día):",
          turnos.filter((t)=>(t.fecha||f)===fechas[0]).map(lineaTurno).join("\n"),
          "",
          "Por favor confirma tu asistencia.",
          "*INGEANCLAJES S.A.S*",
        ].join("\n");
      }
      const porDia=fechas.map((fecha)=>[
        "*" + (fmtL(fecha) || fecha) + "*",
        ...turnos.filter((t)=>(t.fecha||f)===fecha).map(lineaTurno),
      ].join("\n"));
      return [
        "Hola " + (e.nombre) + ", has sido asignado a la obra *" + (normalizarMayusculas(o.proyecto)) + "* del cliente *" + (normalizarMayusculas(o.cliente)) + "* en *" + lugarDe(o,turnos) + "* estos " + fechas.length + " días:",
        "",
        porDia.join("\n\n"),
        "",
        "Por favor confirma tu asistencia.",
        "*INGEANCLAJES S.A.S*",
      ].join("\n");
    }
    const fechaMsg = fmtD(f) || f;
    const detalle = turnos.map(lineaTurno).join("\n");
    // Las lineas llevan saltos de verdad. Antes se escribian escapados y
    // WhatsApp los mostraba tal cual: el mensaje llegaba como un bloque con
    // las barras a la vista.
    return [
      "Hola " + (e.nombre) + ", has sido asignado a la obra *" + (normalizarMayusculas(o.proyecto)) + "* del cliente *" + (normalizarMayusculas(o.cliente)) + "* para el día *" + (fechaMsg) + "* en *" + lugarDe(o,turnos) + "*.",
      "",
      "Turnos asignados:",
      detalle,
      "",
      "Por favor confirma tu asistencia.",
      "*INGEANCLAJES S.A.S*",
    ].join("\n");
  };

  const enviarWA=(eid,oid,f,turnosInfo=[])=>{
    const e=empleados.find(x=>x.id===eid);
    const o=obras.find(x=>x.id===oid);
    if(!e||!o||!turnosInfo.length) return;

    // Sin hora no se manda nada. Un mensaje que dice "has sido asignado" y deja
    // el renglon del turno en blanco no le sirve a nadie, y el trabajador
    // termina llamando a preguntar a que hora entra.
    const conHorario = turnosInfo.filter((item)=>String(item?.turno||"").trim());
    if(!conHorario.length){
      setNotif({ok:false, texto:
        `El turno de ${e.nombre} quedó sin horario, así que no se envió el mensaje. ` +
        "Bórralo y vuelve a asignarlo poniendo la hora de entrada y la de salida."});
      setTimeout(()=>setNotif(null),9000);
      return;
    }

    const msg = armarMensajePersonal(e,o,f,conHorario);
    const problema = abrirWhatsApp(e.tel, msg);
    setNotif(problema
      ? {ok:false, texto: e.nombre + ": " + problema + " El turno quedó guardado; avísale por otro medio."}
      : {ok:true, texto: "WhatsApp abierto para " + (e.nombre) + " · +" + normalizarCelular(e.tel)});
    setTimeout(()=>setNotif(null),8000);
  };

  // Copiar el dia anterior: la cuadrilla casi siempre repite. Se busca el
  // ultimo dia con turnos en las dos semanas anteriores al que se esta viendo.
  const diaAnteriorConTurnos = useMemo(()=>{
    for(let i=1;i<=14;i++){
      const f=sumarDias(fechaF,-i);
      if(horarios.some((h)=>h.fecha===f)) return f;
    }
    return null;
  }, [fechaF, horarios]);

  const copiarDiaAnterior=async()=>{
    if(!diaAnteriorConTurnos) return;
    const origen=horarios.filter((h)=>h.fecha===diaAnteriorConTurnos);
    const nuevos=origen
      .filter((h)=>obras.some((o)=>o.id===h.obraId) && empleados.some((e)=>e.id===h.empleadoId))
      .map((h)=>({empleadoId:h.empleadoId, obraId:h.obraId, fecha:fechaF, turno:h.turno, tarea:h.tarea, cantidad:h.cantidad||"", encuentro:h.encuentro||"", direccion:h.direccion||""}))
      .filter((p)=>!horarios.some((h)=>
        h.empleadoId===p.empleadoId && h.obraId===p.obraId && h.fecha===p.fecha && h.turno===p.turno
      ));
    if(!nuevos.length){
      setNotif({ok:false,texto:`Los turnos del ${fmtD(diaAnteriorConTurnos)} ya están en este día.`});
      setTimeout(()=>setNotif(null),7000);
      return;
    }
    const personas=new Set(nuevos.map((n)=>n.empleadoId)).size;
    if(!(await confirmar(
      `¿Copiar ${nuevos.length} turno(s) de ${personas} persona(s) del ${fmtD(diaAnteriorConTurnos)} al ${fmtD(fechaF)}?\n\n` +
      "Quedan iguales: obra, horario y tarea. Después puedes quitar o cambiar los que no aplican."
    ))) return;

    const autorActual = resolverAutorGuardado(ctx?.membresia);
    const ahoraIso = new Date().toISOString();
    setHorarios((p)=>[
      ...p,
      ...nuevos.map((item,idx)=>({
        id:"H" + (Date.now()) + "c" + (idx),
        ...item,
        creadoPor: ctx?.membresia?.userId || null,
        creadoPorNombre: autorActual || "Camila Sepúlveda",
        creadoEn: ahoraIso,
        modificadoPor: ctx?.membresia?.userId || null,
        modificadoPorNombre: autorActual || "Camila Sepúlveda",
        modificadoEn: ahoraIso,
      })),
    ]);

    // Igual que al guardar un grupo: los avisos quedan listos para mandarse.
    const claves=[...new Set(nuevos.map((n)=>`${n.empleadoId}|${n.obraId}`))];
    setPorAvisar(claves.map((clave)=>{
      const [empleadoId,obraId]=clave.split("|");
      return {empleadoId, obraId, fecha:fechaF,
        turnos:nuevos.filter((n)=>n.empleadoId===empleadoId && n.obraId===obraId), enviado:false};
    }));
    setNotif({ok:true,texto:`Se copiaron ${nuevos.length} turno(s) del ${fmtD(diaAnteriorConTurnos)}. Avísales abajo.`});
    setTimeout(()=>setNotif(null),10000);
  };

  // Los turnos tambien se comparten en un grupo de WhatsApp, y a un grupo no
  // se puede escribir desde el sistema: ni el enlace wa.me ni la API oficial
  // de WhatsApp admiten grupos. Asi que se arma el mensaje del dia y se deja
  // en el portapapeles, para pegarlo de un toque.
  const armarMensajeDelDia=()=>{
    const porObra=new Map();
    dia.forEach((h)=>{
      if(!porObra.has(h.obraId)) porObra.set(h.obraId,[]);
      porObra.get(h.obraId).push(h);
    });

    // Cada dato con su rotulo y en su renglon. Antes iban el proyecto en
    // negrita y debajo "cliente · direccion" separados por un punto, y en el
    // grupo no habia forma de saber cual era la obra, cual el cliente y cual la
    // direccion: se leia como una sola linea de texto.
    const bloques=[...porObra.entries()].map(([obraId,turnos])=>{
      const o=obras.find(x=>x.id===obraId);
      const corregida=turnos.map((h)=>String(h.direccion||"").trim()).find(Boolean);
      const lugar=corregida || [o?.direccion,o?.ciudad].filter(Boolean).join(", ");
      const lineas=turnos.map((h)=>{
        const e=empleados.find(x=>x.id===h.empleadoId);
        return `• ${e?.nombre||"—"} · ${fmtTurno12Local(h.turno)} · ${h.tarea}`;
      });
      return [
        `📍 *OBRA:* ${normalizarMayusculas(o?.proyecto||"SIN OBRA")}`,
        o?.cliente ? `*CLIENTE:* ${normalizarMayusculas(o.cliente)}` : "",
        lugar ? `*DIRECCIÓN:* ${lugar}` : "",
        "",
        ...lineas,
      ].filter((linea,i)=>linea!=="" || i>0).join("\n");
    });

    return [
      `*TURNOS · ${fmtL(fechaF)}*`,
      "",
      ...bloques.flatMap((b)=>[b,""]),
      "Por favor confirmar asistencia.",
      "*INGEANCLAJES S.A.S*",
    ].join("\n");
  };

  // Saca un archivo con los avisos del dia para el envio automatico.
  //
  // No se le dan al script las llaves de la base: la app arma aqui los mensajes
  // ya escritos y el script solo los manda. Asi se puede abrir el archivo y ver
  // exactamente que le va a llegar a cada quien antes de que salga nada.
  const exportarAvisosDelDia=()=>{
    const porEmpleado=new Map();
    dia.forEach((h)=>{
      if(!String(h.turno||"").trim()) return;
      const clave=`${h.empleadoId}|${h.obraId}`;
      if(!porEmpleado.has(clave)) porEmpleado.set(clave,[]);
      porEmpleado.get(clave).push(h);
    });

    const avisos=[...porEmpleado.entries()].map(([clave,turnos])=>{
      const [eid,oid]=clave.split("|");
      const e=empleados.find(x=>x.id===eid);
      const o=obras.find(x=>x.id===oid);
      if(!e||!o) return null;
      const tel=normalizarCelular(e.tel);
      return tel ? {nombre:e.nombre, telefono:tel, mensaje:armarMensajePersonal(e,o,fechaF,turnos)} : null;
    }).filter(Boolean);

    const sinCelular=porEmpleado.size-avisos.length;
    if(!avisos.length){
      setNotif({ok:false,texto:"No hay avisos con celular válido para ese día."});
      setTimeout(()=>setNotif(null),7000);
      return;
    }

    const archivo=new Blob(
      [JSON.stringify({fecha:fechaF, generado:new Date().toISOString(), avisos}, null, 2)],
      {type:"application/json"},
    );
    const url=URL.createObjectURL(archivo);
    const enlace=document.createElement("a");
    enlace.href=url;
    enlace.download=`avisos-${fechaF}.json`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);

    setNotif({ok:true,texto:
      `Archivo descargado con ${avisos.length} aviso(s).` +
      (sinCelular?` Se dejaron fuera ${sinCelular} sin celular válido.`:"") +
      " Ejecuta el script de envío con ese archivo."});
    setTimeout(()=>setNotif(null),10000);
  };

  const copiarAlPortapapeles=async(texto)=>{
    try{
      await navigator.clipboard.writeText(texto);
      return true;
    }catch{
      // Sin permiso de portapapeles -o en una conexion sin cifrar- se hace a
      // la vieja usanza, que funciona en cualquier navegador.
      const area=document.createElement("textarea");
      area.value=texto;
      area.style.cssText="position:fixed;left:-9999px;top:0;";
      document.body.appendChild(area);
      area.select();
      const listo=document.execCommand("copy");
      area.remove();
      return listo;
    }
  };

  // El mensaje se ENSEÑA, no solo se copia.
  //
  // Antes el boton copiaba en silencio y soltaba un aviso pequeño que se iba
  // solo a los pocos segundos: quien lo usaba no se enteraba de que habia
  // pasado algo y volvia a pulsarlo. Ahora se abre el mensaje completo en
  // pantalla, ya copiado, y ademas se puede leer antes de pegarlo en el grupo
  // y copiarlo otra vez si hizo falta.
  const abrirHorarioDelDia=async()=>{
    if(!dia.length){
      setNotif({ok:false,texto:"No hay turnos ese día para compartir."});
      setTimeout(()=>setNotif(null),6000);
      return;
    }
    const mensaje=armarMensajeDelDia();
    setMensajeGrupo(mensaje);
    setCopiado(await copiarAlPortapapeles(mensaje));
  };

  // ── Edicion directa en la planilla ──────────────────────────────────────
  //
  // La hoja «Actividades y clientes» se llena ahi mismo, como en Excel. Por
  // debajo son los turnos de siempre: una fila es el grupo de turnos de una
  // obra en el dia que se mira. No abre WhatsApp ni llena la lista de avisos:
  // lo que sale de la hoja es la imagen para el grupo. El aviso persona por
  // persona solo queda al copiar el dia anterior (ver copiarDiaAnterior).
  const firmaDeAutor=()=>{
    const autor = resolverAutorGuardado(ctx?.membresia) || "Camila Sepúlveda";
    return {por: ctx?.membresia?.userId || null, nombre: autor, en: new Date().toISOString()};
  };

  const sumarTurnosDeLaPlanilla=(obraId, empleadoIds, plantilla)=>{
    const candidatos = empleadoIds.flatMap((empleadoId)=>
      plantilla.map((pl)=>({empleadoId, obraId, fecha:fechaF, ...pl}))
    );
    const nuevos = candidatos.filter((p)=>!horarios.some((h)=>
      h.empleadoId===p.empleadoId && h.obraId===p.obraId && h.fecha===p.fecha && h.turno===p.turno
    ));
    if(!nuevos.length) return;
    const f = firmaDeAutor();
    setHorarios((p)=>[
      ...p,
      ...nuevos.map((item,idx)=>({
        id:"H" + (Date.now()) + "p" + (idx),
        ...item,
        creadoPor:f.por, creadoPorNombre:f.nombre, creadoEn:f.en,
        modificadoPor:f.por, modificadoPorNombre:f.nombre, modificadoEn:f.en,
      })),
    ]);
    // Quien entra a un turno queda en el equipo
    // de la obra y, si la obra aun no tiene fecha de inicio, toma esta fecha.
    if(setObras){
      setObras((prev)=>prev.map((o)=>{
        if(o.id!==obraId) return o;
        const actuales = Array.isArray(o.empleados) ? o.empleados : [];
        const combinados = [...new Set([...actuales, ...empleadoIds])];
        const fechaInicio = o.fechaInicio || fechaF;
        if(combinados.length===actuales.length && o.fechaInicio===fechaInicio) return o;
        return {...o, empleados:combinados, ...(fechaInicio ? {fechaInicio} : {})};
      }));
    }
  };

  // Fila nueva: ya tiene cliente y al menos una persona.
  const crearFilaPlanilla=(fila)=>{
    sumarTurnosDeLaPlanilla(fila.obraId, fila.empleadoIds, [{
      turno: armarTurno(fila.inicio || "07:00", "17:00"),
      tarea: fila.tarea || "",
      cantidad: fila.cantidad || "",
      encuentro: fila.encuentro || "",
      direccion: fila.direccion || "",
    }]);
  };

  // Otra persona en una fila que ya existe: recibe los mismos turnos que el
  // primero de la fila (hora, actividad, cantidad y punto de encuentro).
  const agregarTrabajadoresPlanilla=(obraId, empleadoIds)=>{
    const grupo = dia.filter((h)=>h.obraId===obraId);
    if(!grupo.length) return;
    const plantilla = grupo
      .filter((h)=>h.empleadoId===grupo[0].empleadoId)
      .map((h)=>({turno:h.turno, tarea:h.tarea||"", cantidad:h.cantidad||"", encuentro:h.encuentro||"", direccion:h.direccion||""}));
    sumarTurnosDeLaPlanilla(obraId, empleadoIds, plantilla);
  };

  // Un dato de la fila (actividad, cantidad, punto de encuentro u hora de
  // entrada) vale para todos sus turnos.
  const editarFilaPlanilla=(obraId, cambios)=>{
    const {inicio, ...resto} = cambios;
    const f = firmaDeAutor();
    setHorarios((p)=>p.map((h)=>{
      if(h.obraId!==obraId || h.fecha!==fechaF) return h;
      const siguiente = {...h, ...resto};
      if(inicio){
        const fin = String(h.turno||"").split("-")[1]?.trim() || "17:00";
        siguiente.turno = armarTurno(inicio, fin);
      }
      return {...siguiente, modificadoPor:f.por, modificadoPorNombre:f.nombre, modificadoEn:f.en};
    }));
  };

  // Si se quita un trabajador de un turno y ya no tiene otros turnos en esa obra,
  // tambien se limpia de obra.empleados para que un error no quede pegado en la obra.
  const limpiarPersonalSinTurnos=(obraId, empleadoIdsCandidatos, horariosRestantes)=>{
    if(!setObras || !obraId || !empleadoIdsCandidatos.length) return;
    const sinOtrosTurnos = empleadoIdsCandidatos.filter(
      (eid) => !horariosRestantes.some((h) => h.obraId === obraId && h.empleadoId === eid)
    );
    if(!sinOtrosTurnos.length) return;
    setObras((prev)=>prev.map((o)=>{
      if(o.id!==obraId) return o;
      const actuales = Array.isArray(o.empleados) ? o.empleados : [];
      const filtrados = actuales.filter((eid) => !sinOtrosTurnos.includes(eid));
      return filtrados.length===actuales.length ? o : {...o, empleados:filtrados};
    }));
  };

  const quitarTrabajadorPlanilla=(obraId, empleadoId)=>{
    const restantes = horarios.filter((h)=>!(h.obraId===obraId && h.fecha===fechaF && h.empleadoId===empleadoId));
    setHorarios(restantes);
    limpiarPersonalSinTurnos(obraId, [empleadoId], restantes);
  };

  const quitarFilaPlanilla=async(obraId)=>{
    const grupo = dia.filter((h)=>h.obraId===obraId);
    if(!grupo.length) return;
    const o = obras.find((x)=>x.id===obraId);
    const idsAfectados = [...new Set(grupo.map((h)=>h.empleadoId).filter(Boolean))];
    const personas = idsAfectados.length;
    if(!(await confirmar(
      `¿Quitar a ${normalizarMayusculas(o?.cliente || "esta obra")} de la planilla del ${fmtD(fechaF)}?\n\n` +
      `Se borran los turnos de ${personas} persona${personas!==1?"s":""} en esa obra ese día.`
    ))) return;
    const restantes = horarios.filter((h)=>!(h.obraId===obraId && h.fecha===fechaF));
    setHorarios(restantes);
    limpiarPersonalSinTurnos(obraId, idsAfectados, restantes);
  };

  // Pasar una fila a otro dia: se armo en la hoja de hoy y era para mañana.
  // Los turnos cambian de fecha y la hoja salta a ese dia para verla alla. Si
  // en el destino alguien ya tenia ese mismo turno en esa obra, no se duplica.
  const moverFilaPlanilla=(obraId, nuevaFecha)=>{
    if(!nuevaFecha || nuevaFecha===fechaF) return;
    const grupo = dia.filter((h)=>h.obraId===obraId);
    if(!grupo.length) return;
    const origen = fechaF;
    const f = firmaDeAutor();
    setHorarios((p)=>{
      const yaAlla = p.filter((h)=>h.obraId===obraId && h.fecha===nuevaFecha);
      return p.flatMap((h)=>{
        if(h.obraId!==obraId || h.fecha!==origen) return [h];
        if(yaAlla.some((x)=>x.empleadoId===h.empleadoId && x.turno===h.turno)) return [];
        return [{...h, fecha:nuevaFecha, modificadoPor:f.por, modificadoPorNombre:f.nombre, modificadoEn:f.en}];
      });
    });
    setFechaF(nuevaFecha);
    const o = obras.find((x)=>x.id===obraId);
    setNotif({ok:true, texto:`${normalizarMayusculas(o?.cliente || "La fila")} pasó del ${fmtD(origen)} al ${fmtL(nuevaFecha)}.`});
    setTimeout(()=>setNotif(null),8000);
  };

  // Actividades usadas hace poco, para que salgan al escribir en la hoja.
  const tareasRecientes = useMemo(()=>[...new Set(
    [...horarios]
      .filter((h)=>String(h.tarea||"").trim())
      .sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)))
      .map((h)=>String(h.tarea).trim())
  )].slice(0,20), [horarios]);

  return(
    <div
      style={{
        maxWidth: 1360,
        margin: "0 auto",
        padding: isMobile ? "10px 8px 24px" : "18px 16px 28px",
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      {empleados.length===0 && (
        <Callout tono="aviso" titulo="Todavía no hay empleados para asignar" style={SEPARA}>
          Regístralo aquí mismo con lo básico —nombre, cargo, cédula y celular— y podrás asignarle
          turnos de inmediato. El salario y el contrato se completan después en Personal.
          <div style={{marginTop:ESPACIO.sm}}>
            {puedeCrearPersonal(membresia) && !nuevoEmp ? (
              <Button variante="secondary" tam="sm" icono="mas" onClick={()=>setNuevoEmp(true)}>
                Registrar trabajador
              </Button>
            ) : (
              <Button variante="secondary" tam="sm" iconoDerecha="flechaDer" onClick={()=>irAPantalla("nomina")}>
                Ir a Personal
              </Button>
            )}
          </div>
        </Callout>
      )}

      {nuevoEmp && (
        <NuevoEmpleadoRapido
          ctx={ctx}
          onCerrar={()=>setNuevoEmp(false)}
          onCreado={(_id,info)=>{
            setNuevoEmp(false);
            setNotif({ok:true, texto:
              (info?.reactivado ? `${info.nombre} se reactivó.` : `${info?.nombre} quedó registrado.`) +
              " Ya aparece en «Agregar trabajador» de la planilla. En Personal se le completan salario y contrato."});
            setTimeout(()=>setNotif(null),10000);
          }}
        />
      )}

      {obras.length===0 && (
        <Callout tono="aviso" titulo="Todavía no hay obras a las cuales asignar turnos" style={SEPARA}>
          Crea primero la obra en <strong>Ejecución de obra</strong>. El WhatsApp que le llega al
          trabajador usa el nombre del proyecto y la dirección de la obra.
          <div style={{marginTop:ESPACIO.sm}}>
            <Button variante="secondary" tam="sm" iconoDerecha="flechaDer" onClick={()=>irAPantalla("obras")}>
              Ir a Obras
            </Button>
          </div>
        </Callout>
      )}

      {notif&&(
        <Callout tono={notif.ok ? "exito" : "peligro"} style={SEPARA}>{notif.texto}</Callout>
      )}
      {/* La hoja «Actividades y clientes» es lo primero que se ve al entrar,
          con la navegacion de fecha unificada y envio listo para WhatsApp. */}
      <div style={SEPARA}>
        <PlanillaDia
          fecha={fechaF}
          onCambiarFecha={setFechaF}
          onMoverFila={moverFilaPlanilla}
          direccionSugerida={(obraId)=>direccionVigente(obraId, fechaF)}
          onAbrirTextoGrupo={abrirHorarioDelDia}
          accionesCabecera={
            <>
              {empleados.length > 0 && puedeCrearPersonal(membresia) && !nuevoEmp && (
                <button
                  type="button"
                  className="ui-hor-btn ui-hor-btn--ghost"
                  onClick={() => setNuevoEmp(true)}
                >
                  <Icono nombre="mas" size={14} />
                  <span>Registrar trabajador</span>
                </button>
              )}
              {diaAnteriorConTurnos && (
                <button
                  type="button"
                  className="ui-hor-btn ui-hor-btn--ghost"
                  onClick={copiarDiaAnterior}
                  title={`Copia a este día los turnos del ${fmtD(diaAnteriorConTurnos)}`}
                >
                  <Icono nombre="mas" size={14} />
                  {/* Sin el año: la cabecera va en una sola fila y cada
                      palabra cuenta. El dia completo sigue en el titulo. */}
                  <span>Copiar del {fmtD(diaAnteriorConTurnos).replace(/ de \d{4}$/, "")}</span>
                </button>
              )}
              {/* Donde estuvo cada persona y que obras hubo cada dia, con
                  descarga en Excel y PDF. */}
              <button
                type="button"
                className="ui-hor-btn ui-hor-btn--ghost"
                onClick={() => setVerHistorial(true)}
                title="Consulta dónde estuvo cada persona (por ejemplo el mes pasado) y descárgalo en Excel o PDF"
              >
                <Icono nombre="documento" size={14} />
                <span>Informes</span>
              </button>
            </>
          }
          dia={dia}
          obras={obras}
          empleados={empleados}
          tareasSugeridas={tareasRecientes}
          onCrearFila={crearFilaPlanilla}
          onEditarFila={editarFilaPlanilla}
          onAgregarTrabajadores={agregarTrabajadoresPlanilla}
          onQuitarTrabajador={quitarTrabajadorPlanilla}
          onQuitarFila={quitarFilaPlanilla}
        />
      </div>
      {verHistorial && (
        <HistorialPersonal
          horarios={horarios}
          obras={obras}
          empleados={empleados}
          onCerrar={() => setVerHistorial(false)}
        />
      )}
      {mensajeGrupo!==null&&(
        <Sheet
          onCerrar={()=>setMensajeGrupo(null)}
          titulo="Horario del día · para el grupo"
          subtitulo={`${dia.length} turno${dia.length!==1?"s":""} · ${fmtD(fechaF)}`}
          pie={
            <>
              <Button variante="secondary" onClick={()=>setMensajeGrupo(null)}>Cerrar</Button>
              <Button
                variante="primary"
                onClick={async()=>{
                  const listo=await copiarAlPortapapeles(mensajeGrupo);
                  setCopiado(listo);
                }}
              >
                {copiado?"Copiar otra vez":"Copiar mensaje"}
              </Button>
            </>
          }
        >
          <Callout tono={copiado?"exito":"aviso"} style={{marginBottom:ESPACIO.md}}>
            {copiado
              ? <><strong>Ya está copiado.</strong> Abre el grupo de WhatsApp y pega el mensaje (Ctrl+V, o mantén pulsado y «Pegar» en el celular).</>
              : <><strong>El navegador no dejó copiarlo solo.</strong> Selecciona el texto de abajo, cópialo con Ctrl+C y pégalo en el grupo.</>}
          </Callout>

          {/* Un textarea y no un div: se puede seleccionar y copiar a mano si
              el portapapeles falla, que es justo el caso de arriba. */}
          <textarea
            readOnly
            value={mensajeGrupo}
            onFocus={(e)=>e.target.select()}
            className="ui-input"
            style={{height:"auto",minHeight:210,padding:"10px 12px",resize:"vertical",
              lineHeight:1.6,whiteSpace:"pre-wrap",background:"var(--surface-subtle)"}}
          />
        </Sheet>
      )}

      {porAvisar.length>0&&(
        <Card ajustado style={SEPARA}>
          <CabeceraCard
            titulo={`Turnos guardados · ${porAvisar.length} ${porAvisar.length===1?"persona":"personas"}`}
            descripcion="Ya quedaron guardados. Falta avisarle a la gente."
            accion={<Button variante="tertiary" tam="sm" onClick={()=>setPorAvisar([])}>Listo, cerrar</Button>}
          />

          {/* El mensaje al grupo va PRIMERO y en grande. Es un solo envio y
              resuelve el dia entero; la lista de abajo es para el caso suelto.
              Antes estaba al reves y parecia que tocaba ir uno por uno. */}
          <div style={{display:"grid",gap:ESPACIO.sm,marginBottom:ESPACIO.lg}}>
            <Button variante="primary" bloque icono="documento" onClick={abrirHorarioDelDia}>
              Enviar horario al grupo · un solo mensaje
            </Button>
            {/* Envio automatico: la app saca el archivo, el script lo manda. */}
            <Button
              variante="secondary"
              bloque
              icono="descargar"
              onClick={exportarAvisosDelDia}
              title="Descarga los avisos del día para enviarlos con el script automático"
            >
              Descargar avisos para el envío automático
            </Button>
          </div>

          <div style={{display:"flex",alignItems:"center",gap:ESPACIO.sm,marginBottom:ESPACIO.xs}}>
            <div style={{flex:1,height:1,background:"var(--separator)"}}/>
            <span style={{...TIPO.caption,fontWeight:400,color:"var(--text-tertiary)"}}>o avisa a alguien en particular</span>
            <div style={{flex:1,height:1,background:"var(--separator)"}}/>
          </div>
          <div style={{...TIPO.caption,fontWeight:400,color:"var(--text-tertiary)",textAlign:"center"}}>
            WhatsApp solo deja abrir un chat a la vez, así que por aquí se manda de a uno.
          </div>

          <Lista>
            {porAvisar.map((p)=>{
              const e=empleados.find(x=>x.id===p.empleadoId);
              const idx=empleados.findIndex(x=>x.id===p.empleadoId);
              const diasP=[...new Set(p.turnos.map((t)=>t.fecha))];
              const obraP=obras.find((o)=>o.id===p.obraId);
              return(
                <ListRow
                  key={`${p.empleadoId}|${p.obraId}`}
                  izquierda={<Av init={e?.avatar||"?"} color={PAL[idx%PAL.length]} size={30}/>}
                  titulo={e?.nombre || "—"}
                  meta={
                    (diasP.length>1 ? `${diasP.length} días · ` : "") +
                    [...new Set(p.turnos.map((t)=>fmtTurno12Local(t.turno)))].join(" · ") +
                    (obraP ? ` · ${obraP.proyecto || obraP.cliente}` : "")
                  }
                  derecha={
                    <Button
                      variante={p.enviado?"tertiary":"secondary"}
                      tam="sm"
                      icono={p.enviado?"check":undefined}
                      onClick={()=>{
                        enviarWA(p.empleadoId,p.obraId,p.fecha,p.turnos);
                        setPorAvisar(prev=>prev.map(x=>x.empleadoId===p.empleadoId && x.obraId===p.obraId?{...x,enviado:true}:x));
                      }}
                    >
                      {p.enviado?"Enviado · reenviar":"Avisar"}
                    </Button>
                  }
                />
              );
            })}
          </Lista>
        </Card>
      )}

      <Card ajustado style={{ minWidth: 0, overflow: "hidden" }}>
        <CabeceraCard
          titulo="Imagen del horario del día"
          descripcion={dia.length ? `Vista previa lista para WhatsApp · ${fmtD(fechaF)}` : fmtD(fechaF)}
        />
        <VistaPreviaImagenDia
          fecha={fechaF}
          dia={dia}
          obras={obras}
          empleados={empleados}
        />
      </Card>
    </div>
  );
}

// ======================================================
// VENCIMIENTOS DE CERTIFICACIONES
// ======================================================

