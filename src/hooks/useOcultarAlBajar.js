import { useEffect, useState } from "react";

// Dice si conviene esconder algo porque la persona va bajando por la pagina.
// Al bajar se esconde; al subir un poco, o cerca del inicio, vuelve. Se usa en
// el telefono para que la barra del editor no ocupe tres renglones fijos.
//
// La app se desplaza a veces en <main> y a veces en la ventana: se escucha el
// desplazamiento de las dos (en captura, porque el de <main> no sube hasta el
// documento).
const UMBRAL = 12;   // px de movimiento antes de cambiar, para no parpadear
const ARRIBA = 80;   // cerca del inicio siempre se muestra

export function useOcultarAlBajar(activo) {
  const [oculta, setOculta] = useState(false);

  useEffect(() => {
    if (!activo) return undefined;
    let ultimo = 0;
    let estado = false;
    let quietoHasta = 0;
    // Al plegarse o desplegarse lo escondido, la pagina cambia de alto y el
    // navegador corrige el desplazamiento solo: eso parecia «subir» y volvia
    // a abrirse en un ciclo. Tras cada cambio se ignora un momento.
    const cambiar = (v) => {
      if (v === estado) return;
      estado = v;
      quietoHasta = performance.now() + 450;
      setOculta(v);
    };
    const alDesplazar = (e) => {
      const t = e.target === document ? document.scrollingElement : e.target;
      if (!t || (t !== document.scrollingElement && t.tagName !== "MAIN")) return;
      const y = t.scrollTop;
      if (performance.now() < quietoHasta) { ultimo = y; return; }
      if (y < ARRIBA) { cambiar(false); ultimo = y; return; }
      if (y - ultimo > UMBRAL) { cambiar(true); ultimo = y; }
      else if (ultimo - y > UMBRAL) { cambiar(false); ultimo = y; }
    };
    document.addEventListener("scroll", alDesplazar, { capture: true, passive: true });
    return () => {
      document.removeEventListener("scroll", alDesplazar, { capture: true });
      setOculta(false);
    };
  }, [activo]);

  return activo && oculta;
}
