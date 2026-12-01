import { useMemo, useState } from "react";
import { Icono } from "./ui";
import { useAppData } from "../context/AppDataContext";
import {
  CLAVE_AVISO_COMISIONES,
  claveAvisoComisionesDelDia,
  claveAvisoUsuario,
  guardarMarcaAviso,
  leerMarcaAviso,
  personaDestinoAvisoComisiones,
} from "../lib/avisosModulos";
import { REGLA_COMISION, calcularComision, esBeneficiario } from "../lib/comisiones";
import { fmt, fmtD, today } from "../lib/format";
import { puedeVer } from "../lib/permisos";
import { FUENTE } from "../styles/designTokens";

/**
 * Instructivo del modulo de Comisiones de ventas. Le sale al iniciar sesion a
 * Camila Sepúlveda y a Cristian Flórez, con la misma dinamica de los avisos
 * de Horarios e Inventario.
 *
 * El recorrido no es el mismo para los dos, porque no hacen lo mismo en el
 * modulo: a Camila -que es quien cobra- se le explica cuanto gana, como se
 * calcula y que puede consultar; a Cristian -que lo administra- como agregar
 * ventas, registrar pagos y sacar el reporte para nomina.
 *
 * Las cifras (porcentaje, fecha de inicio) se leen de la regla en
 * lib/comisiones.js: si la regla cambia, el instructivo no queda diciendo
 * otra cosa.
 *
 * «Ahora no» lo oculta solo durante la sesion actual (vuelve a salir al volver
 * a entrar). Al terminar el recorrido -«Ir a Comisiones ahora» o «Ya lo vi»-
 * queda marcado como visto en este navegador.
 *
 * En los dias de DIAS_REPETIR_AVISO_COMISIONES vuelve a salir una vez por
 * dia, aunque ya se hubiera marcado como visto.
 */

const COLOR_MODULO = "#0E7C86";
const COLOR_SUAVE = "#E4F4F5";
const COLOR_TEXTO_NOTA = "#0B5F67";

const porcentaje = `${String(REGLA_COMISION.porcentaje).replace(".", ",")} %`;
const desde = fmtD(REGLA_COMISION.desde);
// El ejemplo que se usa en todo el recorrido: una venta redonda.
const EJEMPLO_BASE = 10000000;
const ejemplo = `${fmt(EJEMPLO_BASE)} antes de IVA dejan ${fmt(calcularComision(EJEMPLO_BASE))} de comisión`;

const comoSeCalcula = [
  ["documento", "Sobre el valor antes de IVA:", `el IVA no cuenta. Una venta de ${ejemplo}.`],
  ["check", "Todas las cotizaciones aprobadas:", "cuentan sin importar quién las elaboró."],
  ["calendario", "El día de la aprobación:", `la comisión nace sola al aprobar la cotización, desde el ${desde}.`],
  ["alerta", "Si la venta se cae:", "al desaprobar la cotización, la comisión se anula. Si ya se había pagado, queda «Por descontar» del siguiente pago."],
];

// Para quien cobra la comision.
const PASOS_QUIEN_COBRA = [
  {
    cifra: porcentaje.replace(" ", ""),
    etiqueta: "Nuevo · Comisiones de ventas",
    titulo: (nombre) => `Hola ${nombre}, ya puedes ver tus comisiones por ventas`,
    texto:
      `Desde el ${desde} cada cotización que se apruebe te genera una comisión del ${porcentaje}. ` +
      "Quedó un módulo nuevo donde ves cada venta, lo que te corresponde y lo que ya se te pagó. Este recorrido te explica cómo funciona.",
    destacados: [
      { icono: "estrella", titulo: `${porcentaje} por venta`, detalle: "Sobre el valor antes de IVA de cada cotización aprobada" },
      { icono: "check", titulo: "Se registra sola", detalle: "Aparece al aprobar la cotización, sin hacer nada más" },
      { icono: "descargar", titulo: "Reporte en Excel y PDF", detalle: "El documento que se envía a nómina" },
    ],
  },
  {
    icono: "documento",
    etiqueta: "Paso 1 de 3 · Cómo se calcula",
    titulo: () => "De dónde sale cada comisión",
    lista: comoSeCalcula,
  },
  {
    icono: "ojo",
    etiqueta: "Paso 2 de 3 · Qué ves en el módulo",
    titulo: () => "Todo lo tuyo, a la vista",
    lista: [
      ["cuadricula", "El resumen arriba:", "saldo por pagar, lo que ya se te pagó, las ventas aprobadas y la comisión causada."],
      ["lista", "Cada venta en su renglón:", "fecha de aprobación, cliente, valor antes de IVA, tu comisión y si está «Por pagar» o «Pagada»."],
      ["descargar", "Reporte para nómina:", "al final de la pantalla lo descargas en Excel o en PDF, por mes o completo."],
      ["candado", "Es solo consulta:", "los pagos los registra otro administrador; tú no los puedes marcar ni cambiar valores."],
    ],
  },
  {
    icono: "check",
    etiqueta: "Paso 3 de 3 · Dónde está",
    titulo: () => "Entra y revísalo cuando quieras",
    lista: [
      ["1", "Abre «Comisiones de ventas»", "en el menú izquierdo, justo debajo de «Cotizaciones»."],
      ["2", "Aprueba tus cotizaciones como siempre:", "la comisión aparece sola en el módulo, con la fecha de ese día."],
      ["3", "Baja a «Reporte para nómina»", "y descarga el PDF o el Excel cuando lo necesites."],
    ],
    nota: `Hoy lo vas a ver vacío: empieza a llenarse con la primera cotización que se apruebe desde el ${desde}.`,
  },
];

// Para quien administra el modulo.
const PASOS_QUIEN_ADMINISTRA = [
  {
    cifra: porcentaje.replace(" ", ""),
    etiqueta: "Nuevo · Comisiones de ventas",
    titulo: (nombre) => `Hola ${nombre}, ya está listo el módulo de Comisiones por ventas`,
    texto:
      `Desde el ${desde} a ${REGLA_COMISION.beneficiario} se le reconoce el ${porcentaje} de cada venta aprobada. ` +
      "El módulo lleva la cuenta solo: registra cada comisión al aprobar la cotización, controla lo pagado y saca el reporte para nómina.",
    destacados: [
      { icono: "check", titulo: "Se registra sola", detalle: "Al aprobar la cotización, sin digitar nada" },
      { icono: "guardar", titulo: "Control de pagos", detalle: "Qué se debe, qué se pagó y qué hay que descontar" },
      { icono: "descargar", titulo: "Reporte para nómina", detalle: "En Excel y en PDF, con el neto a pagar" },
    ],
  },
  {
    icono: "documento",
    etiqueta: "Paso 1 de 3 · Cómo se calcula",
    titulo: () => "La regla, en cuatro puntos",
    lista: comoSeCalcula,
  },
  {
    icono: "guardar",
    etiqueta: "Paso 2 de 3 · Lo que haces tú",
    titulo: () => "Agregar ventas, registrar pagos y sacar el reporte",
    lista: [
      ["mas", "«Agregar venta»:", `para sumar cotizaciones aprobadas antes del ${desde} que se acordó reconocer. Las marcas, confirmas la fecha y entran por pagar.`],
      ["check", "«Registrar pago»:", "marca como pagada una comisión o todas las pendientes, con la fecha y una nota. Se puede deshacer."],
      ["alerta", "«Por descontar»:", "si una venta ya pagada se desaprueba, queda a la vista y resta del saldo hasta que la marques como descontada."],
      ["descargar", "«Reporte para nómina»:", "al final de la pantalla, en Excel o PDF: cliente, lo que se hizo, base antes de IVA, porcentaje, comisión y neto a pagar."],
    ],
  },
  {
    icono: "check",
    etiqueta: "Paso 3 de 3 · Empieza hoy mismo",
    titulo: () => "Entra y deja el tablero al día",
    lista: [
      ["1", "Abre «Comisiones de ventas»", "en el menú izquierdo, justo debajo de «Cotizaciones»."],
      ["2", "Toca «Agregar venta»", "si hay cotizaciones viejas que deban comisionar, y agrégalas."],
      ["3", "Cada mes, registra el pago", "y descarga el reporte para enviarlo a nómina."],
    ],
    nota: `${REGLA_COMISION.beneficiario} ve el mismo tablero, pero solo para consultar: no puede marcar pagos ni cambiar valores.`,
  },
];

export default function AvisoModuloComisiones({ onIrAComisiones, onCerrado, pausado = false }) {
  const { membresia, authUserEmail } = useAppData();
  const nombre = useMemo(
    () => personaDestinoAvisoComisiones(membresia, authUserEmail),
    [membresia, authUserEmail],
  );
  const tieneAcceso = puedeVer(membresia, "comisiones");
  const pasos = esBeneficiario(membresia, authUserEmail) ? PASOS_QUIEN_COBRA : PASOS_QUIEN_ADMINISTRA;

  // La marca permanente y la del dia: son la misma salvo en los dias en que
  // se pidio repetir el aviso, cuando la del dia es la que decide.
  const claveBase = claveAvisoUsuario(CLAVE_AVISO_COMISIONES, membresia, authUserEmail, nombre);
  const clave = claveAvisoComisionesDelDia(claveBase, today());
  const [cerrado, setCerrado] = useState(false);
  const [paso, setPaso] = useState(0);

  const mostrar =
    !pausado &&
    Boolean(nombre) &&
    tieneAcceso &&
    !cerrado &&
    !leerMarcaAviso(localStorage, clave) &&
    !leerMarcaAviso(sessionStorage, clave);

  if (!mostrar) return null;

  const actual = pasos[paso];
  const esUltimo = paso === pasos.length - 1;

  // `onCerrado` le avisa a la app que ya puede salir el siguiente aviso.
  const ahoraNo = () => {
    guardarMarcaAviso(sessionStorage, clave);
    setCerrado(true);
    onCerrado?.();
  };
  // Se guardan las dos marcas: la del dia, para que no vuelva a salir hoy, y
  // la permanente, para que tampoco salga cuando pasen los dias de repeticion.
  const marcarVisto = () => {
    guardarMarcaAviso(localStorage, clave);
    guardarMarcaAviso(localStorage, claveBase);
  };
  const noMostrarMas = () => {
    marcarVisto();
    setCerrado(true);
    onCerrado?.();
  };
  const irAComisiones = () => {
    marcarVisto();
    setCerrado(true);
    onCerrado?.();
    onIrAComisiones?.();
  };

  const botonTexto = {
    background: "transparent",
    border: "none",
    color: "var(--text-tertiary, #667085)",
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
    padding: "8px 4px",
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-aviso-comisiones"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 2400,
        background: "rgba(15, 23, 42, 0.56)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        fontFamily: FUENTE,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 640,
          maxHeight: "calc(100dvh - 32px)",
          overflowY: "auto",
          background: "var(--surface, #ffffff)",
          color: "var(--text-primary, #1d1d1f)",
          borderRadius: 26,
          border: "1px solid var(--separator, #e2e8f0)",
          boxShadow: "0 30px 80px -16px rgba(15, 23, 42, 0.45)",
          boxSizing: "border-box",
        }}
      >
        {/* Cabecera en el color del icono de Comisiones en el menu. */}
        <div
          style={{
            background: `linear-gradient(135deg, ${COLOR_MODULO} 0%, #0F766E 55%, #1D4ED8 100%)`,
            padding: "30px 26px 26px",
            color: "#ffffff",
            textAlign: "center",
            position: "relative",
          }}
        >
          <button
            type="button"
            onClick={ahoraNo}
            aria-label="Cerrar por ahora"
            style={{
              position: "absolute", top: 14, right: 14, width: 34, height: 34,
              borderRadius: "50%", border: "none", background: "rgba(255,255,255,0.2)",
              color: "#ffffff", fontSize: 18, cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            ×
          </button>

          <div
            style={{
              width: 60, height: 60, margin: "0 auto 14px", borderRadius: 18,
              background: "rgba(255,255,255,0.18)", border: "1px solid rgba(255,255,255,0.28)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 21, fontWeight: 800, letterSpacing: "-0.02em",
            }}
          >
            {actual.cifra || <Icono nombre={actual.icono} size={30} strokeWidth={1.9} />}
          </div>

          <div
            style={{
              display: "inline-block", background: "rgba(255,255,255,0.18)", borderRadius: 999,
              padding: "4px 12px", fontSize: 11, fontWeight: 700,
              letterSpacing: "0.06em", textTransform: "uppercase",
            }}
          >
            {actual.etiqueta}
          </div>

          <h2
            id="titulo-aviso-comisiones"
            style={{
              margin: "12px 0 0", fontSize: 24, fontWeight: 700,
              letterSpacing: "-0.02em", lineHeight: 1.22, textWrap: "balance",
            }}
          >
            {actual.titulo(nombre)}
          </h2>
        </div>

        <div style={{ padding: "22px 24px 20px" }}>
          {actual.texto && (
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: "var(--text-secondary, #475467)" }}>
              {actual.texto}
            </p>
          )}

          {actual.destacados && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginTop: 18 }}>
              {actual.destacados.map((item) => (
                <div
                  key={item.titulo}
                  style={{
                    background: "var(--surface-subtle, #f8fafc)",
                    border: "1px solid var(--separator, #eaecf0)",
                    borderRadius: 14,
                    padding: "12px 13px",
                  }}
                >
                  <div
                    style={{
                      width: 30, height: 30, borderRadius: 9, background: COLOR_SUAVE, color: COLOR_MODULO,
                      display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 8,
                    }}
                  >
                    <Icono nombre={item.icono} size={16} />
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text-primary, #101828)" }}>
                    {item.titulo}
                  </div>
                  <div style={{ fontSize: 12.5, lineHeight: 1.45, color: "var(--text-tertiary, #667085)", marginTop: 3 }}>
                    {item.detalle}
                  </div>
                </div>
              ))}
            </div>
          )}

          {actual.lista && (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
              {actual.lista.map(([marca, fuerte, resto]) => {
                const esNumero = /^[0-9]+$/.test(marca);
                return (
                  <li key={fuerte} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <span
                      style={{
                        flexShrink: 0, width: 34, height: 34, borderRadius: 10,
                        background: COLOR_SUAVE, color: COLOR_MODULO, fontWeight: 700, fontSize: 14,
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}
                    >
                      {esNumero ? marca : <Icono nombre={marca} size={17} />}
                    </span>
                    <span style={{ fontSize: 14.5, lineHeight: 1.5, color: "var(--text-secondary, #475467)", paddingTop: 4 }}>
                      <strong style={{ color: "var(--text-primary, #101828)" }}>{fuerte}</strong> {resto}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {actual.nota && (
            <div
              style={{
                marginTop: 16, padding: "11px 14px", borderRadius: 12,
                background: COLOR_SUAVE, color: COLOR_TEXTO_NOTA,
                fontSize: 13, lineHeight: 1.5, fontWeight: 500,
              }}
            >
              {actual.nota}
            </div>
          )}

          {/* Indicador de progreso */}
          <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 20 }}>
            {pasos.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Ir al paso ${i + 1}`}
                onClick={() => setPaso(i)}
                style={{
                  width: i === paso ? 24 : 8, height: 8, padding: 0, border: "none", borderRadius: 999,
                  background: i === paso ? COLOR_MODULO : "var(--separator, #d0d5dd)",
                  cursor: "pointer", transition: "all 0.2s ease",
                }}
              />
            ))}
          </div>

          <div
            style={{
              display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10,
              marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--separator, #e2e8f0)", flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <button
                type="button"
                onClick={paso === 0 ? ahoraNo : () => setPaso(paso - 1)}
                style={{ ...botonTexto, fontSize: 13.5 }}
              >
                {paso === 0 ? "Ahora no" : "← Atrás"}
              </button>
              {esUltimo && (
                <button type="button" onClick={noMostrarMas} style={{ ...botonTexto, fontSize: 13, fontWeight: 500 }}>
                  Ya lo vi
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={esUltimo ? irAComisiones : () => setPaso(paso + 1)}
              style={{
                background: COLOR_MODULO, color: "#ffffff", border: "none", borderRadius: 980,
                padding: "12px 22px", fontSize: 14.5, fontWeight: 600, cursor: "pointer",
                fontFamily: "inherit", boxShadow: "0 6px 18px rgba(14, 124, 134, 0.28)",
              }}
            >
              {esUltimo ? "Ir a Comisiones ahora →" : paso === 0 ? "Ver cómo funciona →" : "Siguiente →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
