import { defineGwenModule } from "@gwenjs/kit/module";

export default defineGwenModule({
  meta: { name: "@gwenjs/camera2d" },
  // camera-core owns the real camera clock (`__GWEN_CAMERA_REAL_CLOCK__`). This rule adds one use:
  // `use2DCamera({ clock: "real" })`. A rule here also keeps this package's own code (its import
  // of `setCameraClock`) from turning the feature on in every 2D game.
  features: [
    {
      name: "cameraRealClock",
      uses: [
        {
          call: "use2DCamera",
          from: "@gwenjs/camera2d",
          option: "clock",
          value: "real",
          topLevel: true,
          what: 'clock: "real"',
        },
      ],
    },
  ],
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
