import { describe, expect, it } from "vitest";

import { TOOLS } from "../prompts.js";

describe("ai/tools", () => {
  it("exports required tool definitions", () => {
    const names = TOOLS.map((t) => t.function.name);
    expect(names).toEqual(expect.arrayContaining(["consultar_inventario", "calcular_envio", "crear_venta_pendiente"]));
  });

  it("tool definitions have valid JSON schema parameters", () => {
    for (const tool of TOOLS) {
      expect(tool.type).toBe("function");
      expect(typeof tool.function.name).toBe("string");
      expect(typeof tool.function.description).toBe("string");
      expect(tool.function.parameters).toBeTruthy();
      expect(tool.function.parameters.type).toBe("object");
      expect(typeof tool.function.parameters.properties).toBe("object");
    }
  });
});

