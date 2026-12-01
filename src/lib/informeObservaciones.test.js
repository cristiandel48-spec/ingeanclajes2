import { describe, it, expect } from "vitest";
import { buildInformePrintHtml } from "./informePrint";

const FOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=";

const informe = (observaciones) => ({
  id: "INF-1",
  proyecto: "OBRA",
  cliente: "CLIENTE",
  fechaInforme: "2026-12-01",
  actividades: [{ titulo: "Instalación", fecha: "2026-12-01", actividadesRealizadas: "Se instaló.", observaciones, fotos: [{ img: FOTO, comentario: "Foto" }] }],
});

describe("observaciones de la actividad en el informe", () => {
  it("una novedad sale como «Observaciones», sin el chulo de conforme", () => {
    const html = buildInformePrintHtml(informe("La losa presentó una fisura."));
    expect(html).toContain("Observaciones:</strong> La losa presentó una fisura.");
    expect(html).not.toContain("✓ Conforme:</strong> La losa");
  });

  it("sin observaciones, o si dicen «sin novedades», es conforme", () => {
    expect(buildInformePrintHtml(informe(""))).toContain("✓ Conforme:</strong> Ejecutado a conformidad sin novedades reportadas.");
    expect(buildInformePrintHtml(informe("Sin novedades."))).toContain("✓ Conforme:</strong> Sin novedades.");
  });

  it("la actividad con fotos viaja con su primera fila, y el pie dice la versión", () => {
    const html = buildInformePrintHtml(informe(""));
    expect(html).toContain('data-con-siguiente="1"');
    expect(html).toMatch(/IA-FT-\d+ · Versión \d+/);
  });
});
