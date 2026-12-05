import { useEffect, useState } from "react";
import { FUENTE } from "../../styles/designTokens";
import { enlaceAcuerdoPendiente } from "../../lib/firmaAcuerdo";

// Pantalla que ve la representante legal al entrar, antes del sistema,
// mientras el acuerdo de licencia del software esté sin su firma. Ocupa toda
// la pantalla y muestra la fecha límite para firmar.
//
// Se puede pasar de largo con «Continuar sin firmar por ahora»: NO impide
// entrar. Un acuerdo firmado porque no había otra forma de entrar a trabajar
// se puede anular después por falta de consentimiento libre, y dejar a la
// empresa sin su sistema para conseguir la firma es lo que el acuerdo prohíbe.
//
// `ejemplo` ({ enlace, limite }) la muestra sin preguntarle al servidor: solo
// lo usa la vista de desarrollo (?vista-aviso) para ver cómo queda.
export default function AvisoAcuerdoPendiente({ ejemplo = null }) {
  const [pendiente, setPendiente] = useState(ejemplo);

  useEffect(() => {
    if (ejemplo) return undefined;
    let activo = true;
    enlaceAcuerdoPendiente().then((p) => { if (activo) setPendiente(p); });
    return () => { activo = false; };
  }, [ejemplo]);

  if (!pendiente) return null;

  const fechaLimite = pendiente.limite
    ? new Date(pendiente.limite).toLocaleDateString("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "long", year: "numeric" })
    : "";

  const boton = {
    width: "100%", borderRadius: 12, padding: "15px 16px", fontSize: 16, fontWeight: 700,
    fontFamily: "inherit", cursor: "pointer", boxSizing: "border-box",
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="acuerdo-pendiente-titulo"
      style={{ position: "fixed", inset: 0, zIndex: 4000, background: "#f5f5f7", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: FUENTE, overflowY: "auto" }}>
      <div style={{ maxWidth: 480, width: "100%", color: "#1d1d1f" }}>
        <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#6e6e73", marginBottom: 10 }}>
          Documento pendiente de firma
        </div>
        <div id="acuerdo-pendiente-titulo" style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.2, marginBottom: 14 }}>
          Acuerdo de autorización y licencia de uso de este software
        </div>
        <p style={{ fontSize: 15.5, lineHeight: 1.6, color: "#424245", margin: "0 0 18px" }}>
          Está pendiente su firma como representante legal de la empresa. Puede leerlo completo y firmarlo desde el
          celular o el computador.
        </p>
        {fechaLimite && (
          <div style={{ background: "#ffffff", border: "1px solid #e8e8ed", borderRadius: 14, padding: "14px 16px", marginBottom: 20 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: "#6e6e73" }}>Fecha límite para firmar</div>
            <div style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>{fechaLimite}</div>
          </div>
        )}
        <a href={pendiente.enlace} style={{ ...boton, display: "block", textAlign: "center", textDecoration: "none", background: "#1d1d1f", color: "#ffffff", border: 0 }}>
          Revisar y firmar
        </a>
        <button type="button" onClick={() => setPendiente(null)}
          style={{ ...boton, marginTop: 10, background: "transparent", color: "#1d1d1f", border: "1px solid #d2d2d7", fontWeight: 600, fontSize: 15 }}>
          Continuar sin firmar por ahora
        </button>
      </div>
    </div>
  );
}
