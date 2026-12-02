// Decoracion de fin de año (1 de diciembre - 6 de enero): una guirnalda de
// bombillos bajo la barra de arriba, nieve sobre la pantalla, una tarjeta
// festiva para el inicio y un gorro navideño para el logo del acceso.
//
// No estorba: nada recibe clics (pointer-events: none), no sale al imprimir
// ni en los PDF, y con «reducir movimiento» activado en el equipo todo se
// queda quieto.
import { useEffect, useState } from "react";
import { enTemporadaNavidad } from "../lib/temporadaNavidad";
import { alCambiar, alternarMusica, estaSonando, pararMusica, tocarAlEntrar } from "../lib/musicaNavidad";

const COLORES = ["#ff3b3b", "#ffc83d", "#2ecc71", "#3da5ff", "#ff6bd6", "#ff8a1f"];

const ESTILOS = `
@keyframes navidadBrilla {
  0%, 100% { opacity: 1; filter: drop-shadow(0 0 4px currentColor) drop-shadow(0 0 8px currentColor); }
  50% { opacity: .45; filter: none; }
}
@keyframes navidadCae {
  0% { transform: translate3d(0, -20px, 0) rotate(0deg); opacity: 0; }
  8% { opacity: var(--op, .9); }
  92% { opacity: var(--op, .9); }
  100% { transform: translate3d(var(--deriva, 30px), 105vh, 0) rotate(360deg); opacity: 0; }
}
@keyframes navidadDestello { 0%, 100% { transform: scale(.6); opacity: .2; } 50% { transform: scale(1.15); opacity: 1; } }
@keyframes navidadMece { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(6deg); } }
.navidad-bombillo { animation: navidadBrilla 1.6s ease-in-out infinite; }
.navidad-copo {
  position: absolute; top: -20px; color: #ffffff; line-height: 1;
  /* Blanco con borde azulado: se ve sobre el fondo claro y sobre el oscuro. */
  text-shadow: 0 0 1px #4f7fb8, 0 0 3px #7fa6d6, 0 0 7px rgba(127, 166, 214, .7);
  animation: navidadCae linear infinite; will-change: transform;
}
.navidad-destello { display: inline-block; animation: navidadDestello 1.8s ease-in-out infinite; }
.navidad-mece { display: inline-block; transform-origin: top center; animation: navidadMece 2.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .navidad-bombillo, .navidad-copo, .navidad-destello, .navidad-mece { animation: none !important; }
  .navidad-nieve { display: none !important; }
}
@media print { .navidad-guirnalda, .navidad-nieve, .navidad-tarjeta, .navidad-gorro { display: none !important; } }
`;

export const EstilosNavidad = () => <style>{ESTILOS}</style>;

/**
 * Bombillos de colores colgados de un cable, a lo ancho. Por defecto cuelgan
 * del borde de abajo de la barra; con `arriba` van en el borde superior de la
 * pantalla (la de iniciar sesion, que no tiene barra).
 */
export function GuirnaldaNavidad({ fecha = new Date(), arriba = false }) {
  if (!enTemporadaNavidad(fecha)) return null;
  const n = 22;
  const paso = 48;
  return (
    <div className="navidad-guirnalda" aria-hidden="true"
      // Debajo de la barra va dentro de una franja propia (ver AppShell): el
      // alambre queda en el borde de la barra y los bombillos dentro de la
      // franja, sin montarse sobre el contenido.
      style={{ position: arriba ? "fixed" : "absolute", left: 0, right: 0, ...(arriba ? { top: 0 } : { bottom: -3 }),
        // Bajo la barra (capa 40) cuando cuelga de ella: si no, los bombillos
        // se pintaban encima del menu de la cuenta.
        height: 30, pointerEvents: "none", zIndex: arriba ? 45 : 39, overflow: "visible" }}>
      <EstilosNavidad />
      <svg width="100%" height="30" viewBox={`0 0 ${n * paso} 30`} preserveAspectRatio="none" style={{ overflow: "visible" }}>
        <path d={Array.from({ length: n + 1 }, (_, i) => (i === 0 ? "M 0 3" : `Q ${i * paso - paso / 2} 13 ${i * paso} 3`)).join(" ")}
          fill="none" stroke="#2f5d3a" strokeWidth="1.6" />
        {Array.from({ length: n }, (_, i) => {
          const x = i * paso + paso / 2;
          const color = COLORES[i % COLORES.length];
          return (
            <g key={i} style={{ color }}>
              <rect x={x - 2.5} y="10" width="5" height="4" rx="1" fill="#3b4a3f" />
              <ellipse className="navidad-bombillo" cx={x} cy="19.5" rx="4.6" ry="6.6" fill={color}
                style={{ animationDelay: `${(i * 0.29) % 1.6}s` }} />
              <ellipse cx={x - 1.4} cy="17" rx="1.2" ry="2" fill="#ffffff" opacity=".7" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Copos fijos (no aleatorios: asi no cambian en cada render).
const COPOS = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 37 + 7) % 100,
  t: 9 + ((i * 5) % 9),
  d: (i * 1.3) % 12,
  s: 11 + ((i * 7) % 12),
  op: 0.7 + ((i * 3) % 4) / 10,
  car: i % 3 === 0 ? "❅" : i % 3 === 1 ? "❄" : "❆",
}));

/** Nieve sobre toda la pantalla, sin recibir clics. */
export function NieveNavidad({ fecha = new Date() }) {
  if (!enTemporadaNavidad(fecha)) return null;
  return (
    <div className="navidad-nieve" aria-hidden="true"
      style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 30, overflow: "hidden" }}>
      <EstilosNavidad />
      {COPOS.map((c, i) => (
        <span key={i} className="navidad-copo"
          style={{ left: `${c.x}%`, fontSize: c.s, animationDuration: `${c.t}s`, animationDelay: `${c.d}s`,
            "--op": c.op, "--deriva": `${i % 2 ? -40 : 40}px` }}>{c.car}</span>
      ))}
    </div>
  );
}

/**
 * Tarjeta festiva del inicio: rojo y verde, con el saludo, cuanto falta para
 * Navidad y el balance del año.
 */
export function TarjetaNavidad({ titulo, linea, balance }) {
  return (
    <div className="navidad-tarjeta" style={{
      position: "relative", overflow: "hidden", borderRadius: 18, padding: "18px 20px",
      background: "linear-gradient(120deg, #b3121f 0%, #d62839 38%, #146b3a 100%)",
      color: "#ffffff", boxShadow: "0 14px 34px -18px rgba(179, 18, 31, .8)",
    }}>
      <EstilosNavidad />
      {/* Destellos y adornos de fondo. */}
      <span aria-hidden="true" className="navidad-destello" style={{ position: "absolute", top: 10, right: 120, fontSize: 14 }}>✨</span>
      <span aria-hidden="true" className="navidad-destello" style={{ position: "absolute", bottom: 12, right: 30, fontSize: 12, animationDelay: ".7s" }}>✨</span>
      <span aria-hidden="true" className="navidad-destello" style={{ position: "absolute", top: 40, left: "55%", fontSize: 10, animationDelay: "1.1s" }}>⭐</span>
      <span aria-hidden="true" className="navidad-mece" style={{ position: "absolute", top: -4, right: 70, fontSize: 30 }}>🔔</span>
      <div style={{ display: "flex", alignItems: "center", gap: 14, position: "relative" }}>
        <span aria-hidden="true" style={{ fontSize: 44, lineHeight: 1, filter: "drop-shadow(0 4px 8px rgba(0,0,0,.25))" }}>🎄</span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.15 }}>{titulo}</div>
          {linea && <div style={{ fontSize: 14, opacity: 0.92, marginTop: 4 }}>{linea}</div>}
        </div>
      </div>
      {balance && (
        <div style={{ position: "relative", marginTop: 12, padding: "8px 12px", borderRadius: 12,
          background: "rgba(255,255,255,.16)", fontSize: 13.5, display: "flex", alignItems: "center", gap: 8 }}>
          <span aria-hidden="true">🎁</span><span>{balance}</span>
        </div>
      )}
      <div style={{ position: "relative", marginTop: 12 }}>
        {/* Si se entra con la sesion ya abierta no hay pantalla de acceso:
            la musica arranca desde aqui. */}
        <MusicaAlEntrar />
        <BotonMusicaNavidad claro />
      </div>
    </div>
  );
}

/**
 * Prende la musica navideña al entrar (ver tocarAlEntrar), solo en
 * temporada. No pinta nada.
 */
export function MusicaAlEntrar({ fecha = new Date() }) {
  const temporada = enTemporadaNavidad(fecha);
  useEffect(() => { if (temporada) tocarAlEntrar(); }, [temporada]);
  return null;
}

/**
 * Boton para poner y quitar la musica navideña. Al salir de la pantalla
 * donde esta, la musica se apaga (si no, no habria donde apagarla).
 */
export function BotonMusicaNavidad({ fecha = new Date(), claro = false, style }) {
  const [sonando, setSonando] = useState(estaSonando());
  useEffect(() => {
    const quitar = alCambiar(setSonando);
    return () => { quitar(); pararMusica(); };
  }, []);
  if (!enTemporadaNavidad(fecha)) return null;
  return (
    <button
      type="button"
      data-musica-navidad=""
      onClick={alternarMusica}
      aria-pressed={sonando}
      title={sonando ? "Apagar la música navideña" : "Poner música navideña (Jingle Bells)"}
      style={{
        display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer",
        borderRadius: 999, padding: "6px 12px", fontSize: 13, fontWeight: 700, fontFamily: "inherit",
        border: claro ? "1px solid rgba(255,255,255,.5)" : "1px solid rgba(214, 40, 57, .35)",
        background: claro ? (sonando ? "rgba(255,255,255,.32)" : "rgba(255,255,255,.16)") : (sonando ? "#d62839" : "#fff1f2"),
        color: claro ? "#ffffff" : (sonando ? "#ffffff" : "#b3121f"),
        ...style,
      }}
    >
      <span aria-hidden="true" className={sonando ? "navidad-mece" : undefined}>{sonando ? "🔔" : "🎵"}</span>
      {sonando ? "Apagar música" : "Música navideña"}
    </button>
  );
}

/**
 * Decoracion QUIETA para la imagen de los horarios que se comparte por
 * WhatsApp (se dibuja con html2canvas: sin animaciones, que saldrian a
 * medias). Bombillos colgados arriba y copos blancos sobre la cabecera
 * grafito. El gorro del logo va aparte (GorroNavidad).
 */
export function DecoracionImagenNavidad({ fecha = new Date() }) {
  if (!enTemporadaNavidad(fecha)) return null;
  const n = 26;
  const paso = 40;
  // [x %, y %, tamaño px]. Fuera del centro, donde van el titulo y la fecha.
  const copos = [
    [21, 48, 14], [17, 30, 12], [26, 72, 15], [34, 38, 11], [64, 70, 14],
    [71, 32, 16], [79, 74, 12], [87, 44, 15], [94, 26, 11], [30, 84, 12], [97, 72, 15],
  ];
  return (
    <div className="hor-navidad" aria-hidden="true"
      style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
      <svg width="100%" height="26" viewBox={`0 0 ${n * paso} 26`} preserveAspectRatio="none"
        style={{ position: "absolute", top: 0, left: 0, display: "block" }}>
        <path d={Array.from({ length: n + 1 }, (_, i) => (i === 0 ? "M 0 2" : `Q ${i * paso - paso / 2} 11 ${i * paso} 2`)).join(" ")}
          fill="none" stroke="#3f7a4e" strokeWidth="1.5" />
        {Array.from({ length: n }, (_, i) => {
          const x = i * paso + paso / 2;
          return (
            <g key={i}>
              <rect x={x - 2.2} y="8.5" width="4.4" height="3.5" rx="1" fill="#55635a" />
              <ellipse cx={x} cy="17" rx="4" ry="5.8" fill={COLORES[i % COLORES.length]} />
              <ellipse cx={x - 1.2} cy="14.8" rx="1" ry="1.7" fill="#ffffff" opacity=".75" />
            </g>
          );
        })}
      </svg>
      {/* Copos dibujados, no el caracter ❄: en cada celular ese caracter sale
          distinto (a veces como emoji azul) y en la imagen quedaba gris. Van
          todos en una sola capa: html2canvas se salta los SVG pequeños
          sueltos, pero dibuja bien uno que cubre toda la cabecera. */}
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, display: "block" }}>
        <defs>
          <g id="hor-copo" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" fill="none">
            {[0, 60, 120].map((g) => (
              <g key={g} transform={`rotate(${g})`}>
                <line x1="0" y1="-9" x2="0" y2="9" />
                <path d="M -3 -6.5 L 0 -4 L 3 -6.5 M -3 6.5 L 0 4 L 3 6.5" />
              </g>
            ))}
          </g>
        </defs>
        {copos.map(([x, y, s], i) => (
          <svg key={i} x={`${x}%`} y={`${y}%`} width={s} height={s} viewBox="-10 -10 20 20" opacity="0.9">
            <use href="#hor-copo" />
          </svg>
        ))}
      </svg>
    </div>
  );
}

/**
 * Gorro navideño para poner en la esquina de un icono (el logo).
 *
 * `giro` lo inclina dentro del propio dibujo, con margen para que no se
 * corte. Hace falta en la imagen de los horarios: html2canvas no gira bien
 * un SVG con transform de CSS y lo dejaba recortado en diagonal.
 */
export function GorroNavidad({ fecha = new Date(), giro = 0, style }) {
  if (!enTemporadaNavidad(fecha)) return null;
  const m = giro ? 8 : 0;
  // La posicion va en un contenedor y no en el SVG: html2canvas convierte el
  // SVG en una imagen suelta con su atributo style, y ahi top/right movian
  // el dibujo dentro de su propia caja (salia corrido y cortado).
  return (
    <span className="navidad-gorro" aria-hidden="true"
      style={{ position: "absolute", pointerEvents: "none", lineHeight: 0, ...style }}>
      <svg width={46 + m * 2} height={40 + m * 2} viewBox={`${-m} ${-m} ${46 + m * 2} ${40 + m * 2}`}>
        <g transform={giro ? `rotate(${giro} 23 20)` : undefined}>
          <path d="M6 30 C 10 12, 26 2, 40 10 C 34 12, 30 18, 32 30 Z" fill="#d62839" />
          <path d="M40 10 C 42 14, 42 18, 40 22" fill="none" stroke="#b3121f" strokeWidth="2" />
          <rect x="3" y="27" width="32" height="9" rx="4.5" fill="#ffffff" />
          <circle cx="40" cy="23" r="5" fill="#ffffff" />
        </g>
      </svg>
    </span>
  );
}
