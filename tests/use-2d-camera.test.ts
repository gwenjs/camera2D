import {
  Camera,
  CameraBounds,
  CameraViewportNotFoundError,
  FollowTarget,
  getCameraViewport,
} from "@gwenjs/camera-core";
import { unpackEntityId } from "@gwenjs/schema";
import type { EntityId } from "@gwenjs/schema";
import type { GwenEngine } from "#gwen/core";
import { createEngine } from "@gwenjs/core/node";
import { defineScene, useSystem } from "#gwen/scene";
import { defineSystem } from "#gwen/system";
import { RenderHostPlugin } from "@gwenjs/renderer-core";
import { afterEach, describe, expect, it } from "vitest";
import { use2DCamera } from "../src/use-2d-camera.js";
import type { Camera2DHandle, Use2DCameraOpts } from "../src/types.js";
import { makeEngine, rejection, stopEngines } from "./support/engines.js";
import { targetAt, targetEngine } from "./support/targets.js";

afterEach(stopEngines);

/** Installs a system that calls `use2DCamera(opts)` and returns what the call produced. */
async function installCamera(engine: GwenEngine, name: string, opts?: Use2DCameraOpts) {
  let handle: Camera2DHandle | undefined;
  const system = defineSystem(name, () => {
    handle = use2DCamera(opts);
  });
  const error = await rejection(engine.use(system()));
  const ids = [...engine.createLiveQuery([Camera])].map((camera) => camera.id as EntityId);
  return { error, handle, ids };
}

describe("use2DCamera", () => {
  it("creates a camera entity with orthographic defaults and returns the camera handle", async () => {
    const engine = await makeEngine();

    const { error, handle, ids } = await installCamera(engine, "DefaultCamera");

    expect(error).toBeUndefined();
    expect(ids).toHaveLength(1);
    const id = ids[0] as EntityId;
    expect(engine.getComponent(id, Camera)).toEqual({
      active: 1,
      priority: 0,
      projectionType: 0,
      x: 0,
      y: 0,
      z: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      zoom: 1,
      fov: 1,
      near: -1,
      far: 1,
    });
    expect(getCameraViewport(engine, id)).toBe("main");
    expect(engine.hasComponent(id, FollowTarget)).toBe(false);
    expect(engine.hasComponent(id, CameraBounds)).toBe(false);
    handle?.setPosition(3, 4);
    expect(engine.getComponent(id, Camera)).toMatchObject({ x: 3, y: 4 });
  });

  it("applies viewport, zoom, position, priority, follow, and bounds options", async () => {
    const engine = await targetEngine();
    engine.inject("viewportManager").set("hud", { x: 0, y: 0, width: 1, height: 0.1 });
    const target = targetAt(engine, 0, 0);

    const { error, ids } = await installCamera(engine, "HudCamera", {
      viewport: "hud",
      priority: 4,
      zoom: 2.5,
      position: { x: 12, y: 34 },
      follow: target,
      lerp: 0.25,
      offset: { x: 8, y: -3 },
      bounds: { x: 5, y: 6, width: 7, height: 8 },
    });

    expect(error).toBeUndefined();
    const id = ids[0] as EntityId;
    expect(engine.getComponent(id, Camera)).toMatchObject({
      active: 1,
      priority: 4,
      projectionType: 0,
      x: 12,
      y: 34,
      zoom: 2.5,
    });
    expect(engine.getComponent(id, FollowTarget)).toMatchObject({
      entityId: unpackEntityId(target),
      lerp: 0.25,
      offsetX: 8,
      offsetY: -3,
      offsetZ: 0,
    });
    expect(engine.getComponent(id, CameraBounds)).toEqual({
      minX: 5,
      minY: 6,
      minZ: 0,
      maxX: 12,
      maxY: 14,
      maxZ: 0,
    });
    expect(getCameraViewport(engine, id)).toBe("hud");
  });

  it("throws when the requested viewport does not exist", async () => {
    const engine = await makeEngine();

    const { error, handle, ids } = await installCamera(engine, "UnknownViewportCamera", {
      viewport: "nowhere",
    });

    expect(error).toBeInstanceOf(CameraViewportNotFoundError);
    expect(error).toMatchObject({
      code: "CAMERA:VIEWPORT_NOT_FOUND",
      message: expect.stringContaining('"nowhere"'),
    });
    expect(handle).toBeUndefined();
    expect(ids).toEqual([]);
  });

  it("registers cleanup that destroys the entity", async () => {
    const engine = await makeEngine();
    const { ids } = await installCamera(engine, "CleanupCamera");
    const id = ids[0] as EntityId;
    expect(engine.isAlive(id)).toBe(true);

    await engine.unuse("CleanupCamera");

    expect(engine.isAlive(id)).toBe(false);
  });

  it("use2DCamera in a system factory before start returns a handle with only RenderHostPlugin", async () => {
    const engine = await createEngine({ maxEntities: 100 });
    try {
      await engine.use(RenderHostPlugin());
      let handle: Camera2DHandle | undefined;
      const EarlyCamera = defineSystem("EarlyCamera", () => {
        handle = use2DCamera();
      });
      const EarlyScene = defineScene("EarlyScene", () => {
        useSystem(EarlyCamera());
      });

      // The scene factory discovers the system, which runs its factory: both can throw.
      const error = await rejection(
        (async () => {
          const scene = engine.run(() => EarlyScene({ register: () => {} }));
          await engine.use(scene.systems[0]!);
        })(),
      );

      expect(error).toBeUndefined();
      expect(handle).toBeDefined();
      const ids = [...engine.createLiveQuery([Camera])].map((camera) => camera.id as EntityId);
      expect(ids).toHaveLength(1);
      expect(getCameraViewport(engine, ids[0] as EntityId)).toBe("main");
      expect(engine.state).toBe("idle");
    } finally {
      await engine.stop();
    }
  });
});
