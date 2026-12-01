import { describe, it, expect } from "vitest";
import { nuevaSesionBusqueda, opcionesDeAutocompletar } from "./buscarDireccion";

describe("opcionesDeAutocompletar", () => {
  it("toma de Google el lugar, la direccion y la zona", () => {
    const respuesta = {
      suggestions: [
        {
          placePrediction: {
            placeId: "ChIJ1",
            text: { text: "Cl. 30 #45-12, Belén, Medellín, Antioquia, Colombia" },
            structuredFormat: { mainText: { text: "Cl. 30 #45-12" }, secondaryText: { text: "Belén, Medellín, Antioquia, Colombia" } },
          },
        },
        // Las sugerencias de busqueda sin lugar no sirven para ubicar.
        { queryPrediction: { text: { text: "calle 30 medellin" } } },
      ],
    };
    expect(opcionesDeAutocompletar(respuesta)).toEqual([
      {
        id: "ChIJ1",
        principal: "Cl. 30 #45-12",
        secundario: "Belén, Medellín, Antioquia, Colombia",
        texto: "Cl. 30 #45-12, Belén, Medellín, Antioquia, Colombia",
      },
    ]);
  });

  it("sin sugerencias devuelve una lista vacia", () => {
    expect(opcionesDeAutocompletar({})).toEqual([]);
    expect(opcionesDeAutocompletar(null)).toEqual([]);
  });
});

describe("nuevaSesionBusqueda", () => {
  it("da un codigo distinto en cada busqueda", () => {
    expect(nuevaSesionBusqueda()).not.toBe(nuevaSesionBusqueda());
  });
});
