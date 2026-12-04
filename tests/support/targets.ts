import { CameraCorePlugin } from "@gwenjs/camera-core";
import type { GwenEngine } from "@gwenjs/core";
import { defineSystem } from "@gwenjs/core/system";
import { use2DCamera } from "../../src/use-2d-camera.js";
import type { Camera2DHandle, Use2DCameraOpts } from "../../src/types.js";
import { makeEngine } from "./engines.js";

/** An engine with the camera-core frame: `advance` runs `CameraSystem`. */
export async function bootEngine(): Promise<GwenEngine> {
  const engine = await makeEngine();
  await engine.use(CameraCorePlugin());
  return engine;
}

/** Installs a system that calls `use2DCamera(opts)` and returns the handle. */
export async function cameraFor(
  engine: GwenEngine,
  name: string,
  opts?: Use2DCameraOpts,
): Promise<Camera2DHandle> {
  let handle: Camera2DHandle | undefined;
  await engine.use(
    defineSystem(name, () => {
      handle = use2DCamera(opts);
    })(),
  );
  if (handle === undefined) {
    throw new Error("use2DCamera did not run");
  }
  return handle;
}

/** The pushed state of viewport `main`: position and Euler rotation. Throws when no camera state is pushed. */
export function mainState(engine: GwenEngine): { x: number; y: number; roll: number } {
  const transform = engine.inject("cameraManager").get("main")?.worldTransform;
  if (transform === undefined) {
    throw new Error('viewport "main" has no camera state');
  }
  return {
    x: transform.position.x,
    y: transform.position.y,
    roll: transform.rotation.z,
  };
}
