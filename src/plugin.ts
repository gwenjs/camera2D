import { definePlugin } from "@gwenjs/kit/plugin";

export const Camera2DPlugin = definePlugin(() => ({
  name: "@gwenjs/camera2d",
  requires: { plugins: ["camera-core"], optional: ["layerManager"] },
  setup() {},
}));
