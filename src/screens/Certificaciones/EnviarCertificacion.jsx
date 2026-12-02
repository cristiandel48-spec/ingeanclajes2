// Envio de la certificacion al cliente por correo, desde la cuenta de la
// empresa, con el PDF (y las fichas tecnicas elegidas) adjunto.
//
// Como la cotizacion: el correo NO sale solo. Se muestra el destinatario, el
// asunto y el mensaje para revisarlos, y sale cuando se pulsa Enviar. Usa la
// misma funcion del servidor que la cotizacion: sin tabla de precios, manda el
// mensaje tal cual dentro del marco de la empresa.
import { useState } from "react";
import { blobABase64 } from "../../lib/cotizacionPdf";
import { enviarCotizacionPorCorreo } from "../../lib/backend/usuarios";
import { fmtD } from "../../lib/format";
import { comoNombre, primerNombre } from "../../lib/texto";
import { asuntoSeguro } from "../../lib/asuntoCorreo";
import { Button, Callout, Input, Sheet } from "../../components/ui";

const nombreDocumento = (cert) => (cert?.tipo || "Certificación").toLowerCase();

export function asuntoCertificacion(cert) {
  const donde = comoNombre(cert?.lugar || cert?.cliente || "");
  const tipo = cert?.tipo === "Recertificación" ? "Recertificacion" : "Certificacion";
  return asuntoSeguro([`${tipo} ${cert?.numero || cert?.id || ""}`.trim(), "Ingeanclajes", donde].filter(Boolean).join(" - "));
}

export function mensajeCertificacion(cert, { contacto = "" } = {}) {
  const saludo = primerNombre(contacto);
  const donde = comoNombre(cert?.lugar || "");
  return [
    saludo ? `${saludo}, buen día.` : "Buen día.",
    "",
    `Adjunto encontrará la ${nombreDocumento(cert)} ${cert?.numero || cert?.id || ""}` +
      (donde ? ` de los sistemas de protección contra caídas instalados en ${donde}.` : " de los sistemas de protección contra caídas."),
    "",
    ...(cert?.proxMant
      ? [`El próximo mantenimiento y recertificación es antes del ${fmtD(cert.proxMant)}. Le escribiremos antes de esa fecha para programarlo.`, ""]
      : []),
    "El certificado incluye un código QR con el que se puede verificar su autenticidad.",
    "",
    "Quedamos atentos a cualquier inquietud.",
    "",
    "Cordialmente,",
    "Ingeanclajes S.A.S.",
  ].join("\n");
}

export default function EnviarCertificacion({ cert, correo = "", contacto = "", prepararPdf, onCerrar, onEnviado }) {
  const [para, setPara] = useState(correo);
  const [asunto, setAsunto] = useState(() => asuntoCertificacion(cert));
  const [mensaje, setMensaje] = useState(() => mensajeCertificacion(cert, { contacto }));
  const [estado, setEstado] = useState("");
  const [error, setError] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const enviar = async () => {
    if (!para.trim()) return setError("Escribe el correo del cliente.");
    setOcupado(true);
    setError("");
    try {
      setEstado("Preparando el certificado…");
      const { blob, nombre, faltantes = [] } = await prepararPdf();
      const megas = blob.size / 1024 / 1024;
      if (megas > 12) {
        throw new Error(`El PDF pesa ${megas.toFixed(1)} MB y es demasiado para enviarlo por correo. Quita algunas fichas técnicas o descárgalo y envíalo aparte.`);
      }
      if (faltantes.length) {
        throw new Error(`No se pudo anexar ${faltantes.length === 1 ? "una ficha" : "algunas fichas"}: ${faltantes.join(", ")}. Revisa la conexión e inténtalo otra vez, o envíalo sin esas fichas.`);
      }

      setEstado("Enviando el correo…");
      await enviarCotizacionPorCorreo({
        para: para.trim(),
        asunto: asuntoSeguro(asunto),
        mensaje,
        pdfBase64: await blobABase64(blob),
        nombreArchivo: nombre,
        numero: cert?.numero || cert?.id || "",
      });

      setEnviado(true);
      onEnviado?.({ para: para.trim(), fecha: new Date().toISOString() });
    } catch (e) {
      setError(e.message || "No se pudo enviar el correo.");
    } finally {
      setOcupado(false);
      setEstado("");
    }
  };

  // Mientras sale el correo no se deja cerrar: cerrar a medias dejaba la duda
  // de si llego.
  const cerrar = () => { if (!ocupado) onCerrar(); };

  if (enviado) {
    return (
      <Sheet
        onCerrar={onCerrar}
        titulo="Certificación enviada"
        pie={<Button variante="primary" bloque onClick={onCerrar}>Cerrar</Button>}
      >
        <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6 }}>
          Salió a <strong style={{ color: "var(--text-primary)" }}>{para}</strong> con el PDF adjunto,
          desde el correo de la empresa.
        </p>
      </Sheet>
    );
  }

  return (
    <Sheet
      onCerrar={cerrar}
      cerrarAlPulsarFondo={!ocupado}
      titulo="Enviar la certificación al cliente"
      subtitulo="Revisa el mensaje. Sale desde el correo de la empresa con el PDF adjunto."
      pie={
        <>
          <Button variante="secondary" onClick={cerrar} disabled={ocupado}>Cancelar</Button>
          <Button variante="primary" onClick={enviar} cargando={ocupado}>
            {ocupado ? "Enviando…" : "Enviar al cliente"}
          </Button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 12 }}>
        <Input
          label="Para"
          type="email"
          value={para}
          onChange={(e) => setPara(e.target.value)}
          placeholder="residente@constructora.com"
          ayuda={!correo ? "No hay un correo guardado para este cliente ni para la obra. Escríbelo aquí." : undefined}
        />
        <Input label="Asunto" value={asunto} onChange={(e) => setAsunto(e.target.value)} />
        <Input
          label="Mensaje"
          como="textarea"
          value={mensaje}
          onChange={(e) => setMensaje(e.target.value)}
          style={{ minHeight: 190, lineHeight: 1.6 }}
        />
        {estado && <Callout tono="info">{estado}</Callout>}
        {error && <Callout tono="peligro">{error}</Callout>}
      </div>
    </Sheet>
  );
}
