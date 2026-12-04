import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { generarCotizacionWord } from "./cotizacionWord";
import { generarInformeWord } from "./informeWord";
import { generarCertificacionWord } from "./certificacionWord";
import { imagenDePngDataUrl, nombreDocx } from "./documentoWord";

// El texto de word/document.xml, sin etiquetas, para buscar frases.
async function textoDe(blob) {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  return { xml, texto: xml.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&"), zip };
}

describe("Word de la cotizacion", () => {
  it("lleva cliente, items, totales y condiciones", async () => {
    const { blob, nombre } = await generarCotizacionWord({
      id: "COT-077",
      numero: "COT-077",
      fecha: "2026-11-20",
      cliente: "Constructora Ejemplo S.A.S.",
      nit: "900123456-7",
      obra: "Torre Norte",
      ciudad: "Medellín",
      val: 30,
      propuestas: [{
        id: "p1",
        nombre: "Línea de vida horizontal",
        items: [
          { desc: "Linea de vida en cable de acero", cant: 2, unit: "UND", vu: 1500000 },
          { desc: "Punto de anclaje certificado", cant: 4, unit: "UND", vu: 250000 },
        ],
        util: 10,
      }],
      propuestaActivaId: "p1",
    });
    expect(nombre).toMatch(/\.docx$/);
    const { texto } = await textoDe(blob);
    expect(texto).toContain("CONSTRUCTORA EJEMPLO");
    // Con la ortografia corregida, como en el PDF.
    expect(texto).toContain("LÍNEA DE VIDA EN CABLE DE ACERO");
    expect(texto).toMatch(/Total propuesta\$\s?4\.476\.000/);
    expect(texto).toContain("Total propuesta");
    expect(texto).toContain("Condiciones comerciales".toUpperCase());
  });
});

describe("Word del informe", () => {
  it("lleva personal, actividades y firmas", async () => {
    const { blob, nombre } = await generarInformeWord({
      id: "INF-012",
      proyecto: "Torre Norte",
      cliente: "Constructora Ejemplo",
      fechaInforme: "2026-11-21",
      periodoInicio: "2026-11-10",
      periodoFin: "2026-11-20",
      personal: [{ nombre: "Pedro Pérez", cargo: "Técnico" }],
      actividades: [
        { titulo: "Instalación de anclajes", descripcion: "Se instalaron 12 anclajes químicos.", observaciones: "Sin novedad", fotos: [] },
      ],
      recomendaciones: "Revisar anualmente.",
    });
    expect(nombre).toBe(nombreDocx(nombre));
    const { texto } = await textoDe(blob);
    expect(texto).toContain("Pedro Pérez");
    expect(texto).toContain("ACT-01");
    expect(texto).toContain("Instalación de anclajes");
    expect(texto).toContain("Se instalaron 12 anclajes químicos.");
    expect(texto).toContain("ING. JHON JAIME SEPÚLVEDA LONDOÑO");
    expect(texto).toContain("Revisar anualmente.");
  });
});

describe("Word de la certificacion", () => {
  const base = {
    id: "CERT-040",
    numero: "CERT-040",
    tipo: "Certificación",
    fecha: "2026-11-21",
    proxMant: "2027-11-21",
    cliente: "Constructora Ejemplo",
    nit: "900123456-7",
    direccion: "Calle 1 # 2-3",
    lugar: "Torre Norte",
    ingeniero: "ING. JHON JAIME SEPÚLVEDA LONDOÑO",
    matricula: "MP. 05256-409949",
    elementos: ["Cable de acero 3/8", "Absorbedor de energía"],
    sistema:
      "CERTIFICA que los sistemas de protección contra caídas consistentes en: una (1) línea de vida horizontal, instalados en la obra TORRE NORTE, a solicitud de CONSTRUCTORA EJEMPLO (NIT: 900123456-7), con dirección CALLE 1 # 2-3, fueron inspeccionados y verificados técnicamente.",
  };

  it("la estandar lleva el texto con negritas, los elementos, la vigencia y el QR", async () => {
    const { blob, nombre } = await generarCertificacionWord(base);
    expect(nombre).toMatch(/^Certificaci.n CERT-040.*\.docx$/);
    const { texto, xml, zip } = await textoDe(blob);
    expect(texto).toContain("Certificación oficial de sistemas anticaídas");
    expect(texto).toContain("Cable de acero 3/8");
    expect(texto).toContain("Antes del");
    expect(texto).toContain("FOLIO: CERT-040");
    // El verbo va en negrita.
    expect(xml).toMatch(/<w:b\/>[\s\S]{0,400}?CERTIFICA<\/w:t>/);
    // El QR va como imagen.
    expect(Object.keys(zip.files).some((f) => f.startsWith("word/media/"))).toBe(true);
  });

  it("la de escaleras lleva las pruebas ANSI y la garantia", async () => {
    const { blob } = await generarCertificacionWord({ ...base, tipoSistema: "Escalera fija", tipoEscalera: "Tipo gato", formatoEscalera: true });
    const { texto } = await textoDe(blob);
    expect(texto).toContain("Certificación oficial de escaleras");
    expect(texto).toContain("Pruebas aplicadas a este tipo de escaleras:");
    expect(texto).toContain("Prueba de torque a peldaño");
    expect(texto).toContain("TIPO GATO");
    expect(texto).toContain("GARANTÍA DE FABRICACIÓN");
  });
});

describe("imagenDePngDataUrl", () => {
  it("lee el ancho y el alto de la cabecera del PNG", () => {
    // PNG de 1x1 transparente.
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    const img = imagenDePngDataUrl(png);
    expect(img).toMatchObject({ ancho: 1, alto: 1, tipo: "png" });
    expect(imagenDePngDataUrl("data:image/jpeg;base64,xx")).toBeNull();
  });
});
