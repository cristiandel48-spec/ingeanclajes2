import { describe, expect, it } from "vitest";
import { borradorDesdeTarea, celularDeTarea, clienteDeTarea, esTareaDeCotizacion } from "./clienteDeTarea";

const CLIENTES = [
  { nombre: "CONSTRUCTORA AIA S.A.S.", nit: "800.123.456-1", email: "compras@aia.com.co", ciudad: "MEDELLÍN" },
  { nombre: "ECOFLORA S.A.S.", telefono: "3001112233" },
  { nombre: "FUNAT", direccion: "CALLE 1 # 2-3" },
  { nombre: "CONSTRUCTORA CONCONCRETO S.A." },
  { nombre: "QUIMTIA S.A.S." },
];

describe("esTareaDeCotizacion", () => {
  it("reconoce cotizar, cotización y cotizacioin", () => {
    expect(esTareaDeCotizacion("hacer cotizacion constructora aia")).toBe(true);
    expect(esTareaDeCotizacion("cotizar recertificacion fyc calzado")).toBe(true);
    expect(esTareaDeCotizacion("COTIZACIÓN AKT ENSAMBLADORA")).toBe(true);
    expect(esTareaDeCotizacion("cotizacioin quimtia en el correo")).toBe(true);
  });
  it("no confunde las de enviar certificados o informes", () => {
    expect(esTareaDeCotizacion("enviar certificados a tintatex corregidos")).toBe(false);
    expect(esTareaDeCotizacion("enviar informe de pruebas de carga")).toBe(false);
  });
});

describe("clienteDeTarea", () => {
  it("encuentra el cliente por su palabra propia, aunque sea corta", () => {
    expect(clienteDeTarea("hacer cotizacion constructora aia envio todo al correo", CLIENTES)?.nombre)
      .toBe("CONSTRUCTORA AIA S.A.S.");
  });
  it("ignora mayusculas, tildes y errores alrededor", () => {
    expect(clienteDeTarea("cotizacioin QUIMTIA en el correo glendis", CLIENTES)?.nombre).toBe("QUIMTIA S.A.S.");
    expect(clienteDeTarea("enviar cotizacion ecoflora para unos caminaderos", CLIENTES)?.nombre).toBe("ECOFLORA S.A.S.");
  });
  it("no elige por una palabra generica como «constructora»", () => {
    expect(clienteDeTarea("cotizar para una constructora nueva", CLIENTES)).toBeNull();
  });
  it("devuelve null si no hay ningun cliente en el texto", () => {
    expect(clienteDeTarea("cotizar recertificacion de aksonobel", CLIENTES)).toBeNull();
  });
  it("no adivina si dos clientes empatan", () => {
    const dos = [{ nombre: "FUNAT NORTE" }, { nombre: "FUNAT SUR" }];
    expect(clienteDeTarea("cotizacion de funat", dos)).toBeNull();
  });
  it("con dos coincidencias gana el que tiene mas palabras", () => {
    const dos = [{ nombre: "FUNAT" }, { nombre: "FUNAT CUBIERTA" }];
    expect(clienteDeTarea("cotizacion funat mantenimiento de cubierta", dos)?.nombre).toBe("FUNAT CUBIERTA");
  });
});

describe("celularDeTarea", () => {
  it("saca el celular de 10 digitos", () => {
    expect(celularDeTarea("hacer cotizacion para crlos rodriguez 3108664361")).toBe("3108664361");
    expect(celularDeTarea("llamar al 310 866 4361")).toBe("3108664361");
  });
  it("no toma numeros que no son celulares", () => {
    expect(celularDeTarea("cubierta 1 y 2")).toBe("");
    expect(celularDeTarea("nit 9001939654")).toBe("");
  });
});

describe("borradorDesdeTarea", () => {
  it("arma el borrador con la ficha del cliente y la tarea de origen", () => {
    const b = borradorDesdeTarea({ id: "TP-1", texto: "hacer cotizacion constructora aia" }, CLIENTES);
    expect(b).toMatchObject({
      nueva: true, tareaId: "TP-1", cliente: "CONSTRUCTORA AIA S.A.S.",
      nit: "800.123.456-1", contactoEmail: "compras@aia.com.co", ciudad: "MEDELLÍN",
    });
  });
  it("el celular de la tarea gana al de la ficha", () => {
    const b = borradorDesdeTarea({ id: "TP-2", texto: "cotizacion ecoflora 3157778899" }, CLIENTES);
    expect(b.telefono).toBe("3157778899");
  });
  it("sin cliente reconocido deja el cliente en blanco pero guarda la tarea", () => {
    const b = borradorDesdeTarea({ id: "TP-3", texto: "cotizar recertificacion de aksonobel" }, CLIENTES);
    expect(b.cliente).toBe("");
    expect(b.tareaId).toBe("TP-3");
  });
});
