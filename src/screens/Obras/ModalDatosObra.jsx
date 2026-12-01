import { useState } from "react";
import { Button, Input, Sheet } from "../../components/ui";
import { normalizarMayusculas } from "../../lib/normalizarEntrada";

// Ventana para corregir los datos de la obra despues de creada.
//
// El proyecto, la ciudad y la direccion solo se escribian al crear la obra:
// una obra que quedo como «PTAR SAN FERNANDO INATGUI» no tenia donde
// corregirse. El cliente no va aqui: sale de la ficha del cliente y se cambia
// en el directorio de clientes.
export default function ModalDatosObra({ obra, onGuardar, onCerrar }) {
  const [proyecto, setProyecto] = useState(obra?.proyecto || "");
  const [ciudad, setCiudad] = useState(obra?.ciudad || "");
  const [direccion, setDireccion] = useState(obra?.direccion || "");
  const [tocado, setTocado] = useState(false);
  const ok = proyecto.trim().length >= 2;

  const guardar = () => {
    setTocado(true);
    if (!ok) return;
    onGuardar({
      proyecto: normalizarMayusculas(proyecto),
      ciudad: normalizarMayusculas(ciudad),
      direccion: normalizarMayusculas(direccion),
    });
  };

  return (
    <Sheet
      titulo="Datos de la obra"
      subtitulo={[obra?.id, obra?.cliente].filter(Boolean).join(" · ")}
      onCerrar={onCerrar}
      pie={
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <Button variante="tertiary" onClick={onCerrar}>Cancelar</Button>
          <Button variante="primary" onClick={guardar}>Guardar</Button>
        </div>
      }
    >
      <div style={{ display: "grid", gap: 12 }}>
        <Input
          label="Proyecto"
          obligatorio
          value={proyecto}
          onChange={(e) => setProyecto(e.target.value)}
          onBlur={() => setProyecto((v) => normalizarMayusculas(v))}
          placeholder="PTAR SAN FERNANDO ITAGÜÍ"
          error={tocado && !ok ? "Escribe el nombre del proyecto." : ""}
        />
        <Input
          label="Ciudad"
          value={ciudad}
          onChange={(e) => setCiudad(e.target.value)}
          onBlur={() => setCiudad((v) => normalizarMayusculas(v))}
          placeholder="ITAGÜÍ"
        />
        <Input
          label="Dirección"
          value={direccion}
          onChange={(e) => setDireccion(e.target.value)}
          onBlur={() => setDireccion((v) => normalizarMayusculas(v))}
          placeholder="CALLE 10 # 43E-20"
        />
      </div>
    </Sheet>
  );
}
