import { CameraCorePlugin } from "@gwenjs/camera-core";
import type { EntityId } from "@gwenjs/schema";
import type { GwenEngine } from "#gwen/core";
import { defineActor, definePrefab, useTransform } from "#gwen/actor";
import type { TransformHandle } from "#gwen/actor";
import { defineSystem } from "#gwen/system";
import { use2DCamera } from "../../src/use-2d-camera.js";
import type { Camera2DHandle, Use2DCameraOpts } from "../../src/types.js";
import { makeEngine } from "./engines.js";

/** Pose of a `Target`; `keep` receives its transform so a test can move it later. */
type TargetProps = {
  x: number;
  y: number;
  rotation?: number;
  keep?: (transform: TransformHandle) => void;
};

/** An actor that holds a 2D transform at `at` and nothing else: the pose a follower reads. */
const Target = defineActor("camera2d-follow-target", definePrefab([]), (at: TargetProps) => {
  const transform = useTransform();
  transform.setPosition(at.x, at.y);
  if (at.rotation !== undefined) transform.rotateTo(at.rotation);
  at.keep?.(transform);
});

/** An engine with the render host and the `Target` actor, no camera-core frame. */
export async function targetEngine(): Promise<GwenEngine> {
  const engine = await makeEngine();
  await engine.use(Target._plugin);
  return engine;
}

/** An engine with the camera-core frame and the `Target` actor: `advance` runs `CameraSystem`. */
export async function bootEngine(): Promise<GwenEngine> {
  const engine = await targetEngine();
  await engine.use(CameraCorePlugin());
  return engine;
}

/** An entity that holds a 2D transform at `x, y` (and `rotation`), and no `Camera`. */
export function targetAt(engine: GwenEngine, x: number, y: number, rotation?: number): EntityId {
  return engine.run(() => Target._plugin.spawn({ x, y, rotation }));
}

/** A `targetAt` entity and a `moveTo` that sets its 2D position. */
export function movableTargetAt(
  engine: GwenEngine,
  x: number,
  y: number,
): { id: EntityId; moveTo: (x: number, y: number) => void } {
  let kept: TransformHandle | undefined;
  const id = engine.run(() =>
    Target._plugin.spawn({
      x,
      y,
      keep: (transform) => {
        kept = transform;
      },
    }),
  );
  const transform = kept;
  if (transform === undefined) {
    throw new Error("the Target factory did not run");
  }
  return { id, moveTo: (toX, toY) => transform.setPosition(toX, toY) };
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
