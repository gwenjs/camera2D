import { describe, expect, it } from "vitest";
import camera2dModule from "../src/module.js";

describe("the camera2d module", () => {
  it("the module adds a PluginDeclaration with requires camera-core", async () => {
    const added: unknown[] = [];
    const kit = {
      addPlugin: (declaration: unknown) => added.push(declaration),
      addAutoImports: () => undefined,
    };

    await camera2dModule.setup({}, kit as never);

    expect(added).toEqual([
      {
        src: "@gwenjs/camera2d",
        export: "Camera2DPlugin",
        name: "@gwenjs/camera2d",
        requires: { plugins: ["camera-core"], optional: ["layerManager"] },
        provides: ["camera2d:extension"],
      },
    ]);
  });
});
