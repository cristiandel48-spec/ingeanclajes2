import { useEffect, useRef } from "react";
import contenido from "./guiaContenido.html?raw";
import logoIngeanclajes from "../../assets/logo-ingeanclajes.jpeg";
import { modulosPermitidos } from "../../lib/permisos";

// Guia del programa: que hace cada modulo y como se usa, para quien llega
// nuevo. Es la misma guia que se entrego en PDF, ahora dentro del sistema.
//
// El contenido es HTML ya diseñado (guiaContenido.html) y se pinta dentro de
// un «shadow root»: asi sus estilos (.page, .b, h1...) no chocan con los de la
// aplicacion ni al reves, y aun asi hereda los colores del tema.
//
// Lo unico vivo son tres cosas, y se ponen con textContent -nunca armando
// HTML con datos de la persona-:
// - el nombre de quien la lee y el año en curso;
// - los botones «Ver cómo», que bajan a esa parte de la guia;
// - los botones «Abrir …», que llevan al modulo. Solo se le muestran a quien
//   tiene ese modulo: un boton a un sitio al que no entra no le sirve.

function primerNombre(membresia) {
  return String(membresia?.nombre || "").trim().split(/\s+/)[0] || "";
}

export default function Guia({ ctx, go }) {
  const anfitrion = useRef(null);
  const membresia = ctx?.membresia;
  const nombre = primerNombre(membresia);
  // Texto estable para no repintar la guia en cada render del programa.
  const permitidos = modulosPermitidos(membresia).join(",");
  // `go` puede llegar como una funcion nueva en cada render: se guarda aparte
  // para que cambiarla no obligue a volver a pintar toda la guia.
  const irA = useRef(go);
  useEffect(() => { irA.current = go; }, [go]);

  useEffect(() => {
    const el = anfitrion.current;
    if (!el) return undefined;
    // attachShadow solo se puede llamar una vez por elemento (el modo
    // estricto de React monta dos veces en desarrollo).
    const raiz = el.shadowRoot || el.attachShadow({ mode: "open" });
    raiz.innerHTML = contenido;

    raiz.querySelectorAll("[data-nombre]").forEach((n) => { if (nombre) n.textContent = nombre; });
    raiz.querySelectorAll("[data-ano]").forEach((n) => { n.textContent = String(new Date().getFullYear()); });
    raiz.querySelectorAll("[data-logo]").forEach((img) => { img.src = logoIngeanclajes; });

    const puede = new Set(permitidos.split(","));
    raiz.querySelectorAll("[data-ir]").forEach((boton) => { boton.hidden = !puede.has(boton.dataset.ir); });

    const alTocar = (evento) => {
      const tocado = evento.target instanceof Element ? evento.target : null;
      const ir = tocado?.closest("[data-ir]");
      if (ir) { irA.current?.(ir.dataset.ir); return; }
      const ancla = tocado?.closest("[data-ancla]");
      if (ancla) {
        raiz.getElementById(ancla.dataset.ancla)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
    raiz.addEventListener("click", alTocar);
    return () => raiz.removeEventListener("click", alTocar);
  }, [nombre, permitidos]);

  return <div ref={anfitrion} />;
}
