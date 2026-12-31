import { afterEach, describe, expect, it } from "vitest";
import {
  Camera,
  getCameraPath,
  getCameraViewport,
  setCameraPath,
  setCameraViewport,
} from "@gwenjs/camera-core";
import type { CameraWaypoint } from "@gwenjs/camera-core";
import type { EntityId } from "@gwenjs/schema";
import type { GwenEngine } from "#gwen/core";
import { createEngine } from "@gwenjs/core/node";
import { defineSystem } from "#gwen/system";
import { RenderHostPlugin } from "@gwenjs/renderer-core";
import type { CameraState } from "@gwenjs/renderer-core";
import { createCamera2DHandle, use2DCamera, usePixelPerfect } from "../src/index.js";
import type { Camera2DHandle } from "../src/index.js";
import { stopEngines, theOnly } from "./support/engines.js";
import { targetAt, targetEngine } from "./support/targets.js";

const engines: GwenEngine[] = [];

afterEach(async () => {
  while (engines.length > 0) {
    await engines.pop()?.stop();
  }
  await stopEngines();
});

async function makeEngine(): Promise<GwenEngine> {
  const engine = await createEngine({ maxEntities: 100 });
  engines.push(engine);
  await engine.use(RenderHostPlugin());
  return engine;
}

function cameraState(x: number, y: number, active = true): CameraState {
  return {
    worldTransform: { position: { x, y, z: 0 }, rotation: { x: 0, y: 0, z: 0 } },
    projection: { type: "orthographic", zoom: 1, near: -1, far: 1 },
    viewportId: "main",
    active,
    priority: 0,
  };
}

function position(engine: GwenEngine) {
  return engine.inject("cameraManager").get("main")?.worldTransform.position;
}

/** Resolves to the rejection of `promise`, or `undefined` when it resolves. */
function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => undefined,
    (error: unknown) => error,
  );
}

/** Returns what `fn` throws, or `undefined` when it does not throw. */
function thrown(fn: () => unknown): unknown {
  try {
    fn();
    return undefined;
  } catch (error) {
    return error;
  }
}

const PixelPerfectSystem = defineSystem("PixelPerfectSystem", () => {
  usePixelPerfect();
});

describe("usePixelPerfect on the hook-only core", () => {
  it("pixel-perfect rounds 10.4 to 10 after one advance", async () => {
    const engine = await makeEngine();
    engine.inject("cameraManager").set("main", cameraState(10.4, -3.6));

    expect(await rejection(engine.use(PixelPerfectSystem()))).toBeUndefined();
    await engine.advance(1 / 60);

    expect(position(engine)).toEqual({ x: 10, y: -4, z: 0 });
  });

  it("pixel-perfect writes nothing until the first advance", async () => {
    const engine = await makeEngine();
    engine.inject("cameraManager").set("main", cameraState(10.4, 7.6));

    expect(await rejection(engine.use(PixelPerfectSystem()))).toBeUndefined();

    expect(position(engine)).toEqual({ x: 10.4, y: 7.6, z: 0 });
  });

  it("pixel-perfect stops snapping once the system is unused", async () => {
    const engine = await makeEngine();
    expect(await rejection(engine.use(PixelPerfectSystem()))).toBeUndefined();
    await engine.unuse("PixelPerfectSystem");
    engine.inject("cameraManager").set("main", cameraState(10.4, 7.6));

    await engine.advance(1 / 60);

    expect(position(engine)).toEqual({ x: 10.4, y: 7.6, z: 0 });
  });

  it("pixel-perfect on engine A leaves the camera of engine B untouched", async () => {
    const engineA = await makeEngine();
    const engineB = await makeEngine();
    engineA.inject("cameraManager").set("main", cameraState(10.4, 0));
    engineB.inject("cameraManager").set("main", cameraState(10.4, 0));

    expect(await rejection(engineA.use(PixelPerfectSystem()))).toBeUndefined();
    await engineA.advance(1 / 60);
    await engineB.advance(1 / 60);

    expect(position(engineA)).toEqual({ x: 10, y: 0, z: 0 });
    expect(position(engineB)).toEqual({ x: 10.4, y: 0, z: 0 });
  });

  it("pixel-perfect leaves an inactive camera on its fractional position", async () => {
    const engine = await makeEngine();
    engine.inject("cameraManager").set("main", cameraState(10.4, 7.6, false));

    expect(await rejection(engine.use(PixelPerfectSystem()))).toBeUndefined();
    await engine.advance(1 / 60);

    expect(position(engine)).toEqual({ x: 10.4, y: 7.6, z: 0 });
  });

  it("usePixelPerfect outside a system or actor factory throws CORE:OUTSIDE_SYSTEM_CONTEXT", async () => {
    const engine = await makeEngine();

    const error = await engine.run(() => thrown(() => usePixelPerfect()));

    expect(error).toMatchObject({
      code: "CORE:OUTSIDE_SYSTEM_CONTEXT",
      message: expect.stringContaining("onAfterUpdate"),
    });
  });

  it("usePixelPerfect outside an engine throws a context error naming usePixelPerfect", () => {
    expect(thrown(() => usePixelPerfect())).toMatchObject({
      code: "CORE:OUTSIDE_ENGINE_CONTEXT",
      composable: "usePixelPerfect",
    });
  });
});

const WAYPOINTS: CameraWaypoint[] = [
  { position: { x: 10, y: 20, z: 0 }, duration: 1 },
  { position: { x: 30, y: 40, z: 0 }, duration: 2 },
];

const silentLog = { error: () => undefined };

function cameraOn(engine: GwenEngine): { id: EntityId; handle: Camera2DHandle } {
  const id = engine.createEntity();
  engine.addComponent(id, Camera, {});
  return { id, handle: createCamera2DHandle(id, engine, silentLog) };
}

describe("the camera2D handle on the camera-core per-engine verbs", () => {
  it("a camera path set through the camera2D handle is read back through getCameraPath on the same engine and not on a second engine", async () => {
    const engineA = await makeEngine();
    const engineB = await makeEngine();
    const a = cameraOn(engineA);
    const b = cameraOn(engineB);
    expect(a.id).toBe(b.id);

    expect(thrown(() => a.handle.playPath(WAYPOINTS, { loop: true }))).toBeUndefined();

    expect(getCameraPath(engineA, a.id)).toEqual({
      waypoints: WAYPOINTS,
      opts: { loop: true },
      elapsed: 0,
    });
    expect(getCameraPath(engineB, b.id)).toBeUndefined();
  });

  it("playPath replaces the path of the same camera and leaves another camera alone", async () => {
    const engine = await makeEngine();
    const first = cameraOn(engine);
    const second = cameraOn(engine);
    const replacement: CameraWaypoint[] = [{ position: { x: 1, y: 2, z: 0 }, duration: 3 }];
    const other: CameraWaypoint[] = [{ position: { x: 7, y: 8, z: 0 }, duration: 5 }];

    expect(thrown(() => first.handle.playPath(WAYPOINTS))).toBeUndefined();
    expect(thrown(() => second.handle.playPath(other))).toBeUndefined();
    expect(thrown(() => first.handle.playPath(replacement))).toBeUndefined();

    expect(getCameraPath(engine, first.id)?.waypoints).toEqual(replacement);
    expect(getCameraPath(engine, second.id)?.waypoints).toEqual(other);
  });

  it("follow drops the path stored for the camera", async () => {
    const engine = await targetEngine();
    const { id, handle } = cameraOn(engine);
    setCameraPath(engine, id, { waypoints: WAYPOINTS, opts: {}, elapsed: 0.5 });

    expect(thrown(() => handle.follow(targetAt(engine, 0, 0)))).toBeUndefined();

    expect(getCameraPath(engine, id)).toBeUndefined();
  });

  it("setPosition drops the path stored for the camera", async () => {
    const engine = await makeEngine();
    const { id, handle } = cameraOn(engine);
    setCameraPath(engine, id, { waypoints: WAYPOINTS, opts: {}, elapsed: 0.5 });

    expect(thrown(() => handle.setPosition(5, 6))).toBeUndefined();

    expect(getCameraPath(engine, id)).toBeUndefined();
  });

  it("setViewport through the handle is read back through getCameraViewport on the same engine only", async () => {
    const engineA = await makeEngine();
    const engineB = await makeEngine();
    engineA.inject("viewportManager").set("minimap", { x: 0, y: 0, width: 0.2, height: 0.2 });
    const a = cameraOn(engineA);
    const b = cameraOn(engineB);
    expect(a.id).toBe(b.id);
    setCameraViewport(engineB, b.id, "main");

    expect(thrown(() => a.handle.setViewport("minimap"))).toBeUndefined();

    expect(getCameraViewport(engineA, a.id)).toBe("minimap");
    expect(getCameraViewport(engineB, b.id)).toBe("main");
  });
});

describe("use2DCamera on the camera-core per-engine verbs", () => {
  it("use2DCamera binds the camera to its viewport on the engine that created it", async () => {
    const engineA = await makeEngine();
    const engineB = await makeEngine();
    engineA.inject("viewportManager").set("hud", { x: 0, y: 0, width: 1, height: 0.1 });
    const HudCameraSystem = defineSystem("HudCameraSystem", () => {
      use2DCamera({ viewport: "hud" });
    });

    expect(await rejection(engineA.use(HudCameraSystem()))).toBeUndefined();

    const cameras = [...engineA.createLiveQuery([Camera])].map((camera) => camera.id);
    expect(cameras).toHaveLength(1);
    const cameraId = theOnly(cameras);
    expect(engineB.createEntity()).toBe(cameraId);
    expect(getCameraViewport(engineA, cameraId)).toBe("hud");
    expect(getCameraViewport(engineB, cameraId)).toBeUndefined();
  });
});
