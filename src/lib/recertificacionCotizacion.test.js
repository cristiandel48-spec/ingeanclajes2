import { describe, expect, it } from "vitest";
import { borradorRecertificacion, itemsDeRecertificacion, precioDelCatalogo } from "./recertificacionCotizacion";

// Catalogo vacio: agruparCatalogo cae a la semilla, que trae
// «RECERTIFICACION LINEA DE VIDA» a 45.000 el metro y
// «RECERTIFICACION ANUAL» a 650.000 global.
const CAT = [];

describe("precioDelCatalogo", () => {
  it("encuentra el precio sin importar tildes", () => {
    expect(precioDelCatalogo(CAT, "RECERTIFICACIÓN LÍNEA DE VIDA")).toBe(45000);
    expect(precioDelCatalogo(CAT, "recertificacion anual")).toBe(650000);
    expect(precioDelCatalogo(CAT, "NO EXISTE")).toBe(0);
  });
});

describe("itemsDeRecertificacion", () => {
  it("cada linea de vida por metros pasa a recertificacion por metro", () => {
    const r = itemsDeRecertificacion([{ desc: "LINEA DE VIDA HORIZONTAL - TRAMO 1", cant: 22.36, unit: "ML", vu: 280000 }], CAT);
    expect(r).toEqual([{ desc: "RECERTIFICACIÓN LINEA DE VIDA HORIZONTAL - TRAMO 1", cant: 22.36, unit: "ML", vu: 45000 }]);
  });
  it("lo demas va en una sola linea global de recertificacion anual", () => {
    const r = itemsDeRecertificacion([
      { desc: "PUNTO DE ANCLAJE CERTIFICADO 5000 LB", cant: 4, unit: "UND", vu: 180000 },
      { desc: "ESCALERA TIPO GATO CON LINEA DE VIDA VERTICAL", cant: 6, unit: "Metro", vu: 1250000 },
    ], CAT);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ cant: 1, unit: "Global", vu: 650000 });
    expect(r[0].desc).toBe("RECERTIFICACIÓN ANUAL DE 4 PUNTO DE ANCLAJE CERTIFICADO 5000 LB, 6 ESCALERA TIPO GATO CON LINEA DE VIDA VERTICAL");
  });
  it("una escalera con linea de vida no se cobra por metro de linea", () => {
    const r = itemsDeRecertificacion([{ desc: "ESCALERA FIJA CON LINEA DE VIDA VERTICAL", cant: 5, unit: "Metro", vu: 1 }], CAT);
    expect(r[0].unit).toBe("Global");
  });
  it("lo administrativo no se recertifica", () => {
    const r = itemsDeRecertificacion([
      { desc: "LINEA DE VIDA HORIZONTAL", cant: 10, unit: "ML", vu: 1 },
      { desc: "VIATICOS Y TRANSPORTE", cant: 1, unit: "Global", vu: 1 },
    ], CAT);
    expect(r).toHaveLength(1);
    expect(r[0].desc).toContain("LINEA DE VIDA HORIZONTAL");
  });
  it("los caminaderos van por metro en su propia linea, no en la global", () => {
    const r = itemsDeRecertificacion([
      { desc: "CAMINADERO EN REJILLA GALVANIZADA", cant: 30, unit: "ML", vu: 410000 },
      { desc: "PUNTO DE ANCLAJE", cant: 2, unit: "UND", vu: 1 },
    ], CAT);
    expect(r[0]).toEqual({ desc: "RECERTIFICACIÓN CAMINADERO EN REJILLA GALVANIZADA", cant: 30, unit: "ML", vu: 0 });
    expect(r[1].desc).toBe("RECERTIFICACIÓN ANUAL DE 2 PUNTO DE ANCLAJE");
  });
  it("usa el precio de recertificacion de caminaderos del catalogo si existe", () => {
    const cat = [
      { descripcion: "RECERTIFICACION CAMINADEROS", categoria: "Servicios", unidad: "ML", precioBase: 38000 },
      { descripcion: "RECERTIFICACION ANUAL", categoria: "Servicios", unidad: "Global", precioBase: 650000 },
    ];
    const r = itemsDeRecertificacion([{ desc: "PASARELA DE SEGURIDAD EN CUBIERTA", cant: 12, unit: "ML", vu: 1 }], cat);
    expect(r).toEqual([{ desc: "RECERTIFICACIÓN PASARELA DE SEGURIDAD EN CUBIERTA", cant: 12, unit: "ML", vu: 38000 }]);
  });
  it("sin items usa el sistema de la certificacion", () => {
    expect(itemsDeRecertificacion([], CAT, { sistemaRespaldo: "Línea de vida horizontal" })[0].desc)
      .toBe("RECERTIFICACIÓN ANUAL DE LÍNEA DE VIDA HORIZONTAL");
    expect(itemsDeRecertificacion([], CAT)[0].desc).toBe("RECERTIFICACIÓN ANUAL DEL SISTEMA ANTICAÍDAS");
  });
});

describe("borradorRecertificacion", () => {
  const obras = [{ id: "OB-1", cotizacionId: "COT-1", proyecto: "EDIFICIO TORRE NORTE", ciudad: "MEDELLÍN", direccion: "CALLE 10 # 43E-20", tel: "3001112233" }];
  const cotizaciones = [{
    id: "COT-1", cliente: "CONSTRUCTORA PRUEBA S.A.S.", nit: "900.123.456-7", contacto: "Pedro", contactoEmail: "pedro@x.com",
    propuestas: [{ id: "P1", items: [
      { id: 1, desc: "LINEA DE VIDA HORIZONTAL - TRAMO 1", cant: 22.36, unit: "ML", vu: 280000 },
      { id: 2, desc: "PUNTO DE ANCLAJE CERTIFICADO 5000 LB", cant: 4, unit: "UND", vu: 180000 },
    ] }], propuestaActivaId: "P1",
  }];
  const cert = { id: "C-2026-0143", obraId: "OB-1", cliente: "CONSTRUCTORA PRUEBA S.A.S.", nit: "900.123.456-7", direccion: "CALLE FISCAL 1" };

  it("trae cliente, obra y los items de la cotizacion original", () => {
    const b = borradorRecertificacion(cert, { obras, cotizaciones, catalogoItems: CAT });
    expect(b).toMatchObject({
      nueva: true, tipoCotizacion: "servicios", cliente: "CONSTRUCTORA PRUEBA S.A.S.", nit: "900.123.456-7",
      contacto: "Pedro", contactoEmail: "pedro@x.com", obra: "EDIFICIO TORRE NORTE", ciudad: "MEDELLÍN",
      direccion: "CALLE 10 # 43E-20", telefono: "3001112233",
    });
    expect(b.items.map((i) => i.unit)).toEqual(["ML", "Global"]);
  });
  it("sin cotizacion original igual arma una linea global", () => {
    const b = borradorRecertificacion({ ...cert, obraId: "OB-X", tipoSistema: "Puntos de anclaje" }, { obras, cotizaciones, catalogoItems: CAT });
    expect(b.cliente).toBe("CONSTRUCTORA PRUEBA S.A.S.");
    expect(b.direccion).toBe("CALLE FISCAL 1");
    expect(b.items).toEqual([{ desc: "RECERTIFICACIÓN ANUAL DE PUNTOS DE ANCLAJE", cant: 1, unit: "Global", vu: 650000 }]);
  });
});
