// Como se arma cada renglon de las listas desplegables de Horarios
// (ListaDesplegable.jsx). Va aparte de los componentes para que las tres
// pantallas del modulo muestren las obras y las personas igual, y porque
// mezclar funciones y componentes en un archivo rompe la recarga en caliente.

const limpio = (v) => String(v ?? "").trim();

/**
 * Las obras, una por renglon y en el orden en que llegan.
 *
 * Cada renglon lleva solo el nombre de la obra y su codigo. Si la obra se
 * llama igual que el cliente (o no tiene nombre propio), sale el del cliente.
 * El cliente y la ciudad no se muestran -alargaban el renglon y en el telefono
 * lo partian en tres lineas-, pero se dejan en `buscar` para poder encontrarla
 * por ellos.
 */
export function opcionesDeObra(obras) {
  return (obras || []).map((o) => {
    const cliente = limpio(o.cliente);
    const proyecto = limpio(o.proyecto);
    const nombre = proyecto && proyecto.toLowerCase() !== cliente.toLowerCase() ? proyecto : cliente;
    return {
      id: o.id,
      nombre: nombre || o.id,
      codigo: o.id,
      buscar: [cliente, proyecto, o.ciudad, o.direccion].map(limpio).filter(Boolean).join(" "),
    };
  });
}

/** Las personas: el nombre y, debajo en gris, el cargo. */
export function opcionesDePersona(personas) {
  return (personas || []).map((p) => ({
    id: p.id,
    nombre: limpio(p.nombre) || p.id,
    detalle: limpio(p.cargo),
  }));
}
