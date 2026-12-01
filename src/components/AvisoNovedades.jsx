import { useMemo, useState } from "react";
import { Icono } from "./ui";
import { useAppData } from "../context/AppDataContext";
import {
  CLAVE_AVISO_NOVEDADES,
  claveAvisoUsuario,
  guardarMarcaAviso,
  leerMarcaAviso,
  personaDestinoAvisoNovedades,
} from "../lib/avisosModulos";
import { puedeVer } from "../lib/permisos";
import { FUENTE } from "../styles/designTokens";

/**
 * Recorrido de novedades de noviembre de 2026: lo que cambio en la medicion
 * del mapa, las cotizaciones, las certificaciones, los informes, las actas y
 * Horarios. Le sale al iniciar sesion a Paola Escobar, Richard Buelvas,
 * Camila Sepúlveda y Cristian Flórez, con la misma dinamica del instructivo
 * de Comisiones.
 *
 * Cada paso tiene su modulo: a cada persona solo le salen los de lo que usa
 * (quien no entra a Cotizaciones no ve lo de la medicion).
 *
 * «Ahora no» lo oculta solo durante la sesion (vuelve a salir al volver a
 * entrar). Al terminar el recorrido -«Listo»- queda marcado como visto.
 *
 * Para la proxima tanda: cambiar CLAVE_AVISO_NOVEDADES y estos pasos.
 */

const GRAFITO = "#1d1d1f";
const ROJO = "#E0342A";
const SUAVE = "#f4f4f6";

// `modulos`: el paso sale si la persona ve alguno de ellos.
const PASOS = [
  {
    modulos: ["cotizacion"],
    icono: "ubicacion",
    seccion: "Cotizaciones · Medición",
    titulo: "Medir sobre el mapa, ahora con Google",
    lista: [
      ["ubicacion", "Foto de Google:", "al activar la medición, el mapa usa la foto satelital de Google, que acerca más que antes para marcar el borde de una cubierta."],
      ["lapiz", "Un clic por esquina:", "la línea sigue de punto a punto, con una guía que muestra los metros. Ctrl+Z deshace el último punto y Esc corta la línea."],
      ["check", "Puntos que se mueven:", "fuera de «Medir», arrastra el círculo blanco de una esquina y los metros se vuelven a medir solos."],
      ["mas", "Tramos a mano:", "con «+ Agregar tramo a mano» escribes los metros de lo que no se ve desde arriba, como una vertical o una escalera."],
    ],
    nota: "Si la foto de Google no carga, el mapa pasa solo a la foto anterior y te avisa.",
  },
  {
    modulos: ["cotizacion"],
    icono: "documento",
    seccion: "Cotizaciones · Documento",
    titulo: "Del mapa a la cotización",
    lista: [
      ["lista", "«Jalar mediciones»:", "ya no borra el detalle: agrega una línea por tramo con el nombre y el precio del catálogo, y pregunta antes."],
      ["ubicacion", "Mapa en el PDF:", "sale completo, más nítido y con el nombre y los metros de cada tramo."],
      ["descargar", "PDF de la cotización:", "pesa la mitad, sin palabras partidas en la portada y con la tabla junto al mapa cuando cabe."],
    ],
  },
  {
    modulos: ["certificaciones", "vencimientos"],
    icono: "escudo",
    seccion: "Certificaciones",
    titulo: "Certificaciones con sus fichas técnicas",
    lista: [
      ["documento", "Fichas automáticas:", "al descargar o imprimir, se agregan al final las fichas del sistema certificado: punto de anclaje, soportes, tensor, escalera…"],
      ["check", "Tú decides:", "antes de descargar se abre una lista para quitar o agregar fichas."],
      ["alerta", "Calibraciones:", "los certificados de calibración vencidos no se agregan solos y se avisan en rojo."],
      ["lapiz", "Textos corregidos:", "celular 315 288 9541, «instalados en LA CUBIERTA…» sin «la obra» de sobra y recomendaciones según el sistema."],
    ],
  },
  {
    modulos: ["informes"],
    icono: "camara",
    seccion: "Informes",
    titulo: "Informe de actividades",
    lista: [
      ["camara", "Fotos:", "salen todas, numeradas, y la etiqueta «EVIDENCIA» ya no queda tapada."],
      ["lapiz", "Firmas:", "los tres cuadros de firma quedan del mismo alto."],
      ["descargar", "PDF:", "sale en segundos y pesa mucho menos."],
    ],
  },
  {
    modulos: ["obras"],
    icono: "obra",
    seccion: "Obras",
    titulo: "Acta de entrega",
    lista: [
      ["lapiz", "Firmas:", "raya para firmar en las dos columnas, del mismo largo."],
      ["documento", "Textos:", "el título y las unidades salen parejos, con la razón social completa."],
      ["descargar", "PDF:", "más liviano para enviarlo por correo o WhatsApp."],
    ],
  },
  {
    modulos: ["horarios"],
    icono: "calendario",
    seccion: "Horarios",
    titulo: "Horarios más ágil",
    lista: [
      ["cuadricula", "Listas nuevas:", "obras, trabajadores y sugerencias se eligen en listas más limpias, con letra más pequeña en el celular."],
      ["calendario", "Cabecera en una fila:", "la fecha, los botones y Hoy / Mañana quedan arriba en un solo renglón."],
      ["enviar", "Imagen para WhatsApp:", "sale con el logo y los colores de la empresa."],
      ["menos", "Menos pasos:", "se quitó el formulario «Nuevo horario»: todo se hace directo en la planilla."],
    ],
  },
];

// Lo que se destaca en la portada del recorrido, en este orden y hasta tres.
const DESTACADOS = [
  { modulos: ["cotizacion"], icono: "ubicacion", titulo: "Medición con Google", detalle: "Foto satelital más cercana para medir cubiertas" },
  { modulos: ["certificaciones", "vencimientos"], icono: "documento", titulo: "Fichas técnicas", detalle: "Salen solas al final de cada certificación" },
  { modulos: ["horarios"], icono: "calendario", titulo: "Horarios renovado", detalle: "Listas nuevas y cabecera en una fila" },
  { modulos: null, icono: "descargar", titulo: "PDF más livianos", detalle: "Pesan hasta la mitad y salen en segundos" },
];

/** Los pasos y destacados que le tocan a esta persona, segun sus modulos. */
export function contenidoNovedades(membresia) {
  const ve = (modulos) => !modulos || modulos.some((m) => puedeVer(membresia, m));
  const pasos = PASOS.filter((p) => ve(p.modulos));
  const destacados = DESTACADOS.filter((d) => ve(d.modulos)).slice(0, 3);
  return { pasos, destacados };
}

export default function AvisoNovedades({ pausado = false, onCerrado }) {
  const { membresia, authUserEmail } = useAppData();
  const nombre = useMemo(
    () => personaDestinoAvisoNovedades(membresia, authUserEmail),
    [membresia, authUserEmail],
  );
  const { pasos, destacados } = useMemo(() => contenidoNovedades(membresia), [membresia]);
  const clave = claveAvisoUsuario(CLAVE_AVISO_NOVEDADES, membresia, authUserEmail, nombre);
  const [cerrado, setCerrado] = useState(false);
  const [paso, setPaso] = useState(0);

  const mostrar =
    !pausado &&
    Boolean(nombre) &&
    pasos.length > 0 &&
    !cerrado &&
    !leerMarcaAviso(localStorage, clave) &&
    !leerMarcaAviso(sessionStorage, clave);

  if (!mostrar) return null;

  // El paso 0 es la portada; despues, los pasos de la persona.
  const total = pasos.length;
  const actual = paso === 0 ? null : pasos[paso - 1];
  const esUltimo = paso === total;

  // `onCerrado` le avisa a la app que ya puede salir la siguiente alerta.
  const ahoraNo = () => {
    guardarMarcaAviso(sessionStorage, clave);
    setCerrado(true);
    onCerrado?.();
  };
  const listo = () => {
    guardarMarcaAviso(localStorage, clave);
    setCerrado(true);
    onCerrado?.();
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
      aria-labelledby="titulo-aviso-novedades"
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
          width: "100%", maxWidth: 640, maxHeight: "calc(100dvh - 32px)", overflowY: "auto",
          background: "var(--surface, #ffffff)", color: "var(--text-primary, #1d1d1f)",
          borderRadius: 26, border: "1px solid var(--separator, #e2e8f0)",
          boxShadow: "0 30px 80px -16px rgba(15, 23, 42, 0.45)", boxSizing: "border-box",
        }}
      >
        {/* Cabecera grafito con filete rojo, los colores de la empresa. */}
        <div
          style={{
            background: `linear-gradient(135deg, ${GRAFITO} 0%, #3a3a3c 100%)`,
            borderBottom: `3px solid ${ROJO}`,
            padding: "30px 26px 26px", color: "#ffffff", textAlign: "center", position: "relative",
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
              width: 60, height: 60, margin: "0 auto 14px", borderRadius: 18,
              background: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.24)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <Icono nombre={actual ? actual.icono : "estrella"} size={30} strokeWidth={1.9} />
          </div>
          <div
            style={{
              display: "inline-block", background: "rgba(255,255,255,0.14)", borderRadius: 999,
              padding: "4px 12px", fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase",
            }}
          >
            {actual ? `Paso ${paso} de ${total} · ${actual.seccion}` : "Novedades · noviembre de 2026"}
          </div>
          <h2
            id="titulo-aviso-novedades"
            style={{ margin: "12px 0 0", fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.22, textWrap: "balance" }}
          >
            {actual ? actual.titulo : `Hola ${nombre}, esto es lo nuevo del sistema`}
          </h2>
        </div>

        <div style={{ padding: "22px 24px 20px" }}>
          {!actual && (
            <>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: "var(--text-secondary, #475467)" }}>
                Estas semanas mejoramos varias cosas que usas a diario. En {total} paso{total === 1 ? "" : "s"} te
                mostramos lo que cambió en lo que tú usas.
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginTop: 18 }}>
                {destacados.map((item) => (
                  <div
                    key={item.titulo}
                    style={{ background: "var(--surface-subtle, #f8fafc)", border: "1px solid var(--separator, #eaecf0)", borderRadius: 14, padding: "12px 13px" }}
                  >
                    <div style={{ width: 30, height: 30, borderRadius: 9, background: SUAVE, color: GRAFITO, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
                      <Icono nombre={item.icono} size={16} />
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text-primary, #101828)" }}>{item.titulo}</div>
                    <div style={{ fontSize: 12.5, lineHeight: 1.45, color: "var(--text-tertiary, #667085)", marginTop: 3 }}>{item.detalle}</div>
                  </div>
                ))}
              </div>
            </>
          )}

          {actual && (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
              {actual.lista.map(([marca, fuerte, resto]) => (
                <li key={fuerte} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <span
                    style={{
                      flexShrink: 0, width: 34, height: 34, borderRadius: 10, background: SUAVE, color: GRAFITO,
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}
                  >
                    <Icono nombre={marca} size={17} />
                  </span>
                  <span style={{ fontSize: 14.5, lineHeight: 1.5, color: "var(--text-secondary, #475467)", paddingTop: 4 }}>
                    <strong style={{ color: "var(--text-primary, #101828)" }}>{fuerte}</strong> {resto}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {actual?.nota && (
            <div style={{ marginTop: 16, padding: "11px 14px", borderRadius: 12, background: SUAVE, color: GRAFITO, fontSize: 13, lineHeight: 1.5, fontWeight: 500 }}>
              {actual.nota}
            </div>
          )}

          {/* Indicador de progreso */}
          <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 20 }}>
            {Array.from({ length: total + 1 }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={i === 0 ? "Ir al inicio" : `Ir al paso ${i}`}
                onClick={() => setPaso(i)}
                style={{
                  width: i === paso ? 24 : 8, height: 8, padding: 0, border: "none", borderRadius: 999,
                  background: i === paso ? ROJO : "var(--separator, #d0d5dd)", cursor: "pointer", transition: "all 0.2s ease",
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
            <button type="button" onClick={paso === 0 ? ahoraNo : () => setPaso(paso - 1)} style={{ ...botonTexto, fontSize: 13.5 }}>
              {paso === 0 ? "Ahora no" : "← Atrás"}
            </button>
            <button
              type="button"
              onClick={esUltimo ? listo : () => setPaso(paso + 1)}
              style={{
                background: GRAFITO, color: "#ffffff", border: "none", borderRadius: 980,
                padding: "12px 22px", fontSize: 14.5, fontWeight: 600, cursor: "pointer",
                fontFamily: "inherit", boxShadow: "0 6px 18px rgba(29, 29, 31, 0.25)",
              }}
            >
              {esUltimo ? "Listo, gracias" : paso === 0 ? "Ver lo nuevo →" : "Siguiente →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
