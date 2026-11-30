import { useEffect, useMemo, useRef, useState } from "react";
import {
  aviso,
  Button,
  Callout,
  Card,
  EmptyState,
  Icono,
  Input,
  SegmentedControl,
  Sheet,
  StatusPill,
} from "../../components/ui";
import { useAccionesPantalla } from "../../context/accionesPantalla";
import { useIsMobile } from "../../hooks/useMediaQuery";
import {
  ESTADO_COMISION,
  REGLA_COMISION,
  actualizarBase,
  aprobadasSinComision,
  aprobadasSinRegistrar,
  baseDeCotizacion,
  baseDesactualizada,
  calcularComision,
  deshacerPago,
  esBeneficiario,
  marcarDescontada,
  marcarPagadas,
  mesDe,
  mesesConComisiones,
  nombreDeMes,
  ordenarComisiones,
  puedePagarComisiones,
  registrarAprobacion,
  resumirComisiones,
} from "../../lib/comisiones";
import {
  OPCIONES_INCLUIR,
  armarReporteComisiones,
  hojasExcelReporte,
  nombreReporteComisiones,
} from "../../lib/comisionesReporte";
import { avisar, confirmar } from "../../lib/dialogos";
import { downloadGeneratedFile } from "../../lib/download";
import { fmt, fmtD, today } from "../../lib/format";
import { construirXlsx, TIPO_XLSX } from "../../lib/xlsxSimple";
import { CIFRA, COLOR, ESPACIO, MONO, RADIO, TIPO } from "../../styles/designTokens";

// Comisiones de ventas.
//
// Una fila por cotizacion aprobada: cuando se aprobo, cuanto valia antes de
// IVA, cuanto es la comision y si ya se pago. Las filas nacen solas al aprobar
// una cotizacion (Cotizacion.jsx); aqui se revisan y se registran los pagos.
//
// La ven los administradores. Quien cobra la comision la ve igual, pero no
// puede marcar pagos ni corregir valores: eso lo hace otro administrador.

const TONO_ESTADO = {
  [ESTADO_COMISION.porPagar]: "aviso",
  [ESTADO_COMISION.pagada]: "exito",
  [ESTADO_COMISION.anulada]: "neutro",
  [ESTADO_COMISION.porDescontar]: "peligro",
};

const COLUMNAS = "136px minmax(0, 2.2fr) minmax(120px, 1fr) minmax(110px, 0.9fr) minmax(128px, 0.9fr) minmax(132px, auto)";

const FILTROS_ESTADO = [
  { id: "todas", label: "Todas" },
  { id: "porPagar", label: "Por pagar" },
  { id: "pagadas", label: "Pagadas" },
  { id: "caidas", label: "Ventas caídas" },
];

const pasaFiltro = (comision, filtro) => {
  if (filtro === "porPagar") return comision.estado === ESTADO_COMISION.porPagar;
  if (filtro === "pagadas") return comision.estado === ESTADO_COMISION.pagada;
  if (filtro === "caidas") {
    return comision.estado === ESTADO_COMISION.anulada || comision.estado === ESTADO_COMISION.porDescontar;
  }
  return true;
};

const porcentajeTexto = (p) => `${String(Number(p) || 0).replace(".", ",")} %`;

export default function Comisiones({ ctx, go }) {
  const {
    comisiones = [], setComisiones, cotizaciones = [], obras = [], empleados = [],
    membresia, authUserEmail, faltaTablaComisiones,
  } = ctx;
  const isMobile = useIsMobile();

  const puedePagar = puedePagarComisiones(membresia, authUserEmail);
  const esQuienCobra = esBeneficiario(membresia, authUserEmail);

  const [mes, setMes] = useState("todo");
  const [estado, setEstado] = useState("todas");
  const [pagando, setPagando] = useState(null);
  // Hoja para sumar ventas aprobadas que no entraron solas (las anteriores a
  // la fecha de inicio de la regla que se acordo reconocer).
  const [agregando, setAgregando] = useState(false);

  const meses = useMemo(() => mesesConComisiones(comisiones), [comisiones]);
  // Si el mes elegido se queda sin comisiones, se vuelve a «todo».
  const mesVigente = mes === "todo" || meses.includes(mes) ? mes : "todo";

  const delPeriodo = useMemo(
    () => ordenarComisiones(comisiones.filter((c) => mesVigente === "todo" || mesDe(c.fechaAprobacion) === mesVigente)),
    [comisiones, mesVigente],
  );
  const visibles = useMemo(() => delPeriodo.filter((c) => pasaFiltro(c, estado)), [delPeriodo, estado]);

  const total = useMemo(() => resumirComisiones(comisiones), [comisiones]);
  const periodo = useMemo(() => resumirComisiones(delPeriodo), [delPeriodo]);

  const cotizacionDe = useMemo(() => new Map(cotizaciones.map((c) => [String(c.id), c])), [cotizaciones]);
  const faltantes = useMemo(
    () => aprobadasSinComision(cotizaciones, obras, comisiones),
    [cotizaciones, obras, comisiones],
  );
  // Todas las aprobadas sin comision, de cualquier fecha: de aqui se escogen
  // a mano las ventas viejas.
  const paraAgregar = useMemo(
    () => aprobadasSinRegistrar(cotizaciones, obras, comisiones),
    [cotizaciones, obras, comisiones],
  );

  const opcionesEstado = FILTROS_ESTADO.map((f) => ({
    ...f,
    cuenta: f.id === "todas" ? undefined : delPeriodo.filter((c) => pasaFiltro(c, f.id)).length || undefined,
  }));

  // ── Acciones (solo quien puede pagar) ──────────────────────────────────────
  const abrirPago = (lista) => {
    const porPagar = lista.filter((c) => c.estado === ESTADO_COMISION.porPagar);
    if (!porPagar.length) return;
    setPagando({
      ids: porPagar.map((c) => c.id),
      total: porPagar.reduce((s, c) => s + Number(c.valor || 0), 0),
      una: porPagar.length === 1 ? porPagar[0] : null,
    });
  };

  const confirmarPago = ({ fecha, nota }) => {
    if (!pagando || !puedePagar) return;
    setComisiones((prev) => marcarPagadas(prev, pagando.ids, { fecha, nota }));
    aviso.exito(pagando.ids.length === 1 ? "Comisión marcada como pagada." : `${pagando.ids.length} comisiones marcadas como pagadas.`);
    setPagando(null);
  };

  const deshacer = async (comision) => {
    if (!puedePagar) return;
    if (!(await confirmar({
      titulo: `¿Deshacer el pago de ${fmt(comision.valor)}?`,
      mensaje: `La comisión de ${comision.cotizacionNumero || comision.cotizacionId} vuelve a quedar por pagar.`,
      textoConfirmar: "Deshacer pago",
      destructivo: false,
    }))) return;
    setComisiones((prev) => deshacerPago(prev, comision.id));
  };

  const cerrarDescuento = async (comision) => {
    if (!puedePagar) return;
    if (!(await confirmar({
      titulo: `¿Ya se descontaron ${fmt(comision.valor)}?`,
      mensaje:
        `La venta ${comision.cotizacionNumero || comision.cotizacionId} se desaprobó después de pagar su comisión.\n\n` +
        "Confirma solo si ese valor ya se le descontó de otro pago: la comisión queda anulada y deja de restar del saldo.",
      textoConfirmar: "Sí, ya se descontó",
      destructivo: false,
    }))) return;
    setComisiones((prev) => marcarDescontada(prev, comision.id, { fecha: today() }));
  };

  const actualizar = async (comision, baseNueva) => {
    if (!puedePagar) return;
    if (!(await confirmar({
      titulo: "¿Actualizar la comisión al valor de hoy?",
      mensaje:
        `La cotización ${comision.cotizacionNumero || comision.cotizacionId} cambió después de aprobarse.\n\n` +
        `• Al aprobar: ${fmt(comision.base)} → comisión ${fmt(comision.valor)}\n` +
        `• Hoy: ${fmt(baseNueva)} → comisión ${fmt(calcularComision(baseNueva, comision.porcentaje))}`,
      textoConfirmar: "Actualizar",
      destructivo: false,
    }))) return;
    setComisiones((prev) => actualizarBase(prev, comision.id, baseNueva));
  };

  const registrarFaltante = (faltante, fecha) => {
    if (!puedePagar || !fecha) return;
    setComisiones((prev) => registrarAprobacion(prev, {
      cotizacion: faltante.cotizacion,
      base: baseDeCotizacion(faltante.cotizacion),
      obraId: faltante.obraId,
      fecha,
    }));
  };

  // Ventas escogidas a mano en la hoja «Agregar ventas aprobadas». Entran con
  // la fecha que confirmo el administrador, aunque sea anterior al inicio de
  // la regla: para eso existe la hoja.
  const agregarVentas = (seleccion) => {
    if (!puedePagar || !seleccion.length) return;
    setComisiones((prev) => seleccion.reduce(
      (lista, { faltante, fecha }) => registrarAprobacion(lista, {
        cotizacion: faltante.cotizacion,
        base: baseDeCotizacion(faltante.cotizacion),
        obraId: faltante.obraId,
        fecha,
        aunqueSeaAnterior: true,
      }),
      prev,
    ));
    aviso.exito(seleccion.length === 1 ? "Venta agregada a comisiones." : `${seleccion.length} ventas agregadas a comisiones.`);
    setAgregando(false);
    setEstado("todas");
    setMes("todo");
  };

  // El boton de la barra superior paga lo pendiente de lo que se esta viendo.
  const pagarVisiblesRef = useRef(null);
  useEffect(() => {
    pagarVisiblesRef.current = () => abrirPago(visibles);
  });
  const pendientesVisibles = visibles.filter((c) => c.estado === ESTADO_COMISION.porPagar).length;
  const hayParaAgregar = paraAgregar.length > 0;
  useAccionesPantalla(
    puedePagar && (pendientesVisibles > 0 || hayParaAgregar) ? (
      <div style={{ display: "flex", alignItems: "center", gap: ESPACIO.xs }}>
        {hayParaAgregar && (
          <Button variante="secondary" tam="sm" icono="mas" onClick={() => setAgregando(true)}>
            Agregar venta
          </Button>
        )}
        {pendientesVisibles > 0 && (
          <Button variante="oscuro" tam="sm" icono="check" onClick={() => pagarVisiblesRef.current?.()}>
            {pendientesVisibles === 1 ? "Registrar pago" : `Registrar pago (${pendientesVisibles})`}
          </Button>
        )}
      </div>
    ) : null,
    [puedePagar, pendientesVisibles, hayParaAgregar],
  );

  const sinNada = comisiones.length === 0;

  return (
    <div
      style={{
        maxWidth: 1240,
        margin: "0 auto",
        width: "100%",
        boxSizing: "border-box",
        padding: isMobile ? `${ESPACIO.md}px ${ESPACIO.sm}px ${ESPACIO.xxl}px` : `${ESPACIO.lg}px ${ESPACIO.lg}px ${ESPACIO.xxxl}px`,
        display: "grid",
        // minmax(0, …): sin esto la columna crece hasta lo mas ancho que
        // tenga dentro y en el telefono el contenido se sale de la pantalla.
        gridTemplateColumns: "minmax(0, 1fr)",
        gap: ESPACIO.lg,
      }}
    >
      {faltaTablaComisiones && (
        <Callout tono="peligro" titulo="Falta crear la tabla de comisiones en la base">
          Hay que ejecutar la migración <strong>088</strong> (supabase/migrations/20261130_088_comisiones.sql) en
          el SQL Editor de Supabase. Mientras no se haga, las comisiones que aparezcan aquí no se guardan y se
          pierden al recargar.
        </Callout>
      )}

      {/* La regla, a la vista: de donde sale cada cifra de esta pantalla. */}
      <Card ajustado>
        <div style={{ display: "flex", alignItems: "center", gap: ESPACIO.md, flexWrap: "wrap" }}>
          <span
            aria-hidden="true"
            style={{
              width: 40, height: 40, borderRadius: RADIO.control, flexShrink: 0,
              background: COLOR.fill, color: COLOR.textPrimary,
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              ...TIPO.headline, ...CIFRA,
            }}
          >
            {porcentajeTexto(REGLA_COMISION.porcentaje).replace(" ", "")}
          </span>
          <div style={{ minWidth: 0, flex: "1 1 260px" }}>
            <div style={{ ...TIPO.headline, color: COLOR.textPrimary }}>
              {esQuienCobra ? "Tus comisiones de ventas" : `Comisiones de ${REGLA_COMISION.beneficiario}`}
            </div>
            <div style={{ ...TIPO.callout, color: COLOR.textSecondary, marginTop: 2 }}>
              {porcentajeTexto(REGLA_COMISION.porcentaje)} del valor antes de IVA de cada venta aprobada, desde
              el {fmtD(REGLA_COMISION.desde)}. Se causa el día en que se aprueba la cotización.
            </div>
          </div>
        </div>
      </Card>

      {esQuienCobra && !puedePagar && (
        <Callout tono="info" titulo="Solo consulta">
          Aquí ves cada venta aprobada y lo que te corresponde. Los pagos los registra otro administrador.
        </Callout>
      )}

      {/* Resumen */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
          gap: ESPACIO.md,
        }}
      >
        <Kpi
          etiqueta="Saldo por pagar"
          valor={fmt(total.saldo)}
          tono={total.saldo > 0 ? COLOR.warningText : total.saldo < 0 ? COLOR.dangerText : undefined}
          detalle={
            total.cantidadPorDescontar > 0
              ? `${fmt(total.porPagar)} por pagar − ${fmt(total.porDescontar)} por descontar`
              : total.cantidadPorPagar > 0
                ? `${total.cantidadPorPagar} ${total.cantidadPorPagar === 1 ? "venta" : "ventas"} sin pagar`
                : "Al día"
          }
        />
        <Kpi
          etiqueta="Pagado"
          valor={fmt(total.pagado)}
          detalle={total.cantidadPagadas > 0
            ? `${total.cantidadPagadas} ${total.cantidadPagadas === 1 ? "comisión pagada" : "comisiones pagadas"}`
            : "Todavía no hay pagos"}
        />
        <Kpi
          etiqueta={mesVigente === "todo" ? "Ventas aprobadas" : `Ventas de ${nombreDeMes(mesVigente).toLowerCase()}`}
          valor={fmt(periodo.baseVentas)}
          detalle={`${periodo.ventas} ${periodo.ventas === 1 ? "venta" : "ventas"} · antes de IVA`}
        />
        <Kpi
          etiqueta={mesVigente === "todo" ? "Comisión causada" : "Comisión del mes"}
          valor={fmt(periodo.porPagar + periodo.pagado)}
          detalle={`${porcentajeTexto(REGLA_COMISION.porcentaje)} de las ventas del periodo`}
        />
      </div>

      {faltantes.length > 0 && (
        <VentasSinComision
          faltantes={faltantes}
          puedePagar={puedePagar}
          onRegistrar={registrarFaltante}
        />
      )}

      {sinNada ? (
        <Card>
          <EmptyState
            icono="documento"
            titulo="Todavía no hay comisiones"
            texto={
              `Cada cotización que se apruebe desde el ${fmtD(REGLA_COMISION.desde)} aparece aquí sola, con su ${porcentajeTexto(REGLA_COMISION.porcentaje)}.` +
              (puedePagar && hayParaAgregar ? " Las ventas aprobadas antes de esa fecha se pueden agregar a mano." : "")
            }
            accion={puedePagar && hayParaAgregar ? (
              <Button variante="secondary" icono="mas" onClick={() => setAgregando(true)}>Agregar ventas aprobadas</Button>
            ) : typeof go === "function" ? (
              <Button variante="secondary" onClick={() => go("cotizacion")}>Ir a cotizaciones</Button>
            ) : undefined}
          />
        </Card>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: ESPACIO.md }}>
          <div style={{ display: "flex", alignItems: "center", gap: ESPACIO.sm, flexWrap: "wrap" }}>
            <div style={{ maxWidth: "100%", overflowX: "auto" }}>
              <SegmentedControl opciones={opcionesEstado} valor={estado} onChange={setEstado} etiqueta="Estado de la comisión" />
            </div>
            <div style={{ marginLeft: isMobile ? 0 : "auto", minWidth: 190, flex: isMobile ? "1 1 100%" : "0 0 auto" }}>
              <Input
                como="select"
                aria-label="Mes de aprobación"
                value={mesVigente}
                onChange={(e) => setMes(e.target.value)}
              >
                <option value="todo">Todos los meses</option>
                {meses.map((m) => <option key={m} value={m}>{nombreDeMes(m)}</option>)}
              </Input>
            </div>
          </div>

          {visibles.length === 0 ? (
            <Card>
              <EmptyState
                icono="buscar"
                titulo="Nada con ese filtro"
                texto="Cambia el estado o el mes para ver otras comisiones."
                accion={<Button variante="secondary" onClick={() => { setEstado("todas"); setMes("todo"); }}>Ver todas</Button>}
              />
            </Card>
          ) : (
            <div style={{ background: COLOR.surface, borderRadius: RADIO.tarjeta, border: `1px solid ${COLOR.separator}`, overflow: "hidden" }}>
              {!isMobile && (
                <div
                  style={{
                    display: "grid", gridTemplateColumns: COLUMNAS, columnGap: ESPACIO.md,
                    padding: `10px ${ESPACIO.lg}px`,
                    borderBottom: `1px solid ${COLOR.separator}`,
                    ...TIPO.eyebrow, color: COLOR.textTertiary,
                  }}
                >
                  <span>Aprobada</span>
                  <span>Venta</span>
                  <span style={{ textAlign: "right" }}>Valor antes de IVA</span>
                  <span style={{ textAlign: "right" }}>Comisión</span>
                  <span>Estado</span>
                  <span style={{ textAlign: "right" }}>{puedePagar ? "Acciones" : ""}</span>
                </div>
              )}
              {visibles.map((comision, indice) => (
                <FilaComision
                  key={comision.id}
                  comision={comision}
                  baseHoy={baseDesactualizada(comision, cotizacionDe.get(String(comision.cotizacionId)))}
                  compacta={isMobile}
                  esUltima={indice === visibles.length - 1}
                  puedePagar={puedePagar}
                  onPagar={() => abrirPago([comision])}
                  onDeshacer={() => deshacer(comision)}
                  onDescontada={() => cerrarDescuento(comision)}
                  onActualizar={(baseNueva) => actualizar(comision, baseNueva)}
                />
              ))}
              <div
                style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center", gap: ESPACIO.md, flexWrap: "wrap",
                  padding: `${ESPACIO.md}px ${ESPACIO.lg}px`,
                  borderTop: `1px solid ${COLOR.separator}`,
                  background: COLOR.fill,
                  ...TIPO.callout, color: COLOR.textSecondary,
                }}
              >
                <span>{visibles.length} {visibles.length === 1 ? "comisión" : "comisiones"} en la lista</span>
                <span style={{ ...CIFRA }}>
                  Por pagar en la lista:{" "}
                  <strong style={{ color: COLOR.textPrimary }}>{fmt(resumirComisiones(visibles).porPagar)}</strong>
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Siempre a la vista, tambien con el tablero vacio: asi se sabe desde
          el primer dia de donde sale el reporte, aunque aun no haya que pagar. */}
      <ReporteNomina
        comisiones={comisiones}
        cotizaciones={cotizaciones}
        empleados={empleados}
        meses={meses}
        compacta={isMobile}
      />

      {pagando && (
        <HojaPago
          pagando={pagando}
          porDescontar={total.porDescontar}
          onConfirmar={confirmarPago}
          onCerrar={() => setPagando(null)}
        />
      )}

      {agregando && (
        <HojaAgregarVentas
          candidatas={paraAgregar}
          onAgregar={agregarVentas}
          onCerrar={() => setAgregando(false)}
        />
      )}
    </div>
  );
}

// El documento que se le manda a nomina para que pague: quien cobra, de que
// periodo, cada venta con su cliente, lo que se hizo, la base antes de IVA,
// el porcentaje y el valor, y al final el neto a consignar. Sale en Excel
// (para que nomina sume y cruce) y en PDF (para firmar y archivar), los dos
// de los mismos datos.
//
// Lo puede sacar cualquiera que vea la pantalla: es solo lectura.
function ReporteNomina({ comisiones, cotizaciones, empleados, meses, compacta }) {
  const [incluir, setIncluir] = useState("porPagar");
  const [mes, setMes] = useState("todo");
  const [observaciones, setObservaciones] = useState("");
  // "excel" | "pdf" mientras se genera el archivo.
  const [generando, setGenerando] = useState("");

  const mesVigente = mes === "todo" || meses.includes(mes) ? mes : "todo";
  const reporte = useMemo(
    () => armarReporteComisiones({
      comisiones, cotizaciones, empleados, incluir, mes: mesVigente, observaciones, fechaEmision: today(),
    }),
    [comisiones, cotizaciones, empleados, incluir, mesVigente, observaciones],
  );
  const { totales, beneficiario } = reporte;
  const vacio = reporte.filas.length === 0;
  const soloPagadas = incluir === "pagadas";

  const descargar = async (tipo) => {
    if (vacio || generando) return;
    setGenerando(tipo);
    try {
      if (tipo === "excel") {
        const blob = await construirXlsx(hojasExcelReporte(reporte));
        downloadGeneratedFile(new File([blob], `${nombreReporteComisiones(reporte)}.xlsx`, { type: TIPO_XLSX }));
        aviso.exito("Reporte descargado en Excel.");
      } else {
        // El generador de PDF trae html2canvas y jsPDF: se carga solo aqui.
        const { generarReporteComisionesPdf } = await import("../../lib/comisionesReportePdf");
        const { blob, nombre } = await generarReporteComisionesPdf(reporte);
        downloadGeneratedFile(new File([blob], nombre, { type: "application/pdf" }));
        aviso.exito("Reporte descargado en PDF.");
      }
    } catch (error) {
      await avisar({
        titulo: tipo === "excel" ? "No se pudo generar el Excel" : "No se pudo generar el PDF",
        mensaje: error?.message || "Intenta de nuevo.",
      });
    } finally {
      setGenerando("");
    }
  };

  const cifra = (etiqueta, valor, fuerte = false) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ ...TIPO.caption, color: COLOR.textTertiary }}>{etiqueta}</div>
      <div style={{ ...(fuerte ? TIPO.title2 : TIPO.headline), ...CIFRA, color: COLOR.textPrimary }}>{valor}</div>
    </div>
  );

  return (
    <Card>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: ESPACIO.lg }}>
        <div>
          <div style={{ ...TIPO.title2, color: COLOR.textPrimary }}>Reporte para nómina</div>
          <div style={{ ...TIPO.callout, color: COLOR.textSecondary, marginTop: 2 }}>
            El documento para pedir el pago: cada venta con su cliente, lo que se hizo, la base antes de IVA,
            el porcentaje y la comisión, y al final el neto a consignar.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", gap: ESPACIO.md, flexWrap: "wrap" }}>
          <div style={{ maxWidth: "100%" }}>
            <div className="ui-label" style={{ marginBottom: 4 }}>Qué incluir</div>
            <div style={{ maxWidth: "100%", overflowX: "auto" }}>
              <SegmentedControl opciones={OPCIONES_INCLUIR} valor={incluir} onChange={setIncluir} etiqueta="Qué comisiones lleva el reporte" />
            </div>
          </div>
          <div style={{ minWidth: 190, flex: compacta ? "1 1 100%" : "0 0 auto" }}>
            <Input como="select" label="Periodo" value={mesVigente} onChange={(e) => setMes(e.target.value)}>
              <option value="todo">Todos los meses</option>
              {meses.map((m) => <option key={m} value={m}>{nombreDeMes(m)}</option>)}
            </Input>
          </div>
          <div style={{ flex: "1 1 260px", minWidth: 0 }}>
            <Input
              label="Observaciones"
              value={observaciones}
              maxLength={240}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Opcional. Ej. Pagar con la nómina de diciembre"
            />
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))",
            gap: ESPACIO.md,
            padding: ESPACIO.md,
            borderRadius: RADIO.control,
            background: COLOR.fill,
          }}
        >
          {cifra("Periodo", reporte.periodo)}
          {cifra("Ventas", String(totales.ventas))}
          {cifra("Base antes de IVA", fmt(totales.base))}
          {cifra("Comisión", fmt(totales.comision))}
          {totales.descuentos > 0 && cifra("Descuentos", `−${fmt(totales.descuentos)}`)}
          {cifra(soloPagadas ? "Total pagado" : "Neto a pagar", fmt(soloPagadas ? totales.pagado : totales.neto), true)}
        </div>

        {(!beneficiario.documento || !beneficiario.cargo) && (
          <div style={{ ...TIPO.caption, color: COLOR.textTertiary }}>
            La cédula y el cargo de {beneficiario.nombre} salen de su ficha en «Personal y empleados». Como no
            {beneficiario.documento || beneficiario.cargo ? " están completos" : " la encontré"}, en el reporte
            quedan en blanco para llenarlos a mano.
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: ESPACIO.sm, flexWrap: "wrap" }}>
          <Button
            variante="secondary"
            icono="descargar"
            disabled={vacio || Boolean(generando)}
            cargando={generando === "excel"}
            onClick={() => descargar("excel")}
          >
            Descargar Excel
          </Button>
          <Button
            variante="secondary"
            icono="descargar"
            disabled={vacio || Boolean(generando)}
            cargando={generando === "pdf"}
            onClick={() => descargar("pdf")}
          >
            Descargar PDF
          </Button>
          {vacio && (
            <span style={{ ...TIPO.callout, color: COLOR.textTertiary }}>
              {comisiones.length === 0
                ? "Todavía no hay comisiones para reportar. Los botones se activan cuando haya al menos una."
                : `No hay comisiones ${soloPagadas ? "pagadas " : incluir === "todas" ? "" : "por pagar "}en ese periodo.`}
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}

// Escoger ventas aprobadas que no tienen comision y sumarlas al tablero.
//
// Sirve sobre todo para las ventas viejas: las que se aprobaron antes de la
// fecha de inicio de la regla y se acordo reconocer. No entran solas a
// proposito; aqui un administrador marca cuales y confirma la fecha de cada
// una. El valor es el de la cotizacion antes de IVA, igual que en las demas.
function HojaAgregarVentas({ candidatas, onAgregar, onCerrar }) {
  const [busqueda, setBusqueda] = useState("");
  const [elegidas, setElegidas] = useState(() => new Set());
  const [fechas, setFechas] = useState({});

  const fechaDe = (f) => fechas[f.cotizacion.id] ?? f.fechaSugerida;
  const filtro = busqueda.trim().toLowerCase();
  const visibles = filtro
    ? candidatas.filter((f) => [f.cotizacion.numero, f.cotizacion.cliente, f.cotizacion.obra, f.obraId]
        .some((v) => String(v || "").toLowerCase().includes(filtro)))
    : candidatas;

  const alternar = (id) => setElegidas((prev) => {
    const siguiente = new Set(prev);
    if (siguiente.has(id)) siguiente.delete(id); else siguiente.add(id);
    return siguiente;
  });

  const seleccion = candidatas
    .filter((f) => elegidas.has(f.cotizacion.id))
    .map((f) => ({ faltante: f, fecha: fechaDe(f), base: baseDeCotizacion(f.cotizacion) }));
  const sinFecha = seleccion.filter((s) => !s.fecha).length;
  const totalComision = seleccion.reduce((s, x) => s + calcularComision(x.base), 0);
  const hoy = today();

  return (
    <Sheet
      abierta
      ancha
      onCerrar={onCerrar}
      titulo="Agregar ventas aprobadas"
      subtitulo="Cotizaciones aprobadas que todavía no tienen comisión"
      pie={
        <>
          <span style={{ ...TIPO.callout, ...CIFRA, color: COLOR.textSecondary, marginRight: "auto" }}>
            {seleccion.length === 0
              ? "Marca las ventas que quieres agregar"
              : `${seleccion.length} ${seleccion.length === 1 ? "venta" : "ventas"} · comisión ${fmt(totalComision)}`}
          </span>
          <Button variante="secondary" onClick={onCerrar}>Cancelar</Button>
          <Button
            variante="primary"
            disabled={seleccion.length === 0 || sinFecha > 0}
            onClick={() => onAgregar(seleccion)}
          >
            {seleccion.length > 1 ? `Agregar ${seleccion.length} ventas` : "Agregar venta"}
          </Button>
        </>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: ESPACIO.md }}>
        <Callout tono="info" titulo="Para ventas que no entraron solas">
          Desde el {fmtD(REGLA_COMISION.desde)} cada cotización aprobada entra sin hacer nada. Usa esta lista para
          las aprobadas antes de esa fecha que se acordó reconocer: quedan «Por pagar» con
          el {porcentajeTexto(REGLA_COMISION.porcentaje)} del valor antes de IVA y la fecha de aprobación que
          confirmes aquí.
        </Callout>

        {candidatas.length > 6 && (
          <Input
            type="search"
            aria-label="Buscar cotización"
            placeholder="Buscar por número, cliente u obra"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        )}

        {visibles.length === 0 ? (
          <EmptyState icono="buscar" titulo="Ninguna cotización coincide" texto="Prueba con otro número o nombre de cliente." />
        ) : (
          <div style={{ border: `1px solid ${COLOR.separator}`, borderRadius: RADIO.control, overflow: "hidden" }}>
            {visibles.map((f, indice) => {
              const id = f.cotizacion.id;
              const marcada = elegidas.has(id);
              const base = baseDeCotizacion(f.cotizacion);
              const fecha = fechaDe(f);
              return (
                <div
                  key={id}
                  style={{
                    display: "flex", alignItems: "center", gap: ESPACIO.md, flexWrap: "wrap",
                    padding: `${ESPACIO.sm + 2}px ${ESPACIO.md}px`,
                    borderTop: indice === 0 ? "none" : `1px solid ${COLOR.separator}`,
                    background: marcada ? COLOR.fill : "transparent",
                  }}
                >
                  <label style={{ display: "flex", alignItems: "center", gap: ESPACIO.md, flex: "1 1 260px", minWidth: 0, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={marcada}
                      onChange={() => alternar(id)}
                      style={{ width: 18, height: 18, flexShrink: 0, accentColor: "var(--accent)" }}
                    />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", ...TIPO.headline, color: COLOR.textPrimary, overflowWrap: "anywhere" }}>
                        <span style={{ ...TIPO.caption, fontFamily: MONO, color: COLOR.textTertiary, marginRight: 8 }}>
                          {f.cotizacion.numero || id}
                        </span>
                        {f.cotizacion.cliente || "Sin cliente"}
                      </span>
                      <span style={{ display: "block", ...TIPO.caption, ...CIFRA, color: COLOR.textTertiary, marginTop: 2, overflowWrap: "anywhere" }}>
                        {[f.cotizacion.obra, f.obraId].filter(Boolean).join(" · ")}
                        {(f.cotizacion.obra || f.obraId) ? " · " : ""}
                        {fmt(base)} antes de IVA
                      </span>
                    </span>
                  </label>
                  <div style={{ ...TIPO.headline, ...CIFRA, color: COLOR.textPrimary, textAlign: "right", minWidth: 96 }}>
                    {fmt(calcularComision(base))}
                    <div style={{ ...TIPO.caption, color: COLOR.textTertiary }}>comisión</div>
                  </div>
                  <div style={{ width: 158 }}>
                    <Input
                      type="date"
                      aria-label={`Fecha de aprobación de ${f.cotizacion.numero || id}`}
                      value={fecha || ""}
                      max={hoy}
                      onChange={(e) => setFechas((prev) => ({ ...prev, [id]: e.target.value }))}
                      error={marcada && !fecha ? "Falta la fecha" : ""}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Sheet>
  );
}

function Kpi({ etiqueta, valor, detalle, tono }) {
  return (
    <Card ajustado style={{ display: "flex", flexDirection: "column", gap: ESPACIO.xs }}>
      <span style={{ ...TIPO.footnote, color: COLOR.textTertiary }}>{etiqueta}</span>
      <div style={{ ...TIPO.title1, ...CIFRA, color: tono || COLOR.textPrimary, letterSpacing: "-0.02em" }}>{valor}</div>
      {detalle && <div style={{ ...TIPO.caption, ...CIFRA, color: COLOR.textTertiary }}>{detalle}</div>}
    </Card>
  );
}

function detalleEstado(comision) {
  if (comision.estado === ESTADO_COMISION.pagada && comision.fechaPago) return `Pagada el ${fmtD(comision.fechaPago)}`;
  if (comision.estado === ESTADO_COMISION.porDescontar) return "Se pagó y la venta se desaprobó";
  if (comision.estado === ESTADO_COMISION.anulada && comision.fechaAnulacion) return `Desde el ${fmtD(comision.fechaAnulacion)}`;
  return "";
}

function FilaComision({
  comision, baseHoy, compacta, esUltima, puedePagar,
  onPagar, onDeshacer, onDescontada, onActualizar,
}) {
  const anulada = comision.estado === ESTADO_COMISION.anulada;
  const borde = esUltima ? "none" : `1px solid ${COLOR.separator}`;
  const detalle = detalleEstado(comision);

  const venta = (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <span style={{ ...TIPO.caption, fontFamily: MONO, color: COLOR.textTertiary }}>
          {comision.cotizacionNumero || comision.cotizacionId}
        </span>
        <span style={{ ...TIPO.headline, color: COLOR.textPrimary, overflowWrap: "anywhere" }}>
          {comision.cliente || "Sin cliente"}
        </span>
      </div>
      {(comision.obra || comision.obraId) && (
        <div style={{ ...TIPO.caption, color: COLOR.textTertiary, marginTop: 2, overflowWrap: "anywhere" }}>
          {[comision.obra, comision.obraId].filter(Boolean).join(" · ")}
        </div>
      )}
    </div>
  );

  const estado = (
    <div>
      <StatusPill estado={comision.estado} tono={TONO_ESTADO[comision.estado]} />
      {detalle && <div style={{ ...TIPO.caption, color: COLOR.textTertiary, marginTop: 4 }}>{detalle}</div>}
      {comision.estado === ESTADO_COMISION.pagada && comision.notaPago && (
        <div style={{ ...TIPO.caption, color: COLOR.textTertiary, marginTop: 2, overflowWrap: "anywhere" }}>
          {comision.notaPago}
        </div>
      )}
    </div>
  );

  const acciones = puedePagar ? (
    <div style={{ display: "flex", justifyContent: compacta ? "flex-start" : "flex-end" }}>
      {comision.estado === ESTADO_COMISION.porPagar && (
        <Button variante="secondary" tam="sm" onClick={onPagar}>Marcar pagada</Button>
      )}
      {comision.estado === ESTADO_COMISION.pagada && (
        <Button variante="texto" tam="sm" onClick={onDeshacer}>Deshacer pago</Button>
      )}
      {comision.estado === ESTADO_COMISION.porDescontar && (
        <Button variante="secondary" tam="sm" onClick={onDescontada}>Ya se descontó</Button>
      )}
    </div>
  ) : null;

  const avisoCambio = baseHoy != null ? (
    <div
      style={{
        display: "flex", alignItems: "center", gap: ESPACIO.sm, flexWrap: "wrap",
        marginTop: ESPACIO.sm, padding: `6px ${ESPACIO.md}px`,
        borderRadius: RADIO.control, background: COLOR.warningBg, color: COLOR.warningText,
        ...TIPO.caption,
      }}
    >
      <Icono nombre="alerta" size={13} />
      <span style={{ ...CIFRA }}>
        La cotización cambió después de aprobarse: hoy vale {fmt(baseHoy)} antes de IVA
        (comisión {fmt(calcularComision(baseHoy, comision.porcentaje))}).
      </span>
      {puedePagar && (
        <Button variante="texto" tam="sm" onClick={() => onActualizar(baseHoy)}>Actualizar</Button>
      )}
    </div>
  ) : null;

  if (compacta) {
    return (
      <div style={{ padding: `${ESPACIO.md}px ${ESPACIO.lg}px`, borderBottom: borde, display: "grid", gap: ESPACIO.sm, opacity: anulada ? 0.6 : 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ESPACIO.sm }}>
          <span style={{ ...TIPO.caption, ...CIFRA, color: COLOR.textTertiary }}>{fmtD(comision.fechaAprobacion)}</span>
          <StatusPill estado={comision.estado} tono={TONO_ESTADO[comision.estado]} />
        </div>
        {venta}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: ESPACIO.sm }}>
          <span style={{ ...TIPO.callout, ...CIFRA, color: COLOR.textSecondary }}>
            {fmt(comision.base)} × {porcentajeTexto(comision.porcentaje)}
          </span>
          <span style={{ ...TIPO.title2, ...CIFRA, color: COLOR.textPrimary, textDecoration: anulada ? "line-through" : "none" }}>
            {fmt(comision.valor)}
          </span>
        </div>
        {detalle && <div style={{ ...TIPO.caption, color: COLOR.textTertiary }}>{detalle}</div>}
        {avisoCambio}
        {acciones}
      </div>
    );
  }

  return (
    <div style={{ padding: `${ESPACIO.md}px ${ESPACIO.lg}px`, borderBottom: borde, opacity: anulada ? 0.6 : 1 }}>
      <div style={{ display: "grid", gridTemplateColumns: COLUMNAS, columnGap: ESPACIO.md, alignItems: "center" }}>
        <span style={{ ...TIPO.callout, ...CIFRA, color: COLOR.textSecondary, whiteSpace: "nowrap" }}>{fmtD(comision.fechaAprobacion)}</span>
        {venta}
        <span style={{ ...TIPO.body, ...CIFRA, color: COLOR.textSecondary, textAlign: "right" }}>{fmt(comision.base)}</span>
        <div style={{ textAlign: "right" }}>
          <div style={{ ...TIPO.headline, ...CIFRA, color: COLOR.textPrimary, textDecoration: anulada ? "line-through" : "none" }}>
            {fmt(comision.valor)}
          </div>
          <div style={{ ...TIPO.caption, ...CIFRA, color: COLOR.textTertiary }}>{porcentajeTexto(comision.porcentaje)}</div>
        </div>
        {estado}
        {acciones || <span />}
      </div>
      {avisoCambio}
    </div>
  );
}

// Cotizaciones aprobadas que deberian tener comision y no la tienen. La fecha
// se propone (inicio de la obra) y un administrador la confirma.
function VentasSinComision({ faltantes, puedePagar, onRegistrar }) {
  const [fechas, setFechas] = useState({});
  const fechaDe = (f) => fechas[f.cotizacion.id] ?? f.fechaSugerida;

  return (
    <Callout
      tono="aviso"
      titulo={faltantes.length === 1
        ? "Hay 1 venta aprobada sin comisión registrada"
        : `Hay ${faltantes.length} ventas aprobadas sin comisión registrada`}
    >
      <div style={{ marginBottom: ESPACIO.sm }}>
        Se aprobaron sin que quedara la comisión (por ejemplo, desde un equipo con una versión vieja del programa
        abierta). {puedePagar ? "Revisa la fecha de aprobación y regístralas." : "Un administrador tiene que registrarlas."}
      </div>
      <div style={{ display: "grid", gap: ESPACIO.sm }}>
        {faltantes.map((f) => {
          const base = baseDeCotizacion(f.cotizacion);
          const fecha = fechaDe(f);
          const fueraDeRegla = Boolean(fecha) && fecha < REGLA_COMISION.desde;
          return (
            <div
              key={f.cotizacion.id}
              style={{
                display: "flex", alignItems: "center", gap: ESPACIO.md, flexWrap: "wrap",
                padding: `${ESPACIO.sm}px ${ESPACIO.md}px`,
                borderRadius: RADIO.control, background: COLOR.surface, border: `1px solid ${COLOR.separator}`,
              }}
            >
              <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                <div style={{ ...TIPO.headline, color: COLOR.textPrimary, overflowWrap: "anywhere" }}>
                  <span style={{ ...TIPO.caption, fontFamily: MONO, color: COLOR.textTertiary, marginRight: 8 }}>
                    {f.cotizacion.numero || f.cotizacion.id}
                  </span>
                  {f.cotizacion.cliente || "Sin cliente"}
                </div>
                <div style={{ ...TIPO.caption, ...CIFRA, color: COLOR.textTertiary, marginTop: 2 }}>
                  {fmt(base)} antes de IVA · comisión {fmt(calcularComision(base))}
                </div>
              </div>
              {puedePagar && (
                <>
                  <div style={{ width: 160 }}>
                    <Input
                      type="date"
                      aria-label="Fecha de aprobación"
                      value={fecha || ""}
                      onChange={(e) => setFechas((prev) => ({ ...prev, [f.cotizacion.id]: e.target.value }))}
                      error={fueraDeRegla ? `Antes del ${fmtD(REGLA_COMISION.desde)} no genera comisión` : ""}
                    />
                  </div>
                  <Button
                    variante="secondary"
                    tam="sm"
                    disabled={!fecha || fueraDeRegla}
                    onClick={() => onRegistrar(f, fecha)}
                  >
                    Registrar
                  </Button>
                </>
              )}
            </div>
          );
        })}
      </div>
    </Callout>
  );
}

function HojaPago({ pagando, porDescontar, onConfirmar, onCerrar }) {
  const [fecha, setFecha] = useState(today());
  const [nota, setNota] = useState("");
  const cantidad = pagando.ids.length;

  const enviar = (e) => {
    e?.preventDefault();
    if (!fecha) return;
    onConfirmar({ fecha, nota });
  };

  return (
    <Sheet
      abierta
      onCerrar={onCerrar}
      titulo="Registrar pago de comisión"
      subtitulo={pagando.una
        ? `${pagando.una.cotizacionNumero || pagando.una.cotizacionId} · ${pagando.una.cliente || ""}`
        : `${cantidad} comisiones por pagar`}
      pie={
        <>
          <Button variante="secondary" onClick={onCerrar}>Cancelar</Button>
          <Button variante="primary" onClick={enviar} disabled={!fecha}>
            Marcar {cantidad === 1 ? "pagada" : "pagadas"}
          </Button>
        </>
      }
    >
      <form onSubmit={enviar} style={{ display: "grid", gap: ESPACIO.lg }}>
        <div>
          <div style={{ ...TIPO.footnote, color: COLOR.textTertiary }}>Valor que se marca como pagado</div>
          <div style={{ ...TIPO.largeTitle, ...CIFRA, color: COLOR.textPrimary }}>{fmt(pagando.total)}</div>
        </div>

        {porDescontar > 0 && (
          <Callout tono="aviso" titulo={`Hay ${fmt(porDescontar)} por descontar`}>
            Son comisiones que se pagaron y cuya venta después se desaprobó. Si las vas a descontar de este
            pago, consigna {fmt(Math.max(0, pagando.total - porDescontar))} y luego marca esas filas con «Ya se
            descontó».
          </Callout>
        )}

        <Input
          type="date"
          label="Fecha del pago"
          obligatorio
          value={fecha}
          max={today()}
          onChange={(e) => setFecha(e.target.value)}
        />
        <Input
          label="Nota"
          ayuda="Opcional: cómo se pagó o el número de la transferencia."
          value={nota}
          maxLength={160}
          onChange={(e) => setNota(e.target.value)}
          placeholder="Ej. Transferencia Bancolombia, nómina de diciembre"
        />
      </form>
    </Sheet>
  );
}
