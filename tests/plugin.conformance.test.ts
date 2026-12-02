import { CameraCorePlugin } from "@gwenjs/camera-core";
import { describePluginConformance } from "@gwenjs/plugin-conformance/vitest";
import { RenderHostPlugin } from "@gwenjs/renderer-core";

describePluginConformance({
  packageName: "@gwenjs/camera2d",
  factories: [{ export: "Camera2DPlugin" }],
  frameworkProviders: [() => RenderHostPlugin(), () => CameraCorePlugin()],
});
