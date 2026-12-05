// Generacion del HTML imprimible de cotizaciones. Los estilos estan en
// cotizacion/estilos.js y las fichas tecnicas en cotizacion/fichasTecnicas.js.
import { fmt } from "./format";
import { escapeHtml } from "./html";
import { normalizarMayusculas, normalizarTituloFormal } from "./normalizarEntrada";
import { LOGO_INGEANCLAJES } from "../assets/embeddedImages";
import { getQuotePrintableProposals, materialesPuntoAnclaje, porcentajeUtilidad } from "./cotizaciones";
import { getStaticMapDimensions, buildStaticMapLabelData } from "./maps";
import { TIPO_CAMIONERA, TIPO_MANUAL, TIPO_VERTICAL, hasVerticalLifeLineService, hasCatLadderService, tipoCotizacionCanonico, tipoDocumentoDePropuesta } from "./cotizaciones";
import { getTextosDocumento, lineasDeTexto } from "./cotizacionTextos";
import { corregirOrtografiaLocal } from "./correctorTexto";
import { cssHojaImpresion } from "./hojaImpresion";
import { nombreCotizacion } from "./nombreArchivo";
import { CSS_COTIZACION } from "./cotizacion/estilos";
import { FICHA_ESCALERA_GATO, FICHA_LINEA_CAMIONERA, FICHA_LINEA_VIDA_VERTICAL, FICHA_LINEA_VIDA_VERTICAL_SOLA, FICHA_PLACA_IDENTIFICACION, crearFichaSistema, fichaPuntoAnclaje, paginasComponentes } from "./cotizacion/fichasTecnicas";

// Renglones de «Esta cotización incluye» tal como salen en el documento.
export function lineasDeIncluye(texto) {
  const crudas = String(texto || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  // Una linea NO siempre es una vinieta: hay textos escritos cortando los
  // renglones donde cabian en la pantalla, y ahi cada trozo salia como punto
  // aparte -"Los" en una vinieta y "elementos utilizados..." en la siguiente-.
  //
  // Lo que delata una continuacion es que la linea EMPIECE EN MINUSCULA: un
  // punto nuevo de la lista se escribe con mayuscula. Con eso solo se pegan
  // los pedazos de una misma frase -"Los" + "elementos utilizados..."- y
  // siguen separados dos puntos distintos aunque el primero no lleve punto
  // final, como "Obras estructurales de ser necesario".
  const lines = [];
  for (const cruda of crudas) {
    const marcada = /^[-–—•*·]\s*/.test(cruda);
    const limpia = cruda.replace(/^[-–—•*·]\s*/, "").trim();
    if (!limpia) continue;

    const anterior = lines[lines.length - 1];
    const continua =
      anterior &&
      !marcada &&
      /^[a-záéíóúüñ]/.test(limpia) &&
      !/[.;:!?]$/.test(anterior);

    if (continua) lines[lines.length - 1] = `${anterior} ${limpia}`;
    else lines.push(limpia);
  }
  return lines;
}

// Definiciones que estructuran el alcance, en HTML. Van aparte para que el
// Word (cotizacionWord.js) lleve el mismo texto que el PDF.
export function htmlDefinicionesCotizacion(c, { textos = getTextosDocumento(c), propuestas = getQuotePrintableProposals(c) } = {}) {
  const tipoDe = tipoDocumentoDePropuesta;
      // Si la cotizacion trae un marco tecnico propio, reemplaza a las
      // definiciones automaticas por tipo.
      const propio = String(textos.marcoTecnico || "").trim();
      if (propio) {
        return `<div class="def-list-libre">${
          propio.split(/\n{2,}/).map((parrafo)=>
            `<p class="doc-copy">${lineasDeTexto(parrafo).map((l)=>escapeHtml(l)).join(" ")}</p>`
          ).join("")
        }</div>`;
      }
      const tipo = (propuestas[0] && tipoDe(propuestas[0])) || tipoCotizacionCanonico(c?.tipoCotizacion || "linea_vida");
      const TIPOS_CON_DEFINICIONES = ["linea_vida", "linea_vida_camionera", TIPO_VERTICAL, "puntos_anclaje", "obra_blanca", "estructuras_metalicas", "escaleras", "caminaderos", "sistemas_completos", "servicios"];
      if (!TIPOS_CON_DEFINICIONES.includes(tipo)) return "";
      if(tipo === "linea_vida_camionera") return `
        <div class="def-list">
          <div class="def-row">
            <div class="def-term">Trabajo en altura</div>
            <div class="def-body">Se considera toda actividad, labor o trabajo que se deba realizar a una altura física igual o superior a <strong>2 metros desde el piso</strong>, como la que se hace sobre el techo o la carga de un vehículo.</div>
          </div>
          <div class="def-row">
            <div class="def-term">Línea de vida camionera</div>
            <div class="def-body">
              <p>Sistema aéreo de protección contra caídas para el personal que trabaja sobre carrotanques, volquetas y vehículos de carga. Un cable de acero tensionado entre postes tipo cuello de cisne, por encima del vehículo, permite que el trabajador se desplace a lo largo de él conectado en todo momento.</p>
              <ul class="def-bullets">
                <li>El trabajador se conecta con arnés de cuerpo completo y una línea autorretráctil a un carro que se desliza por el cable.</li>
                <li>La altura del cable y la luz entre postes se definen en la memoria de cálculo, según el vehículo y la distancia de detención de la caída.</li>
                <li>Los postes y sus dados de cimentación se diseñan para la carga de detención de la caída; el sistema lo diseña y certifica una persona calificada, conforme a la Resolución 4272 de 2021.</li>
                <li>Se respetan las distancias de seguridad a redes eléctricas (RETIE) en el diseño y el montaje.</li>
              </ul>
            </div>
          </div>
        </div>
      `;
      if(tipo === TIPO_VERTICAL) return `
        <div class="def-list">
          <div class="def-row">
            <div class="def-term">Trabajo en altura</div>
            <div class="def-body">Se considera toda actividad, labor o trabajo que se deba realizar a una altura física igual o superior a <strong>2 metros desde el piso</strong>.</div>
          </div>
          <div class="def-row">
            <div class="def-term">Línea de vida vertical</div>
            <div class="def-body">
              <p>Sistema de protección contra caídas para el ascenso y descenso en alturas. Un cable de acero tensionado entre un soporte superior y uno inferior, fijados a la estructura, guía el arrestador de caídas al que va conectado el trabajador.</p>
              <ul class="def-bullets">
                <li>El trabajador se conecta con arnés de cuerpo completo a un arrestador de caídas que se desliza por el cable y se bloquea ante una caída.</li>
                <li>El soporte superior lleva un absorbedor de energía que limita la fuerza que llega al trabajador y a la estructura.</li>
                <li>La línea de vida está constituida por un solo cable continuo, con su tensor en el extremo inferior.</li>
                <li>Los anclajes a los cuales se fija la línea de vida deben resistir al menos 5.000 libras por cada persona asegurada.</li>
              </ul>
            </div>
          </div>
        </div>
      `;
      // Caminaderos: caian en las definiciones genericas, que hablan de
      // puntos de anclaje y de la linea de vida y nada del caminadero que se
      // estaba cotizando.
      if(tipo === "caminaderos") return `
        <div class="def-list">
          <div class="def-row">
            <div class="def-term">Trabajo en altura</div>
            <div class="def-body">Se considera toda actividad, labor o trabajo que se deba realizar a una altura física igual o superior a <strong>2 metros desde el piso</strong>.</div>
          </div>
          <div class="def-row">
            <div class="def-term">Caminadero</div>
            <div class="def-body">
              <p>Superficie de tránsito fija, instalada sobre la cubierta o la estructura, que permite llegar de forma segura a equipos, canales y zonas de mantenimiento sin pisar directamente la cubierta, que puede no soportar el peso de una persona.</p>
              <ul class="def-bullets">
                <li>Se fabrica en rejilla o lámina antideslizante y se fija a la estructura mediante soportes que reparten la carga sobre la cubierta.</li>
                <li>Cuando el recorrido pasa cerca de un borde o de una zona sin protección, se complementa con baranda o pasamanos, o con una línea de vida a la que el trabajador se conecta mientras transita.</li>
                <li>El diseño, la instalación y la certificación del sistema se hacen conforme a la Resolución 4272 de 2021.</li>
              </ul>
            </div>
          </div>
        </div>
      `;
      if(tipo === "obra_blanca") return `
        <div class="def-list">
          <div class="def-row">
            <div class="def-term">Obra blanca</div>
            <div class="def-body">
              <p>Comprende todas las actividades de acabado y revestimiento en edificaciones, incluyendo instalación de sistemas de protección integrados a la estructura arquitectónica del proyecto.</p>
              <ul class="def-bullets">
                <li>Instalación de elementos empotrados en la fase de obra para garantizar la mejor estética y durabilidad.</li>
                <li>Cumplimiento estricto de los estándares constructivos y de seguridad vigentes.</li>
                <li>Coordinación con el equipo de obra para minimizar el impacto en los cronogramas de construcción.</li>
              </ul>
            </div>
          </div>
        </div>
      `;
      if(tipo === "estructuras_metalicas") return `
        <div class="def-list">
          <div class="def-row">
            <div class="def-term">Estructuras metálicas</div>
            <div class="def-body">
              <p>Comprende el diseño, suministro, fabricación, montaje y adecuación de elementos estructurales, plataformas y perfilería metálica en acero de alta resistencia para soporte de equipos, cubiertas y obras civiles o industriales.</p>
              <ul class="def-bullets">
                <li>Fabricación bajo especificaciones y normas técnicas estructurales vigentes (NSR-10 / AISC), garantizando capacidades portantes seguras.</li>
                <li>Procesos de soldadura y anclajes certificados de alta resistencia química y mecánica.</li>
                <li>Tratamiento de superficies con aplicación de pintura anticorrosiva y acabados de alta durabilidad para intemperie.</li>
              </ul>
            </div>
          </div>
        </div>
      `;
      if(tipo === "puntos_anclaje") return `
        <div class="def-list">
          <div class="def-row">
            <div class="def-term">Trabajo en altura</div>
            <div class="def-body">Se considera toda actividad, labor o trabajo que se deba realizar a una altura física igual o superior a <strong>2 metros desde el piso</strong>.</div>
          </div>
          <div class="def-row">
            <div class="def-term">Puntos de anclaje</div>
            <div class="def-body">Son componentes en acero, anclados con un epóxico químico, con perno de <span class="tnum">5/8"</span> a una profundidad de <span class="tnum">12 cm</span> o más según el caso, instalados en estructuras de concreto, con capacidad de resistir una fuerza de caída de más de <strong>5.000 Lbs (2.268 kg)</strong>.</div>
          </div>
          <div class="def-row">
            <div class="def-term">Línea de vida</div>
            <div class="def-body">
              <p>Son componentes de un sistema/equipo de protección de caídas, consistentes en una cuerda de nylon o cable de acero instalada en forma horizontal o vertical, tensionada y sujeta en dos o más puntos de anclaje para otorgar movilidad al personal que trabaja en áreas elevadas.</p>
              <ul class="def-bullets">
                <li>La línea de vida permite la fijación o enganche en forma directa o indirecta al arnés completo para el cuerpo, o a un dispositivo de impacto o amortiguador.</li>
                <li>Los pernos son grado 8 &mdash; B7, resistentes a corrosión y condiciones ambientales extremas.</li>
                <li>Las líneas de vida estarán constituidas por un solo cable continuo.</li>
                <li>Los anclajes a los cuales se fijarán las líneas de vida deben resistir al menos 5.000 libras por cada persona asegurada.</li>
              </ul>
            </div>
          </div>
        </div>
      `;
      return `
        <div class="def-list">
          <div class="def-row">
            <div class="def-term">Trabajo en altura</div>
            <div class="def-body">Se considera toda actividad, labor o trabajo que se deba realizar a una altura física igual o superior a <strong>2 metros desde el piso</strong>.</div>
          </div>
          <div class="def-row">
            <div class="def-term">Puntos de anclaje</div>
            <div class="def-body">Son componentes en acero, anclados con un epóxico químico, con perno de <span class="tnum">5/8"</span> a una profundidad de <span class="tnum">12 cm</span> o más según el caso, instalados en estructuras de concreto, con capacidad de resistir una fuerza de caída de más de <strong>5.000 Lbs (2.268 kg)</strong>.</div>
          </div>
          <div class="def-row">
            <div class="def-term">Línea de vida</div>
            <div class="def-body">
              <p>Son componentes de un sistema/equipo de protección de caídas, consistentes en una cuerda de nylon o cable de acero instalada en forma horizontal o vertical, tensionada y sujeta en dos o más puntos de anclaje para otorgar movilidad al personal que trabaja en áreas elevadas.</p>
              <ul class="def-bullets">
                <li>La línea de vida permite la fijación o enganche en forma directa o indirecta al arnés completo para el cuerpo, o a un dispositivo de impacto o amortiguador.</li>
                <li>Las líneas de vida estarán constituidas por un solo cable continuo.</li>
                <li>Los anclajes a los cuales se fijarán las líneas de vida deben resistir al menos 5.000 libras por cada persona asegurada.</li>
              </ul>
            </div>
          </div>
        </div>
      `;
}

export function buildCotizacionPrintHtml(c, { firmaImg = "" } = {}){
  const propuestas = getQuotePrintableProposals(c);
  const textoInicial = String(c?.textoInicial || "").trim();
  const textos = getTextosDocumento(c);
  // El tipo de cada propuesta decide que fichas y definiciones lleva. Una en
  // «Ninguno» (manual) no lleva ninguna: antes bastaba con que un item dijera
  // «línea de vida» -«LÍNEA DE VIDA CAMIONERA»- para que el documento saliera
  // con las fichas y definiciones de la linea de vida normal.
  const tipoDe = tipoDocumentoDePropuesta;
  const propuestasConSistema = propuestas.filter((propuesta) => tipoDe(propuesta) !== TIPO_MANUAL);
  const todasManuales = propuestas.length > 0 && propuestasConSistema.length === 0;
  // Las fichas de la linea de vida horizontal, solo de propuestas que lo son.

  const propuestasLineaVida = propuestasConSistema.filter((propuesta) => tipoDe(propuesta) !== TIPO_CAMIONERA);
  const primeraEsLineaVida = propuestas.length > 0 && ![TIPO_MANUAL, TIPO_CAMIONERA].includes(tipoDe(propuestas[0]));
  // Detección de láminas para escalera:
  // 1) Escalera fija con línea de vida vertical (cable, absorbedor, tensor)
  // 2) Escalera tipo gato sola (sin línea de vida, sin canastilla)
  // Una propuesta de «Línea de vida vertical» lleva la ficha sin escalera, y
  // no cuenta para las de escalera aunque sus items digan «vertical». El
  // alcance de la cotizacion tampoco: describe la misma vertical.
  const showVerticalSolaAppendix = propuestasConSistema.some((propuesta) => tipoDe(propuesta) === TIPO_VERTICAL);
  const propuestasEscalera = propuestasConSistema.filter((propuesta) => tipoDe(propuesta) !== TIPO_VERTICAL);
  const showVerticalLifelineAppendix = propuestasEscalera.some((propuesta)=>hasVerticalLifeLineService(propuesta?.quote || propuesta))
    || (!todasManuales && !showVerticalSolaAppendix && hasVerticalLifeLineService({ alcance: c?.alcance, requerimientoCliente: textoInicial, items: c?.items, titulo: c?.titulo }));

  // Ficha de la linea de vida camionera y fichas tecnicas: antes del precio,
  // para justificar las especificaciones tecnicas antes de los valores economicos.
  const showCamioneraAppendix = propuestas.some((propuesta) => tipoDe(propuesta) === TIPO_CAMIONERA);

  // Fichas del punto de anclaje: una por material cotizado -galvanizado,
  // inoxidable o las dos-, como la hoja de componentes de la horizontal. Una
  // propuesta en «Ninguno» no lleva ficha de ningun sistema.
  const materialesAnclaje = [];
  const agregarMaterialAnclaje = (material) => {
    if (!materialesAnclaje.includes(material)) materialesAnclaje.push(material);
  };
  propuestasConSistema.forEach((propuesta) => {
    materialesPuntoAnclaje(propuesta).forEach(agregarMaterialAnclaje);
  });
  if (!todasManuales) {
    materialesPuntoAnclaje({
      titulo: c?.titulo,
      alcance: c?.alcance,
      requerimientoCliente: textoInicial,
      items: c?.items,
      tipoCotizacion: c?.tipoCotizacion,
    }).forEach(agregarMaterialAnclaje);
  }

  const showCatLadderAppendix = propuestasEscalera.some((propuesta)=>hasCatLadderService(propuesta?.quote || propuesta))
    || (!todasManuales && !showVerticalSolaAppendix && hasCatLadderService({ alcance: c?.alcance, requerimientoCliente: textoInicial, items: c?.items, titulo: c?.titulo }));
  // Placa de identificacion y certificacion: obligatoria para sistemas certificados de alturas
  // (linea horizontal, vertical, camionera o puntos de anclaje), salvo propuestas manuales.
  const showPlacaAppendix = !todasManuales && (showCamioneraAppendix || showVerticalLifelineAppendix || showCatLadderAppendix || propuestasConSistema.length > 0);
  // La lámina técnica de componentes (poste soporte lateral/intermedio, tensor de línea, etc.)
  // es EXCLUSIVA de LÍNEA DE VIDA (horizontal / continua).
  // NO debe incluirse para cotizaciones que solo tengan puntos de anclaje, obra blanca,
  // estructuras metálicas, ni líneas de vida verticales o escaleras.
  // SOLO debe salir si la cotización contiene un ítem que tenga una línea de vida.
  const hasLifelineItem = (texto) => {
    const t = String(texto || "").toUpperCase();
    if (!t) return false;

    // Si menciona explícitamente vertical o escalera y NO menciona horizontal,
    // corresponde a la lámina vertical / escalera, no a componentes de línea horizontal
    const esVerticalOEscalera = t.includes("VERTICAL") || t.includes("ESCALERA") || t.includes("GATO") || t.includes("MARINERA");
    if (esVerticalOEscalera && !t.includes("HORIZONTAL")) {
      return false;
    }

    if (t.includes("NO INCLUYE LINEA DE VIDA") || t.includes("SIN LINEA DE VIDA") || t.includes("NO INCLUYE LÍNEA DE VIDA")) {
      return false;
    }

    // Una linea de vida camionera no es la linea horizontal de cubierta: no
    // lleva sus postes, tensores ni soportes.
    if (t.includes("CAMIONER")) return false;

    // Debe ser un ítem que contenga línea de vida
    const mencionaLineaVida = t.includes("LINEA DE VIDA") ||
                              t.includes("LÍNEA DE VIDA") ||
                              t.includes("LINEAS DE VIDA") ||
                              t.includes("LÍNEAS DE VIDA") ||
                              t.includes("LVH");

    // O componentes directos de la línea de vida horizontal, pero descartando puntos de anclaje
    const esPuntoAnclaje = t.includes("PUNTO DE ANCLAJE") ||
                           t.includes("PUNTOS DE ANCLAJE") ||
                           t.includes("ANCLAJE ARTICO") ||
                           t.includes("ANCLAJE ÁRTICO");

    const mencionaComponenteLinea = !esPuntoAnclaje && (
      t.includes("SOPORTE LATERAL") ||
      t.includes("SOPORTE INTERMEDIO") ||
      t.includes("TENSOR DE LINEA") ||
      t.includes("TENSOR DE LÍNEA")
    );

    return mencionaLineaVida || mencionaComponenteLinea;
  };

  const allQuoteItems = [
    ...(primeraEsLineaVida && Array.isArray(c?.items) ? c.items : []),
    ...propuestasLineaVida.flatMap((propuesta) =>
      Array.isArray(propuesta?.items)
        ? propuesta.items
        : (Array.isArray(propuesta?.quote?.items) ? propuesta.quote.items : [])
    ),
  ];

  const hasLifelineInItems = allQuoteItems.some((it) =>
    hasLifelineItem(it?.desc || it?.descripcion || it?.nombre)
  );

  const hasMapLvh = (primeraEsLineaVida && (c?.geoMediciones || []).some((seg) => seg?.tipo === "LVH"))
    || propuestasLineaVida.some((propuesta) => (propuesta?.geoMediciones || []).some((seg) => seg?.tipo === "LVH"));

  // La lámina de componentes SOLO se muestra si el usuario agregó un ítem que tiene línea de vida
  // o si hay un segmento de línea horizontal medido en el mapa.
  const showTechnicalPage = hasLifelineInItems || hasMapLvh;

  const mapCenter = c?.geoMapView?.center || c?.geoMapView || { lat: 0, lng: 0 };
  const mapZoom = Number(c?.geoMapView?.zoom || 18);
  const monthNamesEs = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];

  const money = (n) => fmt(Number(n || 0));
  const numberFmt = (n) => Number(n || 0).toLocaleString("es-CO");
  // Cantidades con coma decimal, como se escriben en Colombia («22,36»).
  const fmtCantidad = (n) => Number(n || 0).toLocaleString("es-CO", { maximumFractionDigits: 2 });
  const formatFechaComercial = (value) => {
    if (!value) return "";

    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return `${value.getDate()} DE ${monthNamesEs[value.getMonth()]} DE ${value.getFullYear()}`;
    }

    const raw = String(value || "").trim();
    if (!raw) return "";

    let year;
    let month;
    let day;

    let match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
      year = Number(match[1]);
      month = Number(match[2]) - 1;
      day = Number(match[3]);
    } else {
      match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
      if (match) {
        day = Number(match[1]);
        month = Number(match[2]) - 1;
        year = Number(match[3]);
      } else {
        const parsed = new Date(raw);
        if (!Number.isNaN(parsed.getTime())) {
          day = parsed.getDate();
          month = parsed.getMonth();
          year = parsed.getFullYear();
        }
      }
    }

    if (Number.isFinite(day) && Number.isFinite(month) && Number.isFinite(year) && monthNamesEs[month]) {
      return `${day} DE ${monthNamesEs[month]} DE ${year}`;
    }

    return raw.toUpperCase();
  };
  const fechaComercial = formatFechaComercial(c?.fecha);
  const ciudadEncabezado = "ENVIGADO";
  const encabezadoFecha = fechaComercial ? `${ciudadEncabezado}, ${fechaComercial}` : ciudadEncabezado;

  const normalizeProposalMeasureUnit = (unit = "") => {
    const raw = String(unit || "").trim().toUpperCase();
    if (!raw) return "UND";
    if (["UN", "UND", "UNIDAD", "UNIDADES"].includes(raw)) return "UND";
    if (["ML", "M.L", "M L", "METRO", "METROS", "MT", "MTS", "MTR", "METRO LINEAL", "METROS LINEALES"].includes(raw)) return "ML";
    return raw;
  };

  const formatProposalMeasureQuantity = (value = 0) => {
    const qty = Number(value || 0);
    if (!Number.isFinite(qty)) return "0";
    return Number.isInteger(qty)
      ? numberFmt(qty)
      : qty.toLocaleString("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  const formatProposalMeasures = (measures = []) => {
    if (!Array.isArray(measures) || !measures.length) return "0 UND";
    return measures
      .filter((measure) => Number(measure?.quantity || 0) > 0)
      .map((measure) => `${formatProposalMeasureQuantity(measure.quantity)} ${normalizeProposalMeasureUnit(measure.unit)}`)
      .join(" + ") || "0 UND";
  };

  const getProposalMeasureSummary = (propuesta = {}) => {
    const items = Array.isArray(propuesta?.items) ? propuesta.items : [];
    const totalsByUnit = new Map();

    items.forEach((item) => {
      const qty = Number(item?.cant || item?.cantidad || 0);
      if (!Number.isFinite(qty) || qty <= 0) return;
      const unit = normalizeProposalMeasureUnit(item?.unit || item?.unidad || "UND");
      totalsByUnit.set(unit, (totalsByUnit.get(unit) || 0) + qty);
    });

    if (!totalsByUnit.size) {
      const qty = Number(propuesta?.cantidad || propuesta?.cant || propuesta?.quote?.cantidad || 0);
      const unit = normalizeProposalMeasureUnit(
        propuesta?.unit || propuesta?.unidad || propuesta?.quote?.unit || propuesta?.quote?.unidad || "UND"
      );
      const measures = qty > 0 ? [{ quantity: qty, unit }] : [];
      return { measures, label: formatProposalMeasures(measures) };
    }

    const measures = Array.from(totalsByUnit.entries()).map(([unit, quantity]) => ({ unit, quantity }));
    return { measures, label: formatProposalMeasures(measures) };
  };

  const resumenPropuestas = propuestas.map((propuesta, idx) => {
    const measureSummary = getProposalMeasureSummary(propuesta);
    return {
      nombre: propuesta?.nombre || propuesta?.quote?.propuestaNombre || `Propuesta ${idx + 1}`,
      measures: measureSummary.measures,
      cantidadLabel: measureSummary.label,
      // `tot` es lo calculado; el total guardado solo si no hay calculo. Con
      // `||` una propuesta que de verdad vale $0 imprimia el total viejo.
      total: Math.round(Number(Number.isFinite(Number(propuesta?.tot)) ? propuesta.tot : (propuesta?.quote?.total || 0))),
    };
  });

  // Con varias propuestas, la portada y el resumen muestran la SUMA de todas.
  // Hubo una temporada (octubre-diciembre 2026) en que se trataban como
  // alternativas -portada «Valor desde» la mas barata y resumen sin sumar-,
  // pero en la practica casi siempre son servicios que se contratan juntos
  // (recertificar los puntos, la linea de vida, la escalera y la cubierta) y
  // el PDF salia sin valor total. El dueño pidio volver a sumar siempre.
  const mostrarResumenFinal = resumenPropuestas.length >= 2;
  const valorPortada = resumenPropuestas.reduce((sum, row) => sum + Number(row.total || 0), 0);

  // Las marcas (data-tabla-larga, data-fila, data-grupo) son para que el
  // navegador parta esta tabla por filas cuando no cabe en una hoja: ver
  // lib/tablaPartida.js. El total va en el cuerpo, no en un <tfoot>, para que
  // quede solo en la ultima parte.
  const renderResumenBlock = () => {
    if (!mostrarResumenFinal) return "";

    return `
      <h2 class="doc-h2" data-titulo-tabla="Valor de cada propuesta">Valor de cada propuesta</h2>
      <div class="price-table summary-spacing" data-tabla-larga="resumen">
        <table class="table">
          <thead>
            <tr>
              <th class="t-left" style="width:26px;"></th>
              <th class="t-left">Propuesta / servicio</th>
              <th class="t-center" style="width:55px;">Cant.</th>
              <th class="t-center" style="width:60px;">Unidad</th>
              <th class="t-right" style="width:115px;">V. unitario</th>
              <th class="t-right" style="width:130px;">Valor total</th>
            </tr>
          </thead>
          <tbody>
            ${propuestas.map((propuesta, idx) => {
              const items = Array.isArray(propuesta?.items)
                ? propuesta.items
                : (Array.isArray(propuesta?.quote?.items) ? propuesta.quote.items : []);
              const letra = String.fromCharCode(65 + Math.max(0, idx % 26));
              const rawNombre = String(propuesta?.nombre || propuesta?.quote?.propuestaNombre || "").trim();
              const esGenerico = !rawNombre || /^propuesta(\s+[a-z0-9]+)?$/i.test(rawNombre);
              const customNombre = !esGenerico ? rawNombre.toUpperCase() : null;
              const totalPropuesta = Math.round(Number(Number.isFinite(Number(propuesta?.tot)) ? propuesta.tot : (propuesta?.quote?.total || 0)));

              if (items.length === 1) {
                const item = items[0];
                const rawDesc = corregirOrtografiaLocal(String(item?.desc || item?.descripcion || item?.nombre || "")).trim().toUpperCase();
                const itemDescLimpio = rawDesc.replace(/^PROPUESTA\s*:?\s*/i, "");
                const descMostrar = customNombre
                  ? escapeHtml(customNombre)
                  : (itemDescLimpio ? `PROPUESTA ${letra}: ${escapeHtml(itemDescLimpio)}` : `PROPUESTA ${letra}`);
                const qtyNumber = Number(item?.cant || 0);
                const qty = fmtCantidad(qtyNumber);
                const unit = escapeHtml(normalizeProposalMeasureUnit(item?.unit || item?.unidad || "UND"));
                const vu = money(item?.vu || 0);

                return `
                  <tr data-fila="item">
                    <td class="row-num tnum">${String(idx + 1).padStart(2, "0")}</td>
                    <td><strong>${descMostrar}</strong></td>
                    <td class="t-center tnum">${qty}</td>
                    <td class="t-center">${unit}</td>
                    <td class="t-right tnum">${vu}</td>
                    <td class="t-right tnum strong">${money(totalPropuesta)}</td>
                  </tr>
                `;
              }

              if (items.length > 1) {
                const tituloCabecera = customNombre
                  ? escapeHtml(customNombre)
                  : `PROPUESTA ${letra}`;

                const itemsRows = items.map((it) => {
                  const itDesc = escapeHtml(corregirOrtografiaLocal(String(it?.desc || it?.descripcion || it?.nombre || "")).trim().toUpperCase());
                  const itQtyNumber = Number(it?.cant || 0);
                  const itQty = fmtCantidad(itQtyNumber);
                  const itUnit = escapeHtml(normalizeProposalMeasureUnit(it?.unit || it?.unidad || "UND"));
                  const itVu = money(it?.vu || 0);
                  const itSub = money(Number(it?.cant || 0) * Number(it?.vu || 0));

                  return `
                    <tr class="soft-row" data-fila="item" data-grupo="${idx}">
                      <td></td>
                      <td style="padding-left:14px;color:var(--gris, #555);">&bull;&nbsp; ${itDesc}</td>
                      <td class="t-center tnum">${itQty}</td>
                      <td class="t-center">${itUnit}</td>
                      <td class="t-right tnum">${itVu}</td>
                      <td class="t-right tnum" style="color:var(--gris, #666);">${itSub}</td>
                    </tr>
                  `;
                }).join("");

                return `
                  <tr class="sub-row" data-fila="item" data-encabezado-grupo="${idx}">
                    <td class="row-num tnum">${String(idx + 1).padStart(2, "0")}</td>
                    <td colspan="4"><strong>${tituloCabecera}</strong></td>
                    <td class="t-right tnum strong">${money(totalPropuesta)}</td>
                  </tr>
                  ${itemsRows}
                `;
              }

              const descVacia = customNombre ? escapeHtml(customNombre) : `PROPUESTA ${letra}`;
              return `
                <tr data-fila="item">
                  <td class="row-num tnum">${String(idx + 1).padStart(2, "0")}</td>
                  <td><strong>${descVacia}</strong></td>
                  <td class="t-center tnum">-</td>
                  <td class="t-center">-</td>
                  <td class="t-right tnum">-</td>
                  <td class="t-right tnum strong">${money(totalPropuesta)}</td>
                </tr>
              `;
            }).join("")}
            <tr class="grand-total" data-fila="total">
              <td colspan="5" class="total-label">Valor total</td>
              <td class="t-right tnum total-amount">${money(valorPortada)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  };

  // Pie de pagina: una linea fina que termina en el numero de hoja y tres
  // columnas -sede, telefonos, contacto-, sin recuadro ni iconos. El anterior
  // era una tarjeta que media 19 mm; este mide 16, y esos milimetros de mas
  // por hoja son los que hacian que las fichas se montaran sobre el pie.
  //
  // El numero de hoja se escribe al final, cuando ya se sabe cuantas hay
  // (numerarHojas, abajo), y `repaginarHojas` lo corrige en el navegador si el
  // reparto con medidas reales cambia el total.
  const footerHtml = `
    <div class="footer">
      <div class="footer-linea">
        <span class="footer-regla"></span>
        <div class="footer-pagina" data-rol="paginacion"></div>
      </div>
      <div class="footer-cols">
        <div class="footer-col">
          <div class="footer-label">Sede principal</div>
          <div class="footer-main">Calle 38 Sur # 36 &ndash; 48</div>
          <div class="footer-sub">Envigado</div>
        </div>
        <div class="footer-col footer-col--centro">
          <div class="footer-label">Líneas de atención</div>
          <div class="footer-main">PBX (604) 448 26 86</div>
          <div class="footer-sub">Cel. 315 288 9541</div>
        </div>
        <div class="footer-col footer-col--derecha">
          <div class="footer-label">Contacto</div>
          <div class="footer-main">www.ingeanclajessas.com</div>
          <div class="footer-sub">comercial1ingeanclajes@gmail.com</div>
        </div>
      </div>
    </div>
  `;

  const headerHtml = `
    <div class="header">
      <div class="header-brand">
        <img src="${LOGO_INGEANCLAJES}" class="logo" alt="Ingeanclajes" />
      </div>
      <div class="header-right">
        <span class="header-company">Ingeanclajes S.A.S.</span>
        <span class="header-pill">Cotización ${escapeHtml(c?.numero || c?.id || "")}</span>
      </div>
    </div>
  `;
  const fichaSistema = crearFichaSistema({ headerHtml, footerHtml });

  // Dibuja una fila de 1 o 2 fotos conservando su numeracion real. Cuando una
  // propuesta trae 3 o mas fotos, se reparten en filas de a 2 bloques fluidos
  // para que nunca se recorten ni se descarten fotos al imprimir o bajar PDF.
  const renderPhotoRow = (rowFotos = [], startIndex = 0, proposalIndex = 0, customHeight = null) => {
    const images = (Array.isArray(rowFotos) ? rowFotos : []).filter((f) => f && f.src);
    if (!images.length) return "";
    const hStyle = customHeight ? `style="height:${customHeight}mm; --card-photo-h:${customHeight}mm;"` : "";
    return `
      <div class="photo-grid ${images.length === 1 ? "single" : ""}">
        ${images.map((foto, idx) => {
          const src = escapeHtml(foto?.src || "");
          const label = escapeHtml(foto?.label || `Foto ${startIndex + idx + 1}`);
          return `
            <div class="photo-card" ${customHeight ? `style="--card-photo-h:${customHeight}mm;"` : ""}>
              <img
                src="${src}"
                alt="${label}"
                class="photo ${proposalIndex === 2 ? "proposal-3-photo" : ""}"
                ${hStyle}
                loading="eager"
                referrerpolicy="no-referrer"
              />
              <div class="photo-caption">${label}</div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  };

  // Alto en milimetros del recuadro del mapa, para repartir las hojas: toma
  // la proporcion de la imagen sobre el ancho util y no pasa del tope del CSS.
  const altoMapaMm = (propuesta) => {
    const vista = propuesta?.quote?.geoMapView || c?.geoMapView || null;
    const { width, height } = getStaticMapDimensions(vista);
    return Math.min(100, Math.round(190 * (height / width)));
  };

  const renderMapBlock = (propuesta, proposalIndex = 0) => {
    const hasMap = typeof propuesta?.mapImg === "string" && propuesta.mapImg.trim() !== "";
    if(!hasMap) return "";

    const mapView = propuesta?.quote?.geoMapView || c?.geoMapView || null;
    const { width: mW, height: mH } = getStaticMapDimensions(mapView);
    // El recuadro con la misma proporcion de la imagen: asi sale entera.
    const mapWrapStyle = `style="aspect-ratio:${mW} / ${mH};${proposalIndex === 2 ? " margin-top:6mm;" : ""}"`;

    const labels = Array.isArray(propuesta.measurements) && propuesta.measurements.length
      ? buildStaticMapLabelData(
          propuesta.measurements,
          mapView?.center || mapCenter,
          Number(mapView?.zoom || mapZoom),
          mW,
          mH
        ).map((label)=>`
          <g class="map-label-group" transform="translate(${Number(label.x || 0)} ${Number(label.y || 0)}) rotate(${Number(label.angle || 0)})">
            <text class="map-label-value" y="-11" fill="#1d1d1f">${escapeHtml(`${label.title} · ${label.value}`)}</text>
          </g>
        `).join("")
      : "";

    return `
      <div class="card-label block-label">Medición satelital</div>
      <div class="map-wrap ${proposalIndex === 2 ? "proposal-3-map" : ""}" ${mapWrapStyle}>
        <svg class="map-svg" viewBox="0 0 ${mW} ${mH}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mapa de medicion">
          <image
            href="${escapeHtml(propuesta.mapImg)}"
            x="0"
            y="0"
            width="${mW}"
            height="${mH}"
            preserveAspectRatio="none"
          />
          ${labels}
        </svg>
      </div>
    `;
  };

  // "Esta cotizacion incluye" se imprime en el cierre, justo debajo de las
  // condiciones comerciales: son las dos cosas que el cliente compara antes de
  // aprobar, y separarlas obligaba a ir y volver entre paginas.
  //
  // Una linea del texto = una vinieta. Va a una sola columna porque las frases
  // son largas: a dos columnas cada una se partia en tres renglones y el bloque
  // se leia apretado.
  const renderIncluyeBlock = (texto) => {
    const lines = lineasDeIncluye(texto);

    if (!lines.length) return "";

    return `
      <div class="keep incluye-block">
        <div class="card-label block-label centered">Esta cotización incluye</div>
        <div class="incluye-list">
          ${lines.map((line) => `<div class="incluye-item">${escapeHtml(line)}</div>`).join("")}
        </div>
      </div>
    `;
  };

  // El cierre es uno solo para toda la cotizacion, igual que la forma de pago y
  // el tiempo de ejecucion: se imprime el texto de la propuesta activa.
  const propuestaDelCierre = propuestas.find((p) => p.id === c?.propuestaActivaId) || propuestas[0];
  const incluyeCierreHtml = renderIncluyeBlock(propuestaDelCierre?.incluyeTexto || c?.incluyeTexto || "");

  // Cada `.page` mide 11in exactas, asi que lo que no cabe se sale del papel y
  // no se imprime: con muchos items la tabla se cortaba sobre la fila 11 y el
  // resto desaparecia del PDF sin avisar.
  //
  // Por eso la tabla se reparte en varias hojas. Cuando son pocos items sigue
  // yendo junto al texto y las fotos, como siempre; a partir de ahi se lleva a
  // hojas propias, donde caben muchas mas filas y el documento respira.
  const FILAS_JUNTO_AL_TEXTO = 8;  // caben sin desbordar la hoja compartida
  const FILAS_HOJA = 20;           // hoja de tabla, contando el aviso de "continúa"
  const FILAS_HOJA_FINAL = 16;     // la ultima pierde sitio por subtotal, utilidad, IVA y total

  // Reparte parejo en vez de llenar hojas hasta arriba: con 50 items, tres
  // hojas de 17 se ven mucho mejor que dos llenas y una con dos renglones
  // sueltos en medio de una pagina en blanco.
  //
  // Se cuenta en RENGLONES, no en items: una descripcion larga del catalogo
  // ocupa 3 o 4 lineas, y contando items la ultima hoja se llenaba de mas y
  // el subtotal, el IVA y el total se salian del papel sin avisar. Un item
  // corto pesa 1, como antes, asi que las cotizaciones normales no cambian.
  const CARACTERES_POR_RENGLON = 60;
  const pesoItem = (item) => Math.max(1, Math.ceil(String(item?.desc || "").length / CARACTERES_POR_RENGLON));
  const pesoDe = (lista) => lista.reduce((s, item) => s + pesoItem(item), 0);

  const repartirParejo = (lista, hojas) => {
    const grupos = [];
    let restante = pesoDe(lista);
    let desde = 0;
    for (let quedan = hojas; quedan > 0; quedan -= 1) {
      const objetivo = Math.ceil(restante / quedan);
      let hasta = desde;
      let peso = 0;
      // Al menos un item por hoja; despues, mientras no se pase del objetivo.
      while (hasta < lista.length && (hasta === desde || peso + pesoItem(lista[hasta]) <= objetivo || quedan === 1)) {
        peso += pesoItem(lista[hasta]);
        hasta += 1;
      }
      grupos.push(lista.slice(desde, hasta));
      desde = hasta;
      restante -= peso;
    }
    return grupos.filter((g) => g.length);
  };

  // Reparte los items en hojas y dice si la tabla va junto al texto o aparte.
  const planificarItems = (propuesta) => {
    const items = propuesta.items || [];
    const hasFotos = Array.isArray(propuesta.fotos) && propuesta.fotos.length > 0;
    const hasMap = typeof propuesta?.mapImg === "string" && propuesta.mapImg.trim() !== "";
    const hasScope = String(propuesta.alcancePropuesta || "").trim().length > 0;
    const hasNarrative = String(propuesta.narrative || "").trim().length > 0;
    const hasClientReq = propuesta.esObraBlanca && String(propuesta.requerimientoCliente || "").trim().length > 0;
    const hasText = hasScope || hasNarrative || hasClientReq;

    // Límite dinámico de filas para mantener la propuesta en 1 hoja compartida sin desbordar:
    // Con fotos grandes o mapas, la tabla se traslada limpiamente a hojas propias
    // cuando sobrepasa el espacio disponible, garantizando planos nítidos y amplios.
    let maxFilasJuntoAlTexto = 8;
    if (hasMap && hasFotos) {
      maxFilasJuntoAlTexto = 3;
    } else if (hasMap) {
      // Con el mapa de ~77 mm, el alcance y una tabla de hasta 6 lineas caben
      // en la misma hoja. Con 3 de tope, una tabla de 5 se iba sola a la hoja
      // siguiente y dejaba media hoja en blanco debajo del mapa.
      maxFilasJuntoAlTexto = hasText ? 6 : 8;
    } else if (hasFotos) {
      maxFilasJuntoAlTexto = hasText ? 4 : 6;
    } else if (hasText) {
      maxFilasJuntoAlTexto = 9;
    } else {
      maxFilasJuntoAlTexto = 11;
    }

    // Un alcance o una narrativa larga tambien le quita sitio a la tabla en
    // la hoja compartida: pasados ~600 caracteres, un renglon menos por cada 300.
    const largoTexto = String(propuesta.alcancePropuesta || "").length
      + String(propuesta.narrative || "").length
      + (hasClientReq ? String(propuesta.requerimientoCliente || "").length : 0);
    maxFilasJuntoAlTexto = Math.max(0, maxFilasJuntoAlTexto - Math.max(0, Math.ceil((largoTexto - 600) / 300)));

    const pesoTotal = pesoDe(items);
    if (items.length && pesoTotal <= maxFilasJuntoAlTexto) {
      return { juntoAlTexto: true, hojas: [items] };
    }
    if (!items.length) return { juntoAlTexto: true, hojas: [] };

    // Minimo de hojas donde cabe todo, sabiendo que la ultima lleva totales.
    let hojas = 1;
    while ((hojas - 1) * FILAS_HOJA + FILAS_HOJA_FINAL < pesoTotal) hojas += 1;

    // Al repartir parejo la ultima puede pasarse del sitio que le queda con
    // los totales, o una hoja del de una hoja; en ese caso se abre una hoja
    // mas y se vuelve a repartir.
    const sePasa = (gs) => pesoDe(gs[gs.length - 1]) > FILAS_HOJA_FINAL
      || gs.slice(0, -1).some((g) => pesoDe(g) > FILAS_HOJA);
    let grupos = repartirParejo(items, hojas);
    while (sePasa(grupos) && hojas < items.length) {
      hojas += 1;
      grupos = repartirParejo(items, hojas);
    }

    return { juntoAlTexto: false, hojas: grupos };
  };

  const renderItemsTable = (propuesta, itemsHoja = null, opciones = {}) => {
    const { conTotales = true, desde = 0, tablaLarga = "" } = opciones;
    const lista = itemsHoja ?? propuesta.items ?? [];
    const rows = lista.map((item, i) => {
      const idx = desde + i;
      // En mayuscula tambien aqui, no solo en el formulario: las cotizaciones
      // que ya estaban guardadas traen descripciones escritas en minuscula o con errores
      // y en la tabla salen impecables con ortografía correcta.
      const desc = escapeHtml(corregirOrtografiaLocal(String(item?.desc || `ITEM ${idx + 1}`)).toUpperCase());
      const qtyNumber = Number(item?.cant || 0);
      const qty = fmtCantidad(qtyNumber);
      const unit = escapeHtml(item?.unit || "UND");
      const value = money(item?.vu || 0);
      const subtotal = money((Number(item?.cant || 0) * Number(item?.vu || 0)));
      return `
        <tr data-fila="item">
          <td>${desc}</td>
          <td class="t-center tnum">${qty}</td>
          <td class="t-center">${unit}</td>
          <td class="t-right tnum">${value}</td>
          <td class="t-right tnum strong">${subtotal}</td>
        </tr>
      `;
    }).join("");

    return `
      <div class="price-table"${tablaLarga ? ` data-tabla-larga="${tablaLarga}"` : ""}>
        <table class="table">
          <thead>
            <tr>
              <th class="t-left" style="width:44%;">Descripción</th>
              <th style="width:10%;">Cant.</th>
              <th style="width:12%;">Unidad</th>
              <th class="t-right" style="width:17%;">V. unitario</th>
              <th class="t-right" style="width:17%;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
            ${conTotales ? `
            <tr class="sub-row" data-fila="total">
              <td colspan="4">Subtotal</td>
              <td class="t-right tnum strong">${money(propuesta.sub || 0)}</td>
            </tr>
            ${propuesta.sinAiu ? `
            <tr class="soft-row" data-fila="total">
              <td colspan="4">IVA (19%)</td>
              <td class="t-right tnum">${money(propuesta.iva || 0)}</td>
            </tr>
            ` : `
            <tr class="soft-row" data-fila="total">
              <td colspan="4">Utilidades (${numberFmt(porcentajeUtilidad(propuesta.quote?.util))}% del valor de la obra)</td>
              <td class="t-right tnum">${money(propuesta.ut || 0)}</td>
            </tr>
            <tr class="soft-row" data-fila="total">
              <td colspan="4">IVA (19% sobre utilidades)</td>
              <td class="t-right tnum">${money(propuesta.iva || 0)}</td>
            </tr>
            `}
            <tr class="grand-total" data-fila="total">
              <td colspan="4" class="total-label">Total propuesta</td>
              <td class="t-right tnum total-amount">${money(propuesta.tot || 0)}</td>
            </tr>
            ` : `
            <tr class="soft-row" data-fila="continua">
              <td colspan="5" class="t-right">Continúa en la página siguiente</td>
            </tr>
            `}
          </tbody>
        </table>
      </div>
    `;
  };

  // Estima la altura en milimetros de una tabla de items para el empaquetado
  // inicial (en el navegador `repaginarHojas` afina el reparto con medidas reales).
  const altoTablaItems = (lista, { conTotales = true, conTitulo = false } = {}) => {
    const peso = pesoDe(lista || []);
    return (conTitulo ? 11 : 0) + (conTotales ? 36 : 16) + peso * 7.5;
  };

  // Devuelve la secuencia ordenada de piezas de una propuesta:
  //   - { tipo: "bloque", alto, html } -> fluye y se junta con bloques vecinos si cabe
  //   - { tipo: "paginaFija", html }   -> hoja dedicada (partes intermedias de tablas largas)
  const construirPiezasPropuesta = (propuesta, idx) => {
    const piezas = [];
    const hasScope = String(propuesta.alcancePropuesta || "").trim().length > 0;
    const hasNarrative = String(propuesta.narrative || "").trim().length > 0;
    const hasClientReq = propuesta.esObraBlanca && String(propuesta.requerimientoCliente || "").trim().length > 0;
    const plan = planificarItems(propuesta);
    const hasMap = typeof propuesta?.mapImg === "string" && propuesta.mapImg.trim() !== "";
    const fotos = (Array.isArray(propuesta.fotos) ? propuesta.fotos : []).filter((f) => f && f.src);
    const numFotos = fotos.length;
    const filasFotos = [];
    for (let i = 0; i < numFotos; i += 2) {
      filasFotos.push({ items: fotos.slice(i, i + 2), inicio: i });
    }

    let customPhotoHeight = null;
    if (numFotos > 0 && idx !== 2) {
      if (numFotos <= 2) {
        const esNombreGenerico = !propuesta.nombre || /^propuesta(\s+[a-z0-9]+)?$/i.test(String(propuesta.nombre).trim());
        const tituloH = !esNombreGenerico ? 10 : 0;
        const reqH = hasClientReq ? Math.max(16, Math.min(42, Math.ceil(String(propuesta.requerimientoCliente).length / 75) * 5.5 + 10)) : 0;
        const scopeH = hasScope ? Math.max(16, Math.min(45, Math.ceil(String(propuesta.alcancePropuesta).length / 75) * 5.5 + 10)) : 0;
        const narrH = hasNarrative ? Math.max(14, Math.min(40, Math.ceil(String(propuesta.narrative).length / 75) * 5.5 + 8)) : 0;
        const mapH = hasMap ? altoMapaMm(propuesta) + 6 : 0;
        const tableRows = plan.juntoAlTexto && plan.hojas.length ? plan.hojas[0].length : 0;
        const tableH = plan.juntoAlTexto ? (38 + tableRows * 7.5) : 8;
        const photoOverhead = 10;
        const espacioDisponible = 194 - (tituloH + reqH + scopeH + narrH + mapH + tableH + photoOverhead);

        if (numFotos === 1) {
          customPhotoHeight = Math.min(135, Math.max(85, Math.round(espacioDisponible * 0.88)));
        } else {
          customPhotoHeight = Math.min(95, Math.max(70, Math.round(espacioDisponible * 0.68)));
        }
      } else {
        // 3 o mas fotos: filas amplias de 2 fotos (~82 mm) para que quepan
        // limpiamente 2 filas (3 o 4 fotos) en una sola hoja Carta sin recortes.
        customPhotoHeight = 82;
      }
    }

    const altoDeFilaFoto = (fila) => {
      if (idx === 2) return 52;
      if (numFotos >= 3 && fila.items.length === 1) return 86;
      return customPhotoHeight || (fila.items.length === 1 ? 140 : 76);
    };

    const primeraFilaFotosHtml = filasFotos.length
      ? renderPhotoRow(filasFotos[0].items, filasFotos[0].inicio, idx, altoDeFilaFoto(filasFotos[0]))
      : "";
    const filasFotosExtra = filasFotos.slice(1);
    const mapaHtml = renderMapBlock(propuesta, idx);
    const tieneContenidoPropio = Boolean(
      hasClientReq || hasScope || hasNarrative || filasFotos.length > 0 || mapaHtml.trim()
    );
    const esNombreGenerico = !propuesta.nombre || /^propuesta(\s+[a-z0-9]+)?$/i.test(String(propuesta.nombre).trim());
    const tituloPropuestaHtml = !esNombreGenerico ? `<h2 class="doc-h2">${escapeHtml(propuesta.nombre)}</h2>` : "";

    const agregarPaginasTablaLarga = () => {
      if (plan.juntoAlTexto) return;
      const totalHojas = plan.hojas.length;
      let desde = 0;
      const tituloBase = !esNombreGenerico ? escapeHtml(propuesta.nombre) : "Detalle de la cotización";
      plan.hojas.forEach((itemsHoja, i) => {
        const esUltima = i === totalHojas - 1;
        const arranque = desde;
        desde += itemsHoja.length;
        // Las marcas (data-titulo-tabla, tablaLarga) son para que el navegador
        // parta la tabla por filas donde de verdad se acaba cada hoja y renumere
        // las partes: ver lib/tablaPartida.js.
        const encabezadoTabla = `<h2 class="doc-h2" data-titulo-tabla="${tituloBase}">${tituloBase}${totalHojas > 1 ? ` &middot; Parte ${i + 1} de ${totalHojas}` : ""}</h2>`;
        const contenidoTabla = `${encabezadoTabla}${renderItemsTable(propuesta, itemsHoja, { conTotales: esUltima, desde: arranque, tablaLarga: `p${idx}` })}`;
        if (!esUltima) {
          piezas.push({
            tipo: "paginaFija",
            html: `
              <section class="page" data-fija="1">
                <div class="page-inner">
                  ${headerHtml}
                  <div class="page-content">
                    ${contenidoTabla}
                  </div>
                  ${footerHtml}
                </div>
              </section>
            `,
          });
        } else {
          // La ultima parte de una tabla larga entra como bloque fluido: si trae
          // pocas filas, las condiciones comerciales pueden subir debajo.
          piezas.push({
            tipo: "bloque",
            alto: altoTablaItems(itemsHoja, { conTotales: true, conTitulo: true }),
            html: contenidoTabla,
          });
        }
      });
    };

    if (!tieneContenidoPropio) {
      if (plan.juntoAlTexto) {
        if (plan.hojas.length) {
          piezas.push({
            tipo: "bloque",
            alto: altoTablaItems(plan.hojas[0], { conTotales: true, conTitulo: !esNombreGenerico }),
            html: `${tituloPropuestaHtml}${renderItemsTable(propuesta, plan.hojas[0], { conTotales: true })}`,
          });
        }
      } else {
        agregarPaginasTablaLarga();
      }
      return piezas;
    }

    // Tiene texto, fotos o mapa propio.
    const reqH = hasClientReq ? Math.max(16, Math.ceil(String(propuesta.requerimientoCliente).length / 80) * 5.2 + 10) : 0;
    const scopeH = hasScope ? Math.max(16, Math.ceil(String(propuesta.alcancePropuesta).length / 80) * 5.2 + 10) : 0;
    const narrH = hasNarrative ? Math.max(12, Math.ceil(String(propuesta.narrative).length / 80) * 5.2 + 6) : 0;
    const primeraFilaH = filasFotos.length ? (altoDeFilaFoto(filasFotos[0]) + 14) : 0;
    // Alto del recuadro del mapa (ancho util de unos 190 mm, tope de 100 mm)
    // mas el titulo «Medición satelital».
    const mapH = hasMap ? altoMapaMm(propuesta) + 10 : 0;
    const mapaEnCabecera = Boolean(mapaHtml) && filasFotosExtra.length === 0;
    const notaContinuaHtml = !plan.juntoAlTexto
      ? `<p class="doc-copy a-margen" data-nota-tabla="p${idx}"><em>El detalle de precios continúa en la página siguiente.</em></p>`
      : "";
    const notaEnCabecera = filasFotosExtra.length === 0 && (mapaEnCabecera || !mapaHtml);

    const altoCabeceraProp =
      (!esNombreGenerico ? 11 : 0) +
      reqH +
      scopeH +
      narrH +
      primeraFilaH +
      (mapaEnCabecera ? mapH : 0);

    const bloqueCabeceraHtml = `
      ${tituloPropuestaHtml}
      ${hasClientReq ? `
        <div class="content-block">
          <div class="card-label block-label">Necesidad del cliente</div>
          <p class="doc-copy a-margen">${escapeHtml(propuesta.requerimientoCliente)}</p>
        </div>
      ` : ""}
      ${hasScope ? `
        <div class="content-block">
          <div class="card-label block-label">Alcance de esta propuesta</div>
          <p class="doc-copy a-margen">${escapeHtml(propuesta.alcancePropuesta)}</p>
        </div>
      ` : ""}
      ${hasNarrative ? `
        <div class="content-block">
          <p class="doc-copy a-margen">${escapeHtml(propuesta.narrative)}</p>
        </div>
      ` : ""}
      ${primeraFilaFotosHtml}
      ${mapaEnCabecera ? mapaHtml : ""}
      ${notaEnCabecera ? notaContinuaHtml : ""}
    `;

    piezas.push({
      tipo: "bloque",
      alto: altoCabeceraProp + (notaEnCabecera && notaContinuaHtml ? 10 : 0),
      html: bloqueCabeceraHtml,
    });

    // Filas adicionales de fotos (Foto 3-4, 5-6, ...) como bloques fluidos propios
    // para que `repaginarHojas` las acomode sin recortes ni huecos.
    filasFotosExtra.forEach((fila, extraIdx) => {
      const esUltimaExtra = extraIdx === filasFotosExtra.length - 1 && !mapaHtml;
      const hFila = altoDeFilaFoto(fila);
      piezas.push({
        tipo: "bloque",
        alto: hFila + 14 + (esUltimaExtra && notaContinuaHtml ? 10 : 0),
        html: `${renderPhotoRow(fila.items, fila.inicio, idx, hFila)}${esUltimaExtra ? notaContinuaHtml : ""}`,
      });
    });

    if (mapaHtml && !mapaEnCabecera) {
      piezas.push({
        tipo: "bloque",
        alto: mapH + (notaContinuaHtml ? 10 : 0),
        html: `${mapaHtml}${notaContinuaHtml}`,
      });
    }

    if (plan.juntoAlTexto) {
      if (plan.hojas.length) {
        piezas.push({
          tipo: "bloque",
          alto: altoTablaItems(plan.hojas[0], { conTotales: true, conTitulo: false }),
          html: renderItemsTable(propuesta, plan.hojas[0], { conTotales: true }),
        });
      }
    } else {
      agregarPaginasTablaLarga();
    }

    return piezas;
  };

  const coverPage = `
    <section class="page" data-fija="1">
      <div class="page-inner">
        <div class="page-content cover">
          <header class="cover-header">
            <img src="${LOGO_INGEANCLAJES}" alt="Ingeanclajes" class="cover-logo" />
          </header>
          <div class="cover-firm">
            <div class="cover-firm-name">INGEANCLAJES S.A.S.</div>
            <div class="cover-firm-nit"><span>NIT 900.193.965-4</span></div>
            <div class="cover-firm-contact">Calle 38 Sur # 36 &ndash; 48, Envigado &middot; PBX: (604) 448 26 86 &middot; Cel: 315 288 9541</div>
          </div>
          <div class="cover-client">
            <div class="meta-label">Cotización preparada para</div>
            <div class="cover-client-name">${escapeHtml(normalizarMayusculas(c?.cliente || ""))}</div>
            ${c?.nit ? `<div class="cover-client-nit tnum">${/^nit\b/i.test(String(c.nit).trim()) ? escapeHtml(normalizarMayusculas(c.nit)) : `NIT ${escapeHtml(normalizarMayusculas(c.nit))}`}</div>` : ""}
            <div class="cover-client-grid">
              <div><div class="ccg-k">Obra</div><div class="ccg-v">${escapeHtml(normalizarMayusculas(c?.obra || ""))}</div></div>
              <div><div class="ccg-k">Ciudad</div><div class="ccg-v">${escapeHtml(normalizarMayusculas(c?.ciudad || ""))}</div></div>
              <div><div class="ccg-k">Contacto</div><div class="ccg-v">${escapeHtml(normalizarMayusculas(c?.contacto || c?.cliente || ""))}</div></div>
              <div><div class="ccg-k">Teléfono</div><div class="ccg-v tnum">${escapeHtml(c?.telefono || "")}</div></div>
            </div>
          </div>
          <div class="cover-title">
            <div class="cover-kicker">Propuesta Comercial</div>
            <!-- El titulo va seguido, en una sola frase. Antes cada renglon
                 que se escribiera en el formulario salia como una linea
                 aparte; ahora el propio titulo parte donde toque segun el
                 ancho, que es lo que hace que quede bien centrado. Se sigue
                 leyendo lo guardado con saltos -las cotizaciones de antes-,
                 pero unido con un espacio. -->
            <h1>${escapeHtml(normalizarTituloFormal(lineasDeTexto(textos.tituloPortada).join(" ")))}</h1>
          </div>
          <div class="meta-strip">
            <div class="meta-cell">
              <div class="meta-label">Cotización</div>
              <div class="meta-value tnum">${escapeHtml(c?.numero || c?.id || "")}</div>
            </div>
            <div class="meta-cell">
              <div class="meta-label">Emisión</div>
              <div class="meta-value">${escapeHtml(fechaComercial || "")}</div>
            </div>
            <div class="meta-cell">
              <div class="meta-label">Validez</div>
              <div class="meta-value">${escapeHtml(String(c?.val || 30))} días</div>
            </div>
            <div class="meta-cell last">
              <div class="meta-label">Valor total</div>
              <div class="meta-value tnum accent">${money(valorPortada)}</div>
            </div>
          </div>
          <div class="cover-foot">
            <span>Documento confidencial &middot; Uso exclusivo del destinatario</span>
            <span>${escapeHtml(encabezadoFecha)}</span>
          </div>
        </div>
        ${footerHtml}
      </div>
    </section>
  `;

  const construirBloquesIntro = () => {
    const bloques = [];

    // La obra y el alcance se destacan en negrita negra pura
    let apertura = String(textos.saludo || "").trim().replace(/\.$/, "");
    apertura = escapeHtml(apertura).replace(/\b([A-ZÁÉÍÓÚÜÑ0-9()-]{2,}(?:\s+[A-ZÁÉÍÓÚÜÑ0-9()-]+){2,})\b/g, '<strong style="color:var(--tinta);font-weight:600;">$1</strong>');
    const conObra = c?.obra
      ? `${apertura} en la obra <strong style="color:var(--tinta);font-weight:600;">${escapeHtml(normalizarMayusculas(c.obra))}</strong>.`
      : `${apertura}.`;
    const lineasPresentacion = lineasDeTexto(textos.presentacion);

    // Los parrafos van «a-margen»: al ancho del encabezado y del resto del
    // documento. Centrados en una columna de 160 mm quedaban con una sangria
    // a cada lado que las demas hojas no tienen.
    const saludoHtml = `
      <h2 class="doc-h2">Cordial saludo${c?.cliente ? `, ${escapeHtml(normalizarMayusculas(c.cliente))}` : ""}</h2>
      <p class="doc-copy a-margen" style="color:var(--tinta);">${conObra}</p>
      <!-- El texto propio de esta cotizacion («De acuerdo con la visita
           tecnica…») va enseguida del saludo, antes de la presentacion de la
           empresa. Iba al final, despues de «Quedamos atentos…», que es la
           frase de cierre de la carta. -->
      ${textoInicial ? `<p class="doc-copy a-margen" style="color:var(--tinta);">${escapeHtml(textoInicial)}</p>` : ""}
      ${lineasPresentacion.map((parrafo)=>`<p class="doc-copy a-margen junto" style="color:var(--tinta);">${escapeHtml(parrafo)}</p>`).join("")}
    `;
    const textoSaludoPlano = `${c?.cliente || ""} ${textos.saludo || ""} ${c?.obra || ""} ${textos.presentacion || ""} ${textoInicial || ""}`;
    const altoSaludo = 16 + Math.ceil(textoSaludoPlano.length / 86) * 5.2 + (textoInicial ? 5 : 0)
      + lineasPresentacion.length * 1.4;
    bloques.push({ tipo: "bloque", alto: altoSaludo, html: saludoHtml });

    // Sin definiciones (propuesta en «Ninguno») tampoco sale el titulo.
    const cuerpoDef = htmlDefinicionesCotizacion(c, { textos, propuestas });

    if (cuerpoDef) {
      const filasDef = (cuerpoDef.match(/class="def-row"/g) || []).length;
      const textoDef = cuerpoDef.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      const altoDef = 16 + Math.ceil(textoDef.length / 72) * 4.8 + filasDef * 10;
      // Las definiciones se pueden repartir entre dos hojas, una por una: asi
      // empiezan debajo del saludo en vez de bajar todas juntas y dejar media
      // hoja en blanco. `repaginarHojas` parte el bloque por los hijos de la
      // caja marcada `data-parte="caja"`.
      const cuerpoPartible = cuerpoDef.replace(/<div class="(def-list|def-list-libre)">/, '<div class="$1" data-parte="caja">');
      bloques.push({
        tipo: "bloque",
        alto: altoDef,
        divisible: cuerpoPartible !== cuerpoDef,
        html: `<h3 class="doc-h3">Definiciones que estructuran el alcance</h3>${cuerpoPartible}`,
      });
    }

    return bloques;
  };

  // Alto aprovechable de una hoja carta, en milimetros, ya descontados los
  // margenes, el encabezado y el sitio que ocupa el pie.
  //
  // MEDIDO sobre el documento: el area de contenido de una hoja da 219,6 mm.
  // Estaba puesto en 200 -veinte milimetros por debajo de lo que hay- y por
  // eso el cierre se iba a una hoja mas dejando un tercio de la anterior en
  // blanco. Se dejan cinco de colchon por si una fuente rinde distinto.
  //
  // Con el pie de tres columnas (16 mm en vez de 19) el area medida es de 214 mm.
  const ALTO_UTIL_CIERRE = 209;

  // Cuanto ocupa el bloque de "esta cotizacion incluye". Se estima por el texto
  // porque no hay forma de medirlo de verdad: el HTML se arma aqui y solo el
  // navegador sabe donde parte cada renglon. ~95 caracteres entran por renglon
  // al ancho de la hoja.
  //
  // OJO al contar el texto: al quitar las etiquetas hay que juntar los
  // espacios que dejan. Sin eso, cada `<div class="incluye-item">` contaba
  // como un puñado de caracteres de texto, salian renglones de mas y el
  // bloque se estimaba en 58 mm cuando mide 45. Esos trece milimetros de
  // humo eran los que empujaban la firma a una hoja para ella sola.
  //
  // Los numeros salen de medir en el navegador: con los seis puntos de
  // siempre mide 45,2 mm y esta cuenta devuelve 49,2. Se queda un pelo por
  // encima a proposito: pasarse parte una hoja de mas, pero quedarse corto
  // imprime encima del pie.
  const altoIncluye = (html) => {
    if (!html.trim()) return 0;
    const renglones = (html.match(/class="incluye-item"/g) || []).length;
    const textoPlano = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const renglonesReales = Math.max(renglones, Math.ceil(textoPlano.length / 95));
    return 12 + renglonesReales * 4.8 + renglones * 1.4;
  };

  // El cierre deja de ser un bloque unico y pasa a ser una lista de piezas con
  // su alto estimado, para poder repartirlas entre hojas. Antes iba todo en una
  // sola: cuando no cabia, la hoja recortaba el sobrante y el pie -que va
  // pegado abajo y con fondo blanco- quedaba impreso ENCIMA del texto.
  const bloquesDelCierre = ({ includeSummary = false } = {}) => {
    const bloques = [];

    if (includeSummary) {
      let totalFilas = 0;
      for (const p of propuestas) {
        const items = Array.isArray(p?.items) ? p.items : (Array.isArray(p?.quote?.items) ? p.quote.items : []);
        totalFilas += items.length > 1 ? (items.length + 1) : 1;
      }
      const altoEstimado = 36 + totalFilas * 8;
      bloques.push({ alto: altoEstimado, html: renderResumenBlock() });
    }

    bloques.push({ alto: 53, html: `
    <div class="keep conditions-block">
      <div class="card-label block-label centered">Condiciones comerciales</div>
      <div class="conditions-grid">
        <div class="meta-card">
          <div class="meta-label">Forma de pago</div>
          <div class="meta-strong">${escapeHtml(c?.formaPago || "50% ANTICIPO, 50% CONCLUIR LABORES")}</div>
        </div>
        <div class="meta-card pad-left">
          <div class="meta-label">Tiempo de ejecución</div>
          <div class="meta-strong">${escapeHtml(c?.tiempoEjec || "10 DIAS (4 EN FABRICACION, 6 DIAS EN INSTALACION)")}</div>
        </div>
        <div class="meta-card">
          <div class="meta-label">Validez de la oferta</div>
          <div class="meta-strong">${escapeHtml(`${c?.val || 30} días desde la entrega de esta cotización`)}</div>
        </div>
        <div class="meta-card pad-left">
          <div class="meta-label">Certificación</div>
          <div class="meta-strong">Se entrega con el pago total</div>
        </div>
      </div>
    </div>
    ` });

    if (incluyeCierreHtml.trim()) {
      bloques.push({ alto: altoIncluye(incluyeCierreHtml), html: incluyeCierreHtml });
    }

    bloques.push({ alto: 39, html: `
    <div class="keep sst-block">
      <div class="sst-title">Sistema de Gestión de Seguridad y Salud en el Trabajo</div>
      <p>${escapeHtml(textos.sst)}</p>
    </div>
    ` });

    bloques.push({ alto: 66, noSolo: true, html: `
    <div class="signature keep">
      <div>
        <div class="card-label block-label">Próximos pasos</div>
        <ol class="steps-list">
          ${lineasDeTexto(textos.proximosPasos).map((paso, i)=>`<li><span class="paso-n">${i + 1}.</span><span>${escapeHtml(paso)}</span></li>`).join("")}
        </ol>
        <div class="contact-box">
          <div class="meta-label">Para aceptar o resolver dudas</div>
          <div class="contact-line">${escapeHtml(textos.contactoTelefono)}</div>
          <div class="contact-line">${escapeHtml(textos.contactoEmail)}</div>
        </div>
      </div>
      <div>
        <div class="card-label block-label">Cordialmente,</div>
        <div class="sig-space">${firmaImg ? `<img class="sig-img" src="${escapeHtml(firmaImg)}" alt=""/>` : ""}</div>
        <div class="sig-name">${escapeHtml(textos.firmaNombre)}</div>
        <div class="sig-role">${escapeHtml(textos.firmaCargo)}</div>
        <div class="sig-meta">${lineasDeTexto(textos.firmaDetalle).map((l)=>escapeHtml(l)).join("<br/>")}</div>
      </div>
    </div>
    ` });

    return bloques;
  };

  // Empaqueta una secuencia de piezas fluidas y/o paginas fijas en hojas Carta.
  // Los bloques consecutivos que caben en la misma hoja se juntan (con 6mm de
  // separacion entre ellos) en vez de dejar hojas medio vacias; en el navegador
  // `repaginarHojas` vuelve a medir cada bloque para dejar el reparto exacto.
  const GAP_BLOQUES_MM = 6;
  const empaquetarSecuencia = (piezas, flujoBase) => {
    const salida = [];
    let tramoIdx = 0;
    let pendientes = [];

    const vaciarPendientes = () => {
      if (!pendientes.length) return;
      const flujoId = `${flujoBase}-${tramoIdx}`;
      tramoIdx += 1;
      const hojas = [[]];
      let ocupado = 0;

      for (const bloque of pendientes) {
        const ultima = hojas[hojas.length - 1];
        const extraGap = ultima.length ? GAP_BLOQUES_MM : 0;
        if (ultima.length && ocupado + extraGap + bloque.alto > ALTO_UTIL_CIERRE) {
          hojas.push([bloque]);
          ocupado = bloque.alto;
        } else {
          ultima.push(bloque);
          ocupado += extraGap + bloque.alto;
        }
      }

      // Evita dejar la firma sola al inicio de la ultima hoja si la anterior
      // tiene al menos dos bloques (acompaña con el bloque previo, ej. SST).
      if (hojas.length >= 2) {
        const ultimaHoja = hojas[hojas.length - 1];
        const penultimaHoja = hojas[hojas.length - 2];
        if (
          ultimaHoja.length === 1 &&
          ultimaHoja[0].noSolo &&
          penultimaHoja.length >= 2 &&
          penultimaHoja[penultimaHoja.length - 1].alto + GAP_BLOQUES_MM + ultimaHoja[0].alto <= ALTO_UTIL_CIERRE
        ) {
          ultimaHoja.unshift(penultimaHoja.pop());
        }
      }

      for (const bloquesHoja of hojas) {
        salida.push(`
          <section class="page" data-flujo="${flujoId}">
            <div class="page-inner">
              ${headerHtml}
              <div class="page-content">
                ${bloquesHoja.map((b) => `<div class="flow-block" data-rol="contenido"${b.noSolo ? ' data-no-solo="1"' : ""}${b.divisible ? ' data-divisible="1"' : ""}>${b.html}</div>`).join("\n")}
              </div>
              ${footerHtml}
            </div>
          </section>
        `);
      }
      pendientes = [];
    };

    for (const pieza of piezas) {
      if (pieza.tipo === "paginaFija") {
        vaciarPendientes();
        salida.push(pieza.html);
      } else {
        pendientes.push(pieza);
      }
    }
    vaciarPendientes();
    return salida.join("");
  };

  const renderTechnicalPage = () =>
    paginasComponentes({ c, textos, textoInicial, propuestas, hasLifelineItem, headerHtml, footerHtml });

  const technicalSheetsHtml = [
    showCatLadderAppendix ? fichaSistema(FICHA_ESCALERA_GATO) : "",
    showVerticalLifelineAppendix ? fichaSistema(FICHA_LINEA_VIDA_VERTICAL) : "",
    showVerticalSolaAppendix ? fichaSistema(FICHA_LINEA_VIDA_VERTICAL_SOLA) : "",
    showCamioneraAppendix ? fichaSistema(FICHA_LINEA_CAMIONERA) : "",
    ...materialesAnclaje.map((material) => fichaSistema(fichaPuntoAnclaje(material))),
    showTechnicalPage ? renderTechnicalPage() : "",
    showPlacaAppendix ? fichaSistema(FICHA_PLACA_IDENTIFICACION) : "",
  ].join("");

  const piezasIntro = construirBloquesIntro();
  const piezasPropuestas = propuestas.flatMap((propuesta, idx) => construirPiezasPropuesta(propuesta, idx));
  const piezasCierre = bloquesDelCierre({ includeSummary: mostrarResumenFinal }).map((b) => ({ tipo: "bloque", ...b }));

  // Si no hay fichas tecnicas de por medio (ej. cotizacion manual, obra blanca,
  // estructuras), el saludo, la tabla y el cierre fluyen juntos desde la hoja 2
  // aprovechando el espacio libre. Si hay fichas tecnicas, van justo entre el
  // saludo/definiciones y las propuestas economicas.
  const cuerpoInteriorHtml = technicalSheetsHtml.trim()
    ? `${empaquetarSecuencia(piezasIntro, "intro")}${technicalSheetsHtml}${empaquetarSecuencia([...piezasPropuestas, ...piezasCierre], "cuerpo")}`
    : empaquetarSecuencia([...piezasIntro, ...piezasPropuestas, ...piezasCierre], "cuerpo");

  // «Página N de M» en el pie de cada hoja. Se hace aqui, con el documento
  // ya armado, porque hasta este punto no se sabe cuantas hojas salen.
  const numerarHojas = (html) => {
    const MARCA = '<div class="footer-pagina" data-rol="paginacion"></div>';
    const total = html.split(MARCA).length - 1;
    let hoja = 0;
    return html.replaceAll(MARCA, () => {
      hoja += 1;
      return `<div class="footer-pagina" data-rol="paginacion">Página ${hoja} de ${total}</div>`;
    });
  };

  return `<!doctype html>
  <html>
  <head>
    <base href="${typeof window !== 'undefined' && window.location ? window.location.origin : ''}/" />
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(nombreCotizacion(c))}</title>
    <style>
      ${cssHojaImpresion()}${CSS_COTIZACION}</style>
  </head>
  <body>
    ${numerarHojas(`${coverPage}
    ${cuerpoInteriorHtml}`)}
  </body>
  </html>`;
}
