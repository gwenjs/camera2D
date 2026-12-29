import { Camera } from "@gwenjs/camera-core";
import type { EntityId } from "@gwenjs/schema";
import type { GwenEngine } from "#gwen/core";
import { afterEach, describe, expect, it } from "vitest";
import { rejection, stopEngines, thrown } from "./support/engines.js";
import { bootEngine, cameraFor, mainState, movableTargetAt, targetAt } from "./support/targets.js";

afterEach(stopEngines);

/** Frames `settle` advances: a follower reads from the first frame, the rest is margin. */
const FRAMES = 5;

async function settle(engine: GwenEngine): Promise<void> {
  for (let frame = 0; frame < FRAMES; frame += 1) {
    await engine.advance(1 / 60);
  }
}

function mainPosition(engine: GwenEngine) {
  const { x, y } = mainState(engine);
  return { x, y };
}

/** Every camera entity of the engine, in creation order. */
function cameraIds(engine: GwenEngine): EntityId[] {
  return [...engine.createLiveQuery([Camera])].map((camera) => camera.id as EntityId);
}

describe("camera2D follow through the camera-core verbs", () => {
  it("follow with offsetSpace heading turns the offset with the target, and world keeps it on the world axes", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "HeadingCamera");
    const target = targetAt(engine, 100, 50, Math.PI / 2);

    handle.follow(target, { lerp: 1, offset: { x: 0, y: 10 }, offsetSpace: "heading" });
    await settle(engine);
    expect(mainPosition(engine).x).toBeCloseTo(90, 4);
    expect(mainPosition(engine).y).toBeCloseTo(50, 4);

    handle.follow(target, { lerp: 1, offset: { x: 0, y: 10 }, offsetSpace: "world" });
    await settle(engine);
    expect(mainPosition(engine)).toEqual({ x: 100, y: 60 });
  });

  it("use2DCamera({ follow, offsetSpace: 'heading' }) turns the offset with the target", async () => {
    const engine = await bootEngine();
    const target = targetAt(engine, 100, 50, Math.PI / 2);

    await cameraFor(engine, "HeadingOptionCamera", {
      position: { x: 0, y: 0 },
      follow: target,
      lerp: 1,
      offset: { x: 0, y: 10 },
      offsetSpace: "heading",
    });
    await settle(engine);

    expect(mainPosition(engine).x).toBeCloseTo(90, 4);
    expect(mainPosition(engine).y).toBeCloseTo(50, 4);
  });

  it("follow of a destroyed entity throws CAMERA:FOLLOW_TARGET_DEAD", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "DeadFollowCamera");
    const dead = targetAt(engine, 100, 50);
    engine.destroyEntity(dead);

    const error = thrown(() => handle.follow(dead));

    expect(error).toMatchObject({
      code: "CAMERA:FOLLOW_TARGET_DEAD",
      message: expect.stringContaining(`Cannot follow entity ${dead}: it is not alive.`),
    });
  });

  it("follow of an entity with no 2D transform throws CAMERA:FOLLOW_TARGET_NO_TRANSFORM", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "NoTransformCamera");
    const bare = engine.createEntity();

    const error = thrown(() => handle.follow(bare));

    expect(error).toMatchObject({
      code: "CAMERA:FOLLOW_TARGET_NO_TRANSFORM",
      message: expect.stringContaining(`cannot follow entity ${bare}: it has no 2D transform.`),
    });
  });

  it("follow rejects a lerp above 1 with CAMERA:INVALID_FOLLOW_OPTIONS, reaches the target in one frame at 1 and stays still at 0", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "LerpBoundsCamera", { position: { x: 0, y: 0 } });
    const first = movableTargetAt(engine, 20, 30);
    const second = targetAt(engine, 100, 50);

    expect(thrown(() => handle.follow(second, { lerp: 1.0001 }))).toMatchObject({
      code: "CAMERA:INVALID_FOLLOW_OPTIONS",
      message: expect.stringContaining('follow: "lerp" must be a number from 0 to 1.'),
    });

    handle.follow(first.id, { lerp: 1 });
    await engine.advance(1 / 60);
    expect(mainPosition(engine)).toEqual({ x: 20, y: 30 });

    // lerp 0 replaces the follow of `first`, and the camera covers none of the distance to `second`.
    handle.follow(second, { lerp: 0 });
    first.moveTo(60, 70);
    await settle(engine);
    expect(mainPosition(engine)).toEqual({ x: 20, y: 30 });
  });

  it("a follow that throws leaves the follow of the camera as it was", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "KeepFollowCamera");
    const live = movableTargetAt(engine, 20, 30);
    const dead = targetAt(engine, 100, 50);
    engine.destroyEntity(dead);
    handle.follow(live.id, { lerp: 1 });
    await settle(engine);

    expect(thrown(() => handle.follow(dead, { lerp: 1 }))).toMatchObject({
      code: "CAMERA:FOLLOW_TARGET_DEAD",
    });
    live.moveTo(60, 70);
    await settle(engine);

    expect(mainPosition(engine)).toEqual({ x: 60, y: 70 });
  });

  it("setPosition stops the follow: the camera stays where it is put when the target moves", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "StopFollowCamera");
    const target = movableTargetAt(engine, 20, 30);
    handle.follow(target.id, { lerp: 1 });
    await settle(engine);

    handle.setPosition(5, 6);
    target.moveTo(60, 70);
    await settle(engine);

    expect(mainPosition(engine)).toEqual({ x: 5, y: 6 });
  });

  it("follow reads the 2D transform of a target that also holds a Camera at another pose", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "CameraTargetCamera");
    const target = targetAt(engine, 100, 50);
    engine.addComponent(target, Camera, { active: 0, x: 300, y: 300 });

    handle.follow(target, { lerp: 1 });
    await engine.advance(1 / 60);

    expect(mainPosition(engine)).toEqual({ x: 100, y: 50 });
  });

  it("use2DCamera({ follow }) of a destroyed entity throws CAMERA:FOLLOW_TARGET_DEAD and leaves no camera entity", async () => {
    const engine = await bootEngine();
    const dead = targetAt(engine, 100, 50);
    engine.destroyEntity(dead);

    const error = await rejection(cameraFor(engine, "DeadOptionCamera", { follow: dead }));

    expect(error).toMatchObject({
      code: "CAMERA:FOLLOW_TARGET_DEAD",
      message: expect.stringContaining(`Cannot follow entity ${dead}: it is not alive.`),
    });
    expect(cameraIds(engine)).toEqual([]);
  });

  it("use2DCamera({ follow }) of an entity with no 2D transform throws CAMERA:FOLLOW_TARGET_NO_TRANSFORM and leaves no camera entity", async () => {
    const engine = await bootEngine();
    const bare = engine.createEntity();

    const error = await rejection(cameraFor(engine, "BareOptionCamera", { follow: bare }));

    expect(error).toMatchObject({
      code: "CAMERA:FOLLOW_TARGET_NO_TRANSFORM",
      message: expect.stringContaining(`cannot follow entity ${bare}: it has no 2D transform.`),
    });
    expect(cameraIds(engine)).toEqual([]);
  });
});
