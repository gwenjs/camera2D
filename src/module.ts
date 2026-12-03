import { defineGwenModule } from "@gwenjs/kit/module";

export default defineGwenModule({
  meta: { name: "@gwenjs/camera2d" },
  async setup(_options, kit) {
    kit.addPlugin({
      src: "@gwenjs/camera2d",
      export: "Camera2DPlugin",
      name: "@gwenjs/camera2d",
      requires: { plugins: ["camera-core"], optional: ["layerManager"] },
      provides: ["camera2d:extension"],
    });
    kit.addAutoImports([
      { name: "use2DCamera", from: "@gwenjs/camera2d" },
      { name: "useParallax", from: "@gwenjs/camera2d" },
      { name: "usePixelPerfect", from: "@gwenjs/camera2d" },
    ]);
  },
});
