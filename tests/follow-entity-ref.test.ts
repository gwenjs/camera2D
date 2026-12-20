import { unpackEntityId } from "@gwenjs/schema";
import type { GwenEngine } from "#gwen/core";
import { afterEach, describe, expect, it } from "vitest";
import { stopEngines } from "./support/engines.js";
import { bootEngine, cameraFor, mainState, targetAt } from "./support/targets.js";

afterEach(stopEngines);

/** Frames `settle` advances: a follower reads from the first frame, the rest is margin. */
const FRAMES = 5;

/** Runs the frames a follower needs to reach its target (see `FRAMES`). */
async function settle(engine: GwenEngine): Promise<void> {
  for (let frame = 0; frame < FRAMES; frame += 1) {
    await engine.advance(1 / 60);
  }
}

function mainPosition(engine: GwenEngine) {
  const { x, y } = mainState(engine);
  return { x, y };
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
