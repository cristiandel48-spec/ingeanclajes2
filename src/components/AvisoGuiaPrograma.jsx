import { useEffect, useMemo, useState } from "react";
import { Icono } from "./ui";
import { useAppData } from "../context/AppDataContext";
import {
  avisoGuiaPendiente,
  claveAvisoGuia,
  contarAvisoGuia,
  guardarMarcaAviso,
  personaDestinoAvisoGuia,
} from "../lib/avisosModulos";
import { FUENTE } from "../styles/designTokens";

/**
 * Invitacion a leer la guia del programa, para Felipe Bustamante, que es
 * nuevo. Sale al entrar, en cinco inicios de sesion, la abra o la salte: no
 * tiene «ya lo vi». Cualquiera de los dos botones la cierra solo por esa
 * sesion; lo que la quita del todo es haber salido cinco veces (ver
 * avisoGuiaPendiente en avisosModulos.js).
 *
 * La cuenta va en el navegador: en el celular y en el computador se lleva
 * por separado.
 */

const GRAFITO = "#1d1d1f";
const ROJO = "#E0342A";
const SUAVE = "#f4f4f6";

const PUNTOS = [
  ["telefono", "Cotizar solo hablando:", "le dictas el trabajo al programa y arma la cotización."],
  ["estrella", "La inteligencia artificial te ayuda", "a redactar, a medir la terraza y a no dejar nada por fuera."],
  ["lapiz", "Actas de entrega digitales:", "nada de llenar a lápiz en la obra; el cliente firma en el celular y listo."],
];

export default function AvisoGuiaPrograma({ pausado = false, onVerGuia }) {
  const { membresia, authUserEmail } = useAppData();
  const nombre = useMemo(() => personaDestinoAvisoGuia(membresia, authUserEmail), [membresia, authUserEmail]);
  const clave = useMemo(() => claveAvisoGuia(membresia, authUserEmail), [membresia, authUserEmail]);
  const [cerrado, setCerrado] = useState(false);

  const mostrar = !pausado && !cerrado && avisoGuiaPendiente(clave, localStorage, sessionStorage);

  // Se cuenta cuando de verdad sale en pantalla, no cuando espera su turno
  // detras de otro aviso.
  useEffect(() => {
    if (mostrar) contarAvisoGuia(clave, localStorage, sessionStorage);
  }, [mostrar, clave]);

  if (!mostrar) return null;

  const cerrar = () => {
    guardarMarcaAviso(sessionStorage, clave);
    setCerrado(true);
  };
  const verGuia = () => {
    cerrar();
    onVerGuia?.();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-aviso-guia"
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
            onClick={cerrar}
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
            <Icono nombre="documento" size={28} strokeWidth={1.9} />
          </div>
          <div
            style={{
              display: "inline-block", background: ROJO, borderRadius: 999,
              padding: "4px 12px", fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase",
            }}
          >
            Guía del programa
          </div>
          <h2
            id="titulo-aviso-guia"
            style={{ margin: "12px 0 0", fontSize: 23, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.22, textWrap: "balance" }}
          >
            {nombre}, mira todo lo que el programa hace por ti
          </h2>
        </div>

        <div style={{ padding: "20px 22px 18px" }}>
          <p style={{ margin: "0 0 16px", fontSize: 15, lineHeight: 1.6, color: "var(--text-secondary, #475467)" }}>
            Te preparamos una guía corta, con dibujos y paso a paso, para que le saques provecho desde el primer día.
            Por ejemplo:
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
          <p style={{ margin: "16px 0 0", fontSize: 13, lineHeight: 1.5, color: "var(--text-tertiary, #667085)" }}>
            La encuentras siempre en el menú, en «Guía del programa».
          </p>

          <div
            style={{
              display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10,
              marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--separator, #e2e8f0)", flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={cerrar}
              style={{ background: "transparent", border: "none", color: "var(--text-tertiary, #667085)", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", padding: "8px 4px", fontSize: 13.5 }}
            >
              Ahora no
            </button>
            <button
              type="button"
              onClick={verGuia}
              style={{
                background: ROJO, color: "#ffffff", border: "none", borderRadius: 980,
                padding: "12px 22px", fontSize: 14.5, fontWeight: 600, cursor: "pointer",
                fontFamily: "inherit", boxShadow: "0 6px 18px rgba(224, 52, 42, 0.28)",
              }}
            >
              Ver la guía →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
