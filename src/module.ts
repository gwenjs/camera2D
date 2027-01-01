import { defineGwenModule } from "@gwenjs/kit/module";

/** The key `clock` of the options themselves asks for the real clock. */
const REAL = { option: "clock", value: "real", topLevel: true, what: 'clock: "real"' } as const;

export default defineGwenModule({
  meta: { name: "@gwenjs/camera2d" },
  // camera-core owns the real camera clock (`__GWEN_CAMERA_REAL_CLOCK__`). These rules add its uses
  // in this package: `use2DCamera({ clock: "real" })` and `shake(1, { clock: "real" })`, a method:
  // the build reads its name, whatever the object. A rule here also keeps this package's own code
  // (its import of `setCameraClock`) from turning the feature on in every 2D game.
  features: [
    {
      name: "cameraRealClock",
      uses: [
        { call: "use2DCamera", from: "@gwenjs/camera2d", ...REAL },
        { method: "shake", argument: 1, ...REAL },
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
