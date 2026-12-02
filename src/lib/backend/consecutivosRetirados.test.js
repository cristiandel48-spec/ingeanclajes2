import { beforeEach, describe, expect, it, vi } from "vitest";
import { siguienteIdUnico } from "../identificadores";

let respuesta = { data: [], error: null };
const filtros = [];
const consulta = {
  select() { return this; },
  eq(c, v) { filtros.push([c, v]); return this; },
  then(ok, mal) { return Promise.resolve(respuesta).then(ok, mal); },
};

vi.mock("./supabaseClient", () => ({
  isSupabaseConfigured: () => true,
  getSupabaseClient: () => ({ from: () => consulta }),
}));
vi.mock("./usuarios", () => ({ getTenantIdActual: async () => "t1" }));

const { listarConsecutivosRetirados } = await import("./consecutivosRetirados");

beforeEach(() => {
  filtros.length = 0;
  respuesta = { data: [], error: null };
});

describe("listarConsecutivosRetirados", () => {
  it("devuelve los numeros borrados de esa tabla y empresa", async () => {
    respuesta = { data: [{ id: "INF-046" }, { id: "INF-030" }], error: null };
    expect(await listarConsecutivosRetirados("informes")).toEqual(["INF-046", "INF-030"]);
    expect(filtros).toEqual([["tenant_id", "t1"], ["tabla", "informes"]]);
  });

  it("si la tabla no existe todavia, devuelve vacio y no rompe", async () => {
    respuesta = { data: null, error: { code: "PGRST205", message: "not found" } };
    expect(await listarConsecutivosRetirados("informes")).toEqual([]);
  });

  it("con los retirados, el siguiente numero no repite el borrado", async () => {
    respuesta = { data: [{ id: "INF-046" }], error: null };
    const informes = [{ id: "INF-044" }, { id: "INF-045" }];
    const retirados = (await listarConsecutivosRetirados("informes")).map((id) => ({ id }));
    expect(siguienteIdUnico(informes, "INF")).toBe("INF-046");
    expect(siguienteIdUnico([...informes, ...retirados], "INF")).toBe("INF-047");
  });
});
