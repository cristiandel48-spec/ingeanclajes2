// Titulo de cada paso de un formulario largo (cotizacion, informe,
// certificacion, acta): numero en un circulo y el nombre, a la izquierda. Los
// botones del paso van justo debajo, tambien a la izquierda: en la esquina
// derecha se veian perdidos, lejos de lo que hacen.
export default function TituloPaso({ numero, children, acciones = null, as = "h3", style }) {
  const Etiqueta = as;
  return (
    <div style={{ marginBottom: 14, ...style }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {numero != null && (
          <span aria-hidden="true" style={{
            width: 24, height: 24, borderRadius: "50%", flexShrink: 0,
            background: "var(--text-main, #101828)", color: "var(--surface, #ffffff)",
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            fontSize: 12, fontWeight: 700, fontVariantNumeric: "tabular-nums",
          }}>
            {numero}
          </span>
        )}
        <Etiqueta style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "var(--text-main, #101828)", letterSpacing: "-0.01em", lineHeight: 1.3 }}>
          {children}
        </Etiqueta>
      </div>
      {acciones && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 10 }}>
          {acciones}
        </div>
      )}
    </div>
  );
}
