// Informe de actividades en Word (.docx) editable: el mismo contenido del
// PDF (informePrint.js) con un formato sencillo.
import { fmtL } from "../format";
import { imagenDeFirmaSegura } from "../html";
import { normalizarMayusculas } from "../normalizarEntrada";
import { selloDe } from "../controlDocumental";
import { conActividadSeparada } from "../informeTextos";
import { fmtPeriodo } from "../informePrint";
import { extraerCoordinadorDeInforme, personalVisibleEnInforme } from "../firmasCoordinadores";
import { nombreDocumento } from "../nombreArchivo";
import { LOGO_INGEANCLAJES } from "../../assets/embeddedImages";
import {
  EMPRESA, COLOR_SUAVE, armarDocx, cargarDocx, cargarImagen, nombreDocx, piezas,
} from "./documentoWord";

// Observaciones que equivalen a «sin novedad»: salen como «Conforme».
const SIN_NOVEDAD = /^(sin novedad(es)?( reportadas?)?|ninguna|ninguno|conforme|ok|n\/a)\.?$/i;

/** Arma el informe en Word. Devuelve { blob, nombre }. */
export async function generarInformeWord(informe, { empresaConfig, firmaImg = "", firmaCliente = null } = {}) {
  const d = await cargarDocx();
  const w = piezas(d);

  const proyecto = normalizarMayusculas(informe?.proyecto || "");
  const localizacion = normalizarMayusculas(informe?.localizacion || "");
  const cliente = normalizarMayusculas(informe?.cliente || informe?.contratante || informe?.empresa || "");
  const periodo = fmtPeriodo(informe?.periodoInicio, informe?.periodoFin);
  const personal = personalVisibleEnInforme(informe?.personal);
  const cotizacionRef = informe?.cotizacionNumero || informe?.cotizacionRef || informe?.cotizacionId || "";
  const coordinador = extraerCoordinadorDeInforme(informe, { empresaConfig });
  const numDoc = String(informe?.id || informe?.numero || "").trim();
  const crudas = Array.isArray(informe?.actividades) && informe.actividades.length
    ? informe.actividades
    : [{ titulo: informe?.actividad, descripcion: informe?.descripcion, observaciones: informe?.observaciones, fotos: informe?.fotos || [] }];
  const actividades = crudas.map(conActividadSeparada);
  const recomendaciones = String(informe?.recomendaciones || "").trim();

  // Firma del cliente (si firmo el recibido).
  const firmaClienteImg = imagenDeFirmaSegura(firmaCliente?.firmaImagen || firmaCliente?.firma_imagen || "");
  const firmanteNombre = firmaCliente?.firmanteNombre || firmaCliente?.firmante_nombre || "";
  const firmanteDocumento = firmaCliente?.firmanteDocumento || firmaCliente?.firmante_documento || "";
  const firmanteCargo = firmaCliente?.firmanteCargo || firmaCliente?.firmante_cargo || "";
  const firmadoEn = firmaCliente?.firmadoEn || firmaCliente?.firmado_en || "";

  const [logo, firmaEmpresa, firmaCoord, firmaCli, fotosPorActividad] = await Promise.all([
    cargarImagen(LOGO_INGEANCLAJES, { maxLado: 600 }),
    cargarImagen(firmaImg, { maxLado: 600, transparente: true }),
    cargarImagen(imagenDeFirmaSegura(coordinador?.firmaImg || ""), { maxLado: 600, transparente: true }),
    cargarImagen(firmaClienteImg, { maxLado: 600, transparente: true }),
    Promise.all(actividades.map((act, ai) => Promise.all(
      (act.fotos || []).filter((f) => f?.img || f?.url).map(async (f, fi) => ({
        img: await cargarImagen(f.img || f.url),
        pie: [`EVIDENCIA ${ai + 1}.${fi + 1}`, String(f.comentario || "").trim()].filter(Boolean).join(" · "),
      })),
    ))),
  ]);

  const hijos = [];
  hijos.push(...w.encabezado({
    logo,
    empresa: EMPRESA,
    tituloDoc: "Informe técnico de actividades en obra",
    numero: numDoc || "",
    fecha: informe?.fechaInforme ? fmtL(informe.fechaInforme) : "",
    control: selloDe(empresaConfig, "informe"),
  }));

  hijos.push(w.tablaDatos([
    ["Proyecto", proyecto || "OBRA GENERAL"],
    ["Período", periodo],
    ["Contratante", cliente || "A QUIEN INTERESE"],
    ["Fecha de emisión", informe?.fechaInforme ? fmtL(informe.fechaInforme) : ""],
    ["Localización", localizacion || "MEDELLÍN"],
    ["Normativa", "Res. 4272/2021 · OSHA 1926"],
    ["Ref. cotización", cotizacionRef],
    ["Coord. obra / SST", coordinador?.nombre || ""],
  ]));

  // 1. Personal.
  hijos.push(w.seccion("1. Personal técnico asignado en sitio"));
  if (personal.length) {
    hijos.push(w.tabla(
      [{ titulo: "#", ancho: 0.08, alinear: "centro" }, { titulo: "Nombre", ancho: 0.52 }, { titulo: "Cargo", ancho: 0.4 }],
      personal.map((p, i) => [String(i + 1).padStart(2, "0"), p?.nombre || "Sin nombre", String(p?.cargo || "TÉCNICO ESPECIALISTA").toUpperCase()]),
    ));
  } else {
    hijos.push(w.parrafo("Personal asignado conforme a programación de cuadrilla en obra."));
  }

  // 2. Actividades, cada una con sus fotos.
  hijos.push(w.seccion("2. Metodología y registro de actividades ejecutadas"));
  actividades.forEach((act, i) => {
    const codigo = `ACT-${String(i + 1).padStart(2, "0")}`;
    hijos.push(w.parrafoMixto([[`${codigo}  `, { negrita: true, color: "C8102E" }], [act.titulo || "Actividad ejecutada", { negrita: true }]], { tam: 11, despues: 40 }));
    if (act.fecha) hijos.push(w.parrafo(fmtL(act.fecha), { tam: 9, color: COLOR_SUAVE, despues: 60 }));
    if (String(act.actividadesRealizadas || "").trim()) {
      hijos.push(w.parrafo("Actividades realizadas:", { negrita: true, despues: 20 }));
      hijos.push(w.parrafo(String(act.actividadesRealizadas).trim(), { alinear: "justificado" }));
    }
    if (String(act.descripcion || "").trim()) {
      hijos.push(w.parrafo("Descripción técnica:", { negrita: true, despues: 20 }));
      hijos.push(w.parrafo(String(act.descripcion).trim(), { alinear: "justificado" }));
    }
    const obs = String(act.observaciones || "").trim();
    hijos.push(!obs
      ? w.parrafoMixto([["✓ Conforme: ", { negrita: true }], ["Ejecutado a conformidad sin novedades reportadas."]])
      : SIN_NOVEDAD.test(obs)
        ? w.parrafoMixto([["✓ Conforme: ", { negrita: true }], [obs]])
        : w.parrafoMixto([["Observaciones: ", { negrita: true }], [obs]]));
    hijos.push(w.parrafo("Estado: concluido · 100%", { tam: 8.5, color: COLOR_SUAVE }));
    const fotos = fotosPorActividad[i] || [];
    if (fotos.some((f) => f.img)) {
      hijos.push(w.parrafo(`Evidencias fotográficas · ${codigo}`, { negrita: true, antes: 80, despues: 60 }));
      hijos.push(w.rejillaFotos(fotos));
    }
  });

  if (recomendaciones) {
    hijos.push(w.seccion("Dictamen técnico y recomendaciones"));
    hijos.push(w.parrafo(recomendaciones, { alinear: "justificado" }));
  }

  // Firmas: contratista, coordinador (si hay) y quien recibe.
  hijos.push(w.parrafo("", { antes: 240 }));
  hijos.push(w.firmas([
    {
      img: firmaEmpresa,
      nombre: "ING. JHON JAIME SEPÚLVEDA LONDOÑO",
      cargo: "Gerente General · MP. 05256-409949",
      etiqueta: "Por el contratista especialista · Ingeanclajes S.A.S.",
    },
    coordinador?.nombre ? {
      img: firmaCoord,
      nombre: coordinador.nombre,
      cargo: [coordinador.cedula ? `C.C. ${coordinador.cedula}` : "", coordinador.cargo || "COORDINADOR SST"].filter(Boolean).join(" · "),
      etiqueta: "Encargado del personal · Ingeanclajes S.A.S.",
    } : null,
    {
      img: firmaCli,
      nombre: firmanteNombre || "Nombre:",
      cargo: [firmanteDocumento ? `C.C. ${firmanteDocumento}` : "C.C.:", firmanteCargo || "Cargo:"].join(" · "),
      etiqueta: [`Recibido interventoría / constructora · ${cliente || "Constructora / Contratante"}`,
        firmadoEn ? `Firmado electrónicamente · ${fmtL(firmadoEn)}` : ""].filter(Boolean).join("\n"),
    },
  ]));

  const base = nombreDocumento("Informe de actividades", [informe?.id || informe?.numero, informe?.proyecto, informe?.cliente]);
  const nombre = nombreDocx(base);
  const blob = await armarDocx(d, hijos, {
    titulo: base,
    piePagina: `Ingeanclajes S.A.S. · Informe ${numDoc}`.trim(),
  });
  return { blob, nombre };
}
