import { useEffect, useRef, useState } from "react";
import { FUENTE } from "../../styles/designTokens";
import { abrirAcuerdo, firmarAcuerdo, imagenDeFirma } from "../../lib/firmaAcuerdo";
import { fechaHoraCo } from "../../lib/constanciaRecibido";
import RecuadroFirma from "./RecuadroFirma";

// Página donde cada parte lee y firma el acuerdo de licencia de uso del
// software (?acuerdo=<token>). Sin cuenta: el enlace es personal.
//
// Sirve igual en el celular y en el computador: se lee el acuerdo completo,
// se escribe nombre, cédula y correo, y se firma en el recuadro con el dedo
// o con el ratón. No se pide fotografía: es un dato sensible y no hace falta.
//
// No lleva el nombre ni el logo de la empresa: el acuerdo es entre la empresa
// y el desarrollador, y la página no es de ninguna de las dos partes.

const C = { tinta: "#1d1d1f", gris: "#6e6e73", linea: "#d2d2d7", suave: "#e8e8ed", fondo: "#f5f5f7", ok: "#1f7a3d", error: "#b3261e" };
const tarjeta = { background: "#ffffff", border: `1px solid ${C.suave}`, borderRadius: 14, padding: 18, marginBottom: 14 };
const rotulo = { display: "block", fontSize: 12, fontWeight: 600, color: C.gris, marginBottom: 5 };
const campo = {
  width: "100%", boxSizing: "border-box", border: `1px solid ${C.linea}`, borderRadius: 10,
  padding: "11px 12px", fontSize: 16, fontFamily: "inherit", color: C.tinta, background: "#ffffff",
};
const botonPrincipal = (activo = true) => ({
  width: "100%", border: 0, borderRadius: 10, padding: "13px 16px", fontSize: 15, fontWeight: 700,
  fontFamily: "inherit", cursor: activo ? "pointer" : "default", background: activo ? C.tinta : "#c7c7cc", color: "#ffffff",
});
const botonSecundario = {
  width: "100%", border: `1px solid ${C.linea}`, borderRadius: 10, padding: "12px 16px", fontSize: 14, fontWeight: 600,
  fontFamily: "inherit", cursor: "pointer", background: "#ffffff", color: C.tinta, boxSizing: "border-box",
};
const casilla = { display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, lineHeight: 1.5, cursor: "pointer" };

const NOMBRE_ROL = { titular: "EL TITULAR", empresa: "LA EMPRESA" };

function Aviso({ tono = "error", children }) {
  const color = tono === "ok" ? C.ok : tono === "nota" ? C.gris : C.error;
  return (
    <div role={tono === "error" ? "alert" : "status"} style={{ border: `1px solid ${color}33`, background: `${color}0d`, color, borderRadius: 10, padding: "10px 12px", fontSize: 13.5, lineHeight: 1.5, marginBottom: 12 }}>
      {children}
    </div>
  );
}

function TextoAcuerdo({ acuerdo }) {
  return (
    <div className="acuerdo-texto" style={{ fontSize: 14, lineHeight: 1.65 }}>
      <h1 style={{ fontSize: 16, lineHeight: 1.4, textAlign: "center", margin: "0 0 16px" }}>{acuerdo.titulo}</h1>
      {acuerdo.secciones.map((s) => (
        <section key={s.titulo}>
          <h2 style={{ fontSize: 13.5, margin: "18px 0 6px" }}>{s.titulo}</h2>
          {s.parrafos.map((p, i) => <p key={i} style={{ margin: "0 0 9px" }}>{p}</p>)}
        </section>
      ))}
    </div>
  );
}

function Constancia({ firmas, sha256 }) {
  return (
    <div style={{ fontSize: 13.5, lineHeight: 1.6 }}>
      <h2 style={{ fontSize: 13.5, margin: "0 0 8px" }}>CONSTANCIA DE FIRMA ELECTRÓNICA</h2>
      {["titular", "empresa"].map((rol) => {
        const f = firmas?.[rol];
        return (
          <div key={rol} style={{ borderTop: `1px solid ${C.suave}`, padding: "10px 0" }}>
            <strong>{NOMBRE_ROL[rol]}</strong>
            {f ? (
              <>
                <div>{f.nombre} · C.C. {f.documento}</div>
                <div style={{ color: C.gris }}>Firmó el {fechaHoraCo(f.firmadoEn)}{f.ip ? ` · IP ${f.ip}` : ""}</div>
                {f.firmaImagen && <img src={f.firmaImagen} alt={`Firma de ${f.nombre}`} style={{ display: "block", maxWidth: 240, maxHeight: 90, marginTop: 6 }} />}
              </>
            ) : <div style={{ color: C.gris }}>Pendiente de firma.</div>}
          </div>
        );
      })}
      <div style={{ fontSize: 11.5, color: C.gris, wordBreak: "break-all", borderTop: `1px solid ${C.suave}`, paddingTop: 8 }}>
        Huella SHA-256 del texto: {sha256}
      </div>
    </div>
  );
}

// Solo en desarrollo: ?acuerdo=demo muestra la página con el texto armado en
// el propio equipo, sin datos reales y sin guardar nada.
async function abrirDemo() {
  const { armarAcuerdo, DECLARACION_FIRMA } = await import("../../../supabase/functions/firma-acuerdo/acuerdo.ts");
  const acuerdo = armarAcuerdo({
    titularNombre: "NOMBRE DEL DESARROLLADOR", titularCedula: "0.000.000", titularDomicilio: "Medellín", titularCorreo: "titular@ejemplo.com",
    empresaRazonSocial: "EMPRESA DE EJEMPLO S.A.S.", empresaNit: "900.000.000-0", empresaDomicilio: "Envigado, Antioquia",
    representanteNombre: "NOMBRE DE LA REPRESENTANTE", representanteCedula: "0.000.000", fechaInicioUso: "el 1 de enero de 2026",
  });
  return {
    rol: "empresa", acuerdo, sha256: "demo", incompleto: false, esperaTitular: false,
    firmas: { titular: { nombre: "NOMBRE DEL DESARROLLADOR", documento: "0000000", firmadoEn: new Date().toISOString(), ip: "127.0.0.1", firmaImagen: null }, empresa: null },
    declaraciones: { firma: DECLARACION_FIRMA },
  };
}

export default function FirmaAcuerdoPublica() {
  const token = new URLSearchParams(window.location.search).get("acuerdo") || "";
  const esDemo = import.meta.env.DEV && token === "demo";
  const [carga, setCarga] = useState({ estado: "cargando" });
  const [datos, setDatos] = useState({ nombre: "", documento: "", correo: "" });
  const [firmaImagen, setFirmaImagen] = useState("");
  const [firmaSubida, setFirmaSubida] = useState(false);
  const [acepta, setAcepta] = useState(false);
  const [leido, setLeido] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState("");
  const [resultado, setResultado] = useState(null);
  const finTexto = useRef(null);

  const cargar = () => (esDemo ? abrirDemo() : abrirAcuerdo(token))
    .then((r) => setCarga({ estado: "listo", ...r }))
    .catch((e) => setCarga({ estado: "error", mensaje: e.message }));

  useEffect(() => { cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // El formulario se habilita cuando el final del acuerdo pasa por la
  // pantalla: se firma lo que se tuvo delante completo.
  useEffect(() => {
    if (carga.estado !== "listo" || !finTexto.current || typeof IntersectionObserver === "undefined") return undefined;
    const ojo = new IntersectionObserver((entradas) => { if (entradas.some((e) => e.isIntersecting)) setLeido(true); });
    ojo.observe(finTexto.current);
    return () => ojo.disconnect();
  }, [carga.estado]);

  const cambiar = (k) => (e) => setDatos((d) => ({ ...d, [k]: e.target.value }));

  const alSubirFirma = async (e) => {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setFallo("");
    try {
      setFirmaImagen(await imagenDeFirma(archivo));
      setFirmaSubida(true);
    } catch (err) {
      setFallo(err.message);
    }
  };

  const yaFirmo =carga.estado === "listo" && Boolean(carga.firmas?.[carga.rol]);
  const puedeFirmar = carga.estado === "listo" && !yaFirmo && !carga.incompleto && !carga.esperaTitular;

  const faltante = !leido ? "Lea el acuerdo hasta el final antes de firmar."
    : datos.nombre.trim().length < 5 ? "Escriba su nombre completo."
    : datos.documento.replace(/\D/g, "").length < 5 ? "Escriba su número de cédula."
    : !carga.correoFijo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(datos.correo.trim()) ? "Escriba su correo: ahí le llega su copia."
    : !firmaImagen ? "Dibuje su firma en el recuadro o suba una imagen de ella."
    : !acepta ? "Marque la casilla de aceptación del acuerdo."
    : "";

  const firmar = async () => {
    if (faltante) { setFallo(faltante); return; }
    setFallo("");
    setOcupado(true);
    try {
      const r = esDemo
        ? { firmadoEn: new Date().toISOString(), completo: true, avisoEnviado: true, copiaEnviada: true }
        : await firmarAcuerdo(token, { ...datos, firmaImagen, acepta, sha256: carga.sha256 });
      setResultado(r);
      if (!esDemo) await cargar();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setFallo(e.message);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: C.fondo, fontFamily: FUENTE, color: C.tinta, padding: "22px 16px 48px", boxSizing: "border-box" }}>
      <style>{"@media print { .no-imprimir { display: none !important; } body { background: #fff !important; } }"}</style>
      <div style={{ maxWidth: 640, margin: "0 auto" }}>
        <div className="no-imprimir" style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 16, fontWeight: 800 }}>Firma electrónica de acuerdo</div>
          <div style={{ fontSize: 12.5, color: C.gris }}>Licencia y condiciones de uso de software</div>
        </div>

        {carga.estado === "cargando" && <div style={tarjeta}>Abriendo el acuerdo…</div>}

        {carga.estado === "error" && (
          <div style={tarjeta}>
            <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>No se pudo abrir el enlace</div>
            <div style={{ fontSize: 14, color: C.gris, lineHeight: 1.5 }}>{carga.mensaje}</div>
          </div>
        )}

        {carga.estado === "listo" && (
          <>
            {(yaFirmo || resultado) && (
              <div className="no-imprimir" style={tarjeta}>
                <Aviso tono="ok">
                  <strong>Su firma quedó registrada.</strong>{" "}
                  {carga.firmas?.titular && carga.firmas?.empresa ? "El acuerdo está firmado por ambas partes." : "Falta la firma de la otra parte."}
                </Aviso>
                {resultado?.copiaEnviada === false && <Aviso>No se pudo enviar la copia a su correo. Guárdela desde aquí con el botón de abajo.</Aviso>}
                <button type="button" onClick={() => window.print()} style={botonSecundario}>Imprimir o guardar en PDF</button>
              </div>
            )}

            {!yaFirmo && (
              <div className="no-imprimir" style={tarjeta}>
                <div style={{ fontSize: 14, lineHeight: 1.55 }}>
                  Usted firma como <strong>{NOMBRE_ROL[carga.rol]}</strong>. Lea el documento completo y sin afán. Firmarlo es
                  voluntario: puede consultarlo antes con un abogado o con quien quiera, y volver a este enlace cuando lo decida.
                </div>
              </div>
            )}

            <div style={tarjeta}>
              <TextoAcuerdo acuerdo={carga.acuerdo} />
              <div ref={finTexto} style={{ height: 1 }} />
              <div style={{ marginTop: 18 }}><Constancia firmas={carga.firmas} sha256={carga.sha256} /></div>
            </div>

            {!yaFirmo && carga.incompleto && (
              <div style={tarjeta}><Aviso>El acuerdo todavía tiene datos por completar («[POR COMPLETAR]»). No se puede firmar hasta que estén todos.</Aviso></div>
            )}
            {!yaFirmo && !carga.incompleto && carga.esperaTitular && (
              <div style={tarjeta}><Aviso tono="nota">El titular del software aún no ha firmado. Cuando lo haga, podrá firmar usted desde este mismo enlace.</Aviso></div>
            )}

            {puedeFirmar && (
              <div className="no-imprimir" style={tarjeta}>
                <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Firmar el acuerdo</div>
                {!leido && <Aviso tono="nota">Baje hasta el final del acuerdo para habilitar la firma.</Aviso>}

                <div style={{ display: "grid", gap: 12 }}>
                  <label><span style={rotulo}>Nombre completo, como aparece en su cédula *</span>
                    <input style={campo} value={datos.nombre} onChange={cambiar("nombre")} autoComplete="name" maxLength={120} />
                  </label>
                  <label><span style={rotulo}>Número de cédula *</span>
                    <input style={campo} value={datos.documento} onChange={cambiar("documento")} inputMode="numeric" maxLength={20} />
                  </label>
                  {/* El correo de la empresa es fijo: el de ingreso de su
                      representante. Se muestra para que sepa a dónde llega
                      su copia, pero no se puede cambiar. */}
                  {carga.correoFijo ? (
                    <div>
                      <span style={rotulo}>Correo para su copia y las notificaciones</span>
                      <div style={{ ...campo, background: C.fondo, color: C.gris, wordBreak: "break-all" }}>{carga.correoFijo}</div>
                    </div>
                  ) : (
                    <label><span style={rotulo}>Correo electrónico (para su copia y las notificaciones) *</span>
                      <input style={campo} type="email" value={datos.correo} onChange={cambiar("correo")} autoComplete="email" maxLength={254} />
                    </label>
                  )}

                  <div>
                    <span style={rotulo}>Firma *</span>
                    {/* Dos formas: dibujarla aquí, o subir la imagen de la
                        firma hecha en papel (escaneada o en foto). */}
                    {firmaSubida ? (
                      <div style={{ border: `1px solid ${C.linea}`, borderRadius: 10, background: "#ffffff", padding: 12, textAlign: "center" }}>
                        <img src={firmaImagen} alt="Su firma" style={{ maxWidth: "100%", maxHeight: 170 }} />
                      </div>
                    ) : (
                      <RecuadroFirma onCambio={setFirmaImagen} />
                    )}
                    {firmaSubida ? (
                      <button type="button" onClick={() => { setFirmaSubida(false); setFirmaImagen(""); }} style={{ ...botonSecundario, marginTop: 8 }}>
                        Quitar la imagen y firmar en pantalla
                      </button>
                    ) : (
                      <label style={{ ...botonSecundario, display: "block", textAlign: "center", marginTop: 4 }}>
                        O subir una imagen de mi firma
                        <input type="file" accept="image/*" onChange={alSubirFirma} style={{ display: "none" }} />
                      </label>
                    )}
                  </div>

                  <label style={casilla}>
                    <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} style={{ width: 20, height: 20, marginTop: 1, flexShrink: 0 }} />
                    <span>{carga.declaraciones.firma}</span>
                  </label>
                </div>

                <div style={{ borderTop: `1px solid ${C.suave}`, margin: "18px 0 14px" }} />
                {fallo && <Aviso>{fallo}</Aviso>}
                <button type="button" onClick={firmar} disabled={ocupado} style={botonPrincipal(!ocupado)}>
                  {ocupado ? "Firmando…" : "Firmar el acuerdo"}
                </button>
              </div>
            )}
          </>
        )}

        <div className="no-imprimir" style={{ textAlign: "center", fontSize: 11.5, color: C.gris, lineHeight: 1.6, padding: "0 8px" }}>
          Firma electrónica en los términos de la Ley 527 de 1999 y el Decreto 2364 de 2012.<br />
          Se registran la fecha y hora, la dirección IP y el dispositivo desde el que se firma.
        </div>
      </div>
    </div>
  );
}
