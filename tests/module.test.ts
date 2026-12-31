import type { GwenKit } from "@gwenjs/schema";
import { describe, expect, it } from "vitest";
import camera2dModule from "../src/module.js";

describe("the camera2d module", () => {
  it("the module adds a PluginDeclaration with requires camera-core", async () => {
    const added: unknown[] = [];
    const kit: GwenKit = {
      addPlugin: (declaration) => added.push(declaration),
      addAutoImports: () => {},
      addVitePlugin: () => {},
      addSourceTransform: () => {},
      extendViteConfig: () => {},
      hook: () => {},
      useFeature: () => {},
      options: {},
    };

    await camera2dModule.setup({}, kit);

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
