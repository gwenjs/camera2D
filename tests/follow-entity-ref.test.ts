import { Camera, CameraCorePlugin } from "@gwenjs/camera-core";
import { unpackEntityId } from "@gwenjs/core";
import type { EntityId, GwenEngine } from "@gwenjs/core";
import { defineActor, definePrefab, useTransform } from "@gwenjs/core/actor";
import { defineSystem } from "@gwenjs/core/system";
import { afterEach, describe, expect, it } from "vitest";
import { use2DCamera } from "../src/use-2d-camera.js";
import type { Camera2DHandle, Use2DCameraOpts } from "../src/types.js";
import { makeEngine, stopEngines } from "./support/engines.js";

afterEach(stopEngines);

/** Frames `settle` advances. On G-FOLLOW-1 a hand-added follow reads from the second frame; the rest is margin. */
const FRAMES = 5;

/** An actor holding a transform at `at`: the pose a G-FOLLOW-1 follower reads. */
const Target = defineActor(
  "camera2d-follow-target",
  definePrefab([]),
  (at: { x: number; y: number }) => {
    useTransform().setPosition(at.x, at.y);
  },
);

/** An engine with the camera-core frame and the `Target` actor installed: `advance` runs `CameraSystem`. */
async function bootEngine(): Promise<GwenEngine> {
  const engine = await makeEngine();
  await engine.use(CameraCorePlugin());
  await engine.use(Target._plugin);
  return engine;
}

/** An entity holding a transform and a `Camera` pose, both at `x, y`: the current stack reads the `Camera`, G-FOLLOW-1 the transform. */
function targetAt(engine: GwenEngine, x: number, y: number): EntityId {
  const id = engine.run(() => Target._plugin.spawn({ x, y }));
  engine.addComponent(id, Camera, { active: 0, x, y });
  return id;
}

/** Runs the frames a follower needs to reach its target (see `FRAMES`). */
async function settle(engine: GwenEngine): Promise<void> {
  for (let frame = 0; frame < FRAMES; frame += 1) {
    await engine.advance(1 / 60);
  }
}

/** Installs a system that calls `use2DCamera(opts)` and returns the handle. */
async function cameraFor(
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

function mainPosition(engine: GwenEngine) {
  const position = engine.inject("cameraManager").get("main")?.worldTransform.position;
  return { x: position?.x, y: position?.y };
}

describe("camera2D follow through entity references", () => {
  it("follow() moves the camera onto the target", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "FollowCamera");
    const target = targetAt(engine, 100, 50);

    handle.follow(target, { lerp: 1, offset: { x: 10, y: -5 } });
    await settle(engine);

    expect(mainPosition(engine)).toEqual({ x: 110, y: 45 });
  });

  it("use2DCamera({ follow }) moves the camera onto the target", async () => {
    const engine = await bootEngine();
    const target = targetAt(engine, 100, 50);

    await cameraFor(engine, "OptionCamera", { follow: target, lerp: 1, offset: { x: 10, y: -5 } });
    await settle(engine);

    expect(mainPosition(engine)).toEqual({ x: 110, y: 45 });
  });

  it("follow() reaches the first entity of an engine, index 0 and generation 0", async () => {
    const engine = await bootEngine();
    const target = targetAt(engine, 70, 30);
    expect(unpackEntityId(target)).toEqual({ index: 0, generation: 0 });
    const handle = await cameraFor(engine, "FirstEntityCamera");

    handle.follow(target, { lerp: 1 });
    await settle(engine);

    expect(mainPosition(engine)).toEqual({ x: 70, y: 30 });
  });

  it("follow() reaches a target whose entity slot was recycled", async () => {
    const engine = await bootEngine();
    const first = engine.createEntity();
    engine.destroyEntity(first);
    const target = targetAt(engine, 40, 60);
    expect(unpackEntityId(target).index).toBe(unpackEntityId(first).index);
    expect(unpackEntityId(target).generation).toBeGreaterThan(unpackEntityId(first).generation);
    const handle = await cameraFor(engine, "RecycledSlotCamera");

    handle.follow(target, { lerp: 1 });
    await settle(engine);

    expect(mainPosition(engine)).toEqual({ x: 40, y: 60 });
  });

  it("use2DCamera({ follow }) reaches a target whose entity slot was recycled", async () => {
    const engine = await bootEngine();
    const first = engine.createEntity();
    engine.destroyEntity(first);
    const target = targetAt(engine, 40, 60);
    expect(unpackEntityId(target).index).toBe(unpackEntityId(first).index);
    expect(unpackEntityId(target).generation).toBeGreaterThan(unpackEntityId(first).generation);

    await cameraFor(engine, "RecycledOptionCamera", { follow: target, lerp: 1 });
    await settle(engine);

    expect(mainPosition(engine)).toEqual({ x: 40, y: 60 });
  });

  it("follow() of a destroyed target leaves the camera where it is until a live target is given", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "DeadTargetCamera", { position: { x: 5, y: 6 } });
    const dead = targetAt(engine, 100, 50);
    const live = targetAt(engine, 20, 30);
    handle.follow(dead, { lerp: 1 });
    engine.destroyEntity(dead);

    await engine.advance(1 / 60);
    expect(mainPosition(engine)).toEqual({ x: 5, y: 6 });

    handle.follow(live, { lerp: 1 });
    await settle(engine);
    expect(mainPosition(engine)).toEqual({ x: 20, y: 30 });
  });

  it("follow() called again retargets the camera", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "RetargetCamera");
    const first = targetAt(engine, 100, 0);
    const second = targetAt(engine, 0, 200);

    handle.follow(first, { lerp: 1 });
    handle.follow(second, { lerp: 1 });
    await settle(engine);

    expect(mainPosition(engine)).toEqual({ x: 0, y: 200 });
  });

  it("two engines follow their own target for the same entity ids", async () => {
    const engineA = await bootEngine();
    const engineB = await bootEngine();
    const handleA = await cameraFor(engineA, "TwinCameraA");
    const handleB = await cameraFor(engineB, "TwinCameraB");
    const targetA = targetAt(engineA, 100, 0);
    const targetB = targetAt(engineB, 0, 200);
    expect(targetA).toBe(targetB);

    handleA.follow(targetA, { lerp: 1 });
    handleB.follow(targetB, { lerp: 1 });
    await settle(engineA);
    await settle(engineB);

    expect(mainPosition(engineA)).toEqual({ x: 100, y: 0 });
    expect(mainPosition(engineB)).toEqual({ x: 0, y: 200 });
  });
});
