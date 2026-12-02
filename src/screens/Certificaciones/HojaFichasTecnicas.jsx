import { useMemo, useState } from "react";
import Sheet from "../../components/ui/Sheet";
import Button from "../../components/ui/Button";
import { fichasParaCertificacion, urlFicha } from "../../lib/fichasTecnicas";
import { fmtD, today } from "../../lib/format";

// Antes de descargar el PDF de una certificacion: las fichas tecnicas que se
// le anexan al final. Salen marcadas las del sistema certificado (deducido de
// la certificacion, ver lib/fichasTecnicas); se pueden quitar o agregar otras.
// Los certificados de calibracion vencidos salen sin marcar y avisando.

function Fila({ ficha, marcada, onCambiar }) {
  return (
    <label
      style={{
        display: "flex", alignItems: "center", gap: 10, padding: "9px 4px",
        borderBottom: "1px solid var(--separator, #eaecf0)", cursor: "pointer",
      }}
    >
      <input
        type="checkbox"
        checked={marcada}
        onChange={(e) => onCambiar(ficha.id, e.target.checked)}
        style={{ width: 17, height: 17, accentColor: "#1d1d1f", flex: "none" }}
      />
      <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: "var(--text-primary, #1d1d1f)" }}>
        {ficha.nombre}
        {ficha.vencida && (
          <span style={{ display: "block", fontSize: 12, color: "#b42318", marginTop: 2 }}>
            Vencido el {fmtD(ficha.vence)}. Renueva la calibración y reemplaza el archivo.
          </span>
        )}
      </span>
      <a
        href={urlFicha(ficha)}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => e.stopPropagation()}
        style={{ fontSize: 12.5, color: "var(--text-secondary, #6e6e73)", flex: "none" }}
      >
        Ver
      </a>
    </label>
  );
}

// `accion`: "descargar" o "imprimir"; solo cambia el boton de abajo.
export default function HojaFichasTecnicas({ cert, abierta, onCerrar, onDescargar, accion = "descargar" }) {
  const fichas = useMemo(() => fichasParaCertificacion(cert, today()), [cert]);
  const [elegidas, setElegidas] = useState(() => new Set(fichas.filter((f) => f.marcada).map((f) => f.id)));

  if (!abierta) return null;

  const cambiar = (id, valor) => setElegidas((prev) => {
    const siguiente = new Set(prev);
    if (valor) siguiente.add(id); else siguiente.delete(id);
    return siguiente;
  });

  const delSistema = fichas.filter((f) => f.aplica);
  const otras = fichas.filter((f) => !f.aplica);
  const cuantas = elegidas.size;
  // Al enviar por correo este paso solo elige las fichas: el envio viene
  // despues, en la ventana del correo.
  const verbo = accion === "imprimir" ? "Imprimir" : accion === "enviar" ? "Continuar" : "Descargar";
  const titulo = (texto) => (
    <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: ".04em", textTransform: "uppercase", color: "var(--text-secondary, #6e6e73)", margin: "14px 0 2px" }}>
      {texto}
    </div>
  );

  return (
    <Sheet
      abierta
      onCerrar={onCerrar}
      titulo="Fichas técnicas del PDF"
      subtitulo="Se anexan al final de la certificación, en este orden."
      pie={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
          <Button variante="texto" onClick={onCerrar}>Cancelar</Button>
          <Button
            variante="oscuro"
            icono={accion === "imprimir" ? "imprimir" : accion === "enviar" ? "enviar" : "descargar"}
            onClick={() => onDescargar(fichas.filter((f) => elegidas.has(f.id)))}
          >
            {cuantas ? `${verbo} con ${cuantas} ficha${cuantas === 1 ? "" : "s"}` : `${verbo} sin fichas`}
          </Button>
        </div>
      }
    >
      {delSistema.length > 0 ? (
        <>
          {titulo("Del sistema certificado")}
          {delSistema.map((f) => <Fila key={f.id} ficha={f} marcada={elegidas.has(f.id)} onCambiar={cambiar} />)}
        </>
      ) : (
        <p style={{ fontSize: 13.5, color: "var(--text-secondary, #6e6e73)", margin: "6px 0 0" }}>
          No se reconoció el sistema de esta certificación. Marca abajo las fichas que deben ir.
        </p>
      )}
      {titulo("Otras fichas")}
      {otras.map((f) => <Fila key={f.id} ficha={f} marcada={elegidas.has(f.id)} onCambiar={cambiar} />)}
    </Sheet>
  );
}
