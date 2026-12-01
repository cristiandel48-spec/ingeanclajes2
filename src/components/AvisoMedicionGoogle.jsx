import { useMemo, useState } from "react";
import { Icono } from "./ui";
import { useAppData } from "../context/AppDataContext";
import { claveAvisoMedicionGoogle, guardarMarcaAviso, leerMarcaAviso } from "../lib/avisosModulos";
import { today } from "../lib/format";
import { puedeVer } from "../lib/permisos";
import { FUENTE } from "../styles/designTokens";

/**
 * Alerta para Camila Sepúlveda: la medicion sobre la foto satelital de Google
 * ya funciona en las cotizaciones. Sale del 1 al 3 de diciembre de 2026, una
 * vez por dia, despues de los demas avisos (ver App.jsx).
 *
 * «Ahora no» la oculta durante la sesion; «Entendido» la quita por ese dia.
 */

const GRAFITO = "#1d1d1f";
const ROJO = "#E0342A";
const SUAVE = "#f4f4f6";

const PUNTOS = [
  ["ubicacion", "Busca la dirección:", "mientras escribes salen las direcciones de Google, como en Google Maps."],
  ["lapiz", "Un clic por cada esquina", "de la terraza; con Shift la línea queda recta."],
  ["documento", "«Jalar mediciones»", "pasa los metros al detalle, y el mapa sale en el PDF de la cotización."],
];

export default function AvisoMedicionGoogle({ pausado = false, onIrACotizaciones }) {
  const { membresia, authUserEmail } = useAppData();
  const clave = useMemo(
    () => claveAvisoMedicionGoogle(membresia, authUserEmail, today()),
    [membresia, authUserEmail],
  );
  const [cerrado, setCerrado] = useState(false);

  const mostrar =
    !pausado &&
    Boolean(clave) &&
    !cerrado &&
    !leerMarcaAviso(localStorage, clave) &&
    !leerMarcaAviso(sessionStorage, clave);

  if (!mostrar) return null;

  const puedeCotizar = puedeVer(membresia, "cotizacion");
  const ahoraNo = () => {
    guardarMarcaAviso(sessionStorage, clave);
    setCerrado(true);
  };
  const entendido = () => {
    guardarMarcaAviso(localStorage, clave);
    setCerrado(true);
  };
  const irACotizaciones = () => {
    entendido();
    onIrACotizaciones?.();
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="titulo-aviso-medicion-google"
      style={{
        position: "fixed", inset: 0, zIndex: 2400,
        background: "rgba(15, 23, 42, 0.56)",
        backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: 16, fontFamily: FUENTE,
      }}
    >
      <div
        style={{
          width: "100%", maxWidth: 520, maxHeight: "calc(100dvh - 32px)", overflowY: "auto",
          background: "var(--surface, #ffffff)", color: "var(--text-primary, #1d1d1f)",
          borderRadius: 24, border: "1px solid var(--separator, #e2e8f0)",
          boxShadow: "0 30px 80px -16px rgba(15, 23, 42, 0.45)", boxSizing: "border-box",
        }}
      >
        <div
          style={{
            background: `linear-gradient(135deg, ${GRAFITO} 0%, #3a3a3c 100%)`,
            borderBottom: `3px solid ${ROJO}`,
            padding: "28px 24px 24px", color: "#ffffff", textAlign: "center", position: "relative",
          }}
        >
          <button
            type="button"
            onClick={ahoraNo}
            aria-label="Cerrar por ahora"
            style={{
              position: "absolute", top: 14, right: 14, width: 34, height: 34,
              borderRadius: "50%", border: "none", background: "rgba(255,255,255,0.16)",
              color: "#ffffff", fontSize: 18, cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            ×
          </button>
          <div
            style={{
              width: 56, height: 56, margin: "0 auto 12px", borderRadius: 16,
              background: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.24)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <Icono nombre="ubicacion" size={28} strokeWidth={1.9} />
          </div>
          <div
            style={{
              display: "inline-block", background: ROJO, borderRadius: 999,
              padding: "4px 12px", fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase",
            }}
          >
            Ya funciona
          </div>
          <h2
            id="titulo-aviso-medicion-google"
            style={{ margin: "12px 0 0", fontSize: 23, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.22, textWrap: "balance" }}
          >
            Hola Camila, ya puedes medir con la foto de Google
          </h2>
        </div>

        <div style={{ padding: "20px 22px 18px" }}>
          <p style={{ margin: "0 0 16px", fontSize: 15, lineHeight: 1.6, color: "var(--text-secondary, #475467)" }}>
            En una cotización, toca <strong style={{ color: "var(--text-primary, #101828)" }}>«Empezar a medir»</strong>:
            el mapa usa la foto satelital de Google, que se acerca hasta el borde de la terraza.
          </p>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
            {PUNTOS.map(([icono, fuerte, resto]) => (
              <li key={fuerte} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                <span
                  style={{
                    flexShrink: 0, width: 32, height: 32, borderRadius: 10, background: SUAVE, color: GRAFITO,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                >
                  <Icono nombre={icono} size={16} />
                </span>
                <span style={{ fontSize: 14.5, lineHeight: 1.5, color: "var(--text-secondary, #475467)", paddingTop: 4 }}>
                  <strong style={{ color: "var(--text-primary, #101828)" }}>{fuerte}</strong> {resto}
                </span>
              </li>
            ))}
          </ul>

          <div
            style={{
              display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10,
              marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--separator, #e2e8f0)", flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={ahoraNo}
              style={{ background: "transparent", border: "none", color: "var(--text-tertiary, #667085)", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", padding: "8px 4px", fontSize: 13.5 }}
            >
              Ahora no
            </button>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {puedeCotizar && onIrACotizaciones && (
                <button
                  type="button"
                  onClick={irACotizaciones}
                  style={{
                    background: SUAVE, color: GRAFITO, border: "none", borderRadius: 980,
                    padding: "12px 18px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                  }}
                >
                  Ir a Cotizaciones
                </button>
              )}
              <button
                type="button"
                onClick={entendido}
                style={{
                  background: GRAFITO, color: "#ffffff", border: "none", borderRadius: 980,
                  padding: "12px 22px", fontSize: 14.5, fontWeight: 600, cursor: "pointer",
                  fontFamily: "inherit", boxShadow: "0 6px 18px rgba(29, 29, 31, 0.25)",
                }}
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
