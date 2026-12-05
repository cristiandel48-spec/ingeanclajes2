import { useEffect, useState } from "react";
import { FUENTE } from "../../styles/designTokens";
import { enlaceAcuerdoPendiente } from "../../lib/firmaAcuerdo";

// Aviso que ve la representante legal al entrar mientras el acuerdo de
// licencia del software esté sin su firma.
//
// Es un recordatorio y se puede cerrar: NO impide entrar al sistema. Un
// acuerdo firmado porque no había otra forma de entrar a trabajar se puede
// tumbar después por falta de consentimiento libre, y dejar a la empresa sin
// su sistema para conseguir la firma es justo lo que el acuerdo prohíbe.
export default function AvisoAcuerdoPendiente() {
  const [enlace, setEnlace] = useState("");

  useEffect(() => {
    let activo = true;
    enlaceAcuerdoPendiente().then((e) => { if (activo) setEnlace(e); });
    return () => { activo = false; };
  }, []);

  if (!enlace) return null;

  const boton = {
    width: "100%", borderRadius: 10, padding: "13px 16px", fontSize: 15, fontWeight: 700,
    fontFamily: "inherit", cursor: "pointer", boxSizing: "border-box",
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="acuerdo-pendiente-titulo"
      style={{ position: "fixed", inset: 0, zIndex: 4000, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, fontFamily: FUENTE }}>
      <div style={{ background: "#ffffff", borderRadius: 16, padding: 24, maxWidth: 440, width: "100%", color: "#1d1d1f" }}>
        <div id="acuerdo-pendiente-titulo" style={{ fontSize: 19, fontWeight: 800, marginBottom: 8 }}>
          Tiene un documento por revisar y firmar
        </div>
        <p style={{ fontSize: 14.5, lineHeight: 1.55, color: "#424245", margin: "0 0 18px" }}>
          Es el acuerdo de autorización y licencia de uso de este software, entre la empresa y su desarrollador.
          Puede leerlo con calma, consultarlo con quien quiera y firmarlo desde el celular. Mientras tanto puede
          seguir usando el sistema.
        </p>
        <a href={enlace} style={{ ...boton, display: "block", textAlign: "center", textDecoration: "none", background: "#1d1d1f", color: "#ffffff", border: 0 }}>
          Revisar el acuerdo
        </a>
        <button type="button" onClick={() => setEnlace("")}
          style={{ ...boton, marginTop: 10, background: "#ffffff", color: "#1d1d1f", border: "1px solid #d2d2d7" }}>
          Ahora no
        </button>
      </div>
    </div>
  );
}
