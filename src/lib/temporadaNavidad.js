// La decoracion de fin de año: del 1 de diciembre al 6 de enero (Reyes).
// Sale sola y se va sola; no hay que acordarse de quitarla.

const soloDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function enTemporadaNavidad(d = new Date()) {
  const m = d.getMonth();
  return m === 11 || (m === 0 && d.getDate() <= 6);
}

/** Del 31 de diciembre al 6 de enero el saludo es de año nuevo. */
export function esAnoNuevo(d = new Date()) {
  const m = d.getMonth();
  return (m === 11 && d.getDate() === 31) || (m === 0 && d.getDate() <= 6);
}

/** Dias que faltan para el 25 de diciembre; null fuera de diciembre. */
export function diasParaNavidad(d = new Date()) {
  if (d.getMonth() !== 11) return null;
  const navidad = new Date(d.getFullYear(), 11, 25);
  return Math.round((navidad - soloDia(d)) / 86400000);
}

/** «¡Feliz Navidad, Cristian!» o «¡Feliz Año Nuevo, Cristian!»; null fuera de temporada. */
export function saludoDeTemporada(nombre, d = new Date()) {
  if (!enTemporadaNavidad(d)) return null;
  const quien = String(nombre || "").trim();
  const base = esAnoNuevo(d) ? "¡Feliz Año Nuevo" : "¡Feliz Navidad";
  return quien ? `${base}, ${quien}!` : `${base}!`;
}

/** La linea de debajo del saludo, segun el dia. */
export function lineaDeTemporada(d = new Date()) {
  if (!enTemporadaNavidad(d)) return null;
  if (esAnoNuevo(d)) return d.getMonth() === 11 ? "Último día del año: gracias por todo lo que se hizo." : "Que este año venga con muchas obras.";
  const faltan = diasParaNavidad(d);
  if (faltan > 1) return `Faltan ${faltan} días para Navidad.`;
  if (faltan === 1) return "Hoy es Nochebuena.";
  if (faltan === 0) return "Hoy es Navidad.";
  return "Que cierres el año con todo en orden.";
}
