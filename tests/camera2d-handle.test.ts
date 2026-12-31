import {
  Camera,
  CameraBounds,
  CameraEmptyPathError,
  CameraPath,
  CameraShake,
  CameraViewportNotFoundError,
  FollowTarget,
  getCameraPath,
  getCameraViewport,
  setCameraPath,
} from "@gwenjs/camera-core";
import type { CameraWaypoint } from "@gwenjs/camera-core";
import { unpackEntityId } from "@gwenjs/schema";
import type { EntityId } from "@gwenjs/schema";
import type { GwenEngine } from "#gwen/core";
import { afterEach, describe, expect, it } from "vitest";
import { createCamera2DHandle } from "../src/camera2d-handle.js";
import { makeEngine, stopEngines, thrown } from "./support/engines.js";
import { targetAt, targetEngine } from "./support/targets.js";

afterEach(stopEngines);

type LoggedError = { message: string; meta: { code?: string } | undefined };

function recordingLog() {
  const errors: LoggedError[] = [];
  return {
    errors,
    error: (message: string, meta?: { code?: string }) => {
      errors.push({ message, meta });
    },
  };
}

function seedCamera(engine: GwenEngine): EntityId {
  const id = engine.createEntity();
  engine.addComponent(id, Camera, {
    active: 0,
    priority: 0,
    x: 0,
    y: 0,
    z: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    projectionType: 0,
    zoom: 1,
    fov: 0,
    near: 0,
    far: 0,
  });
  return id;
}

const PATH: CameraWaypoint[] = [{ position: { x: 1, y: 2, z: 0 }, duration: 1 }];

describe("createCamera2DHandle", () => {
  it("follow() defaults lerp to 0.1 and clears active camera paths", async () => {
    const engine = await targetEngine();
    const cameraId = seedCamera(engine);
    const targetId = targetAt(engine, 0, 0);
    engine.addComponent(cameraId, CameraPath, { index: 3, progress: 0.5 });
    setCameraPath(engine, cameraId, { waypoints: PATH, opts: {}, elapsed: 0.25 });
    const handle = createCamera2DHandle(cameraId, engine, recordingLog());

    handle.follow(targetId, { offset: { x: 8, y: -3 } });

    const follow = engine.getComponent(cameraId, FollowTarget);
    expect(follow?.entityId).toEqual(unpackEntityId(targetId));
    expect(follow?.lerp).toBeCloseTo(0.1, 6);
    expect(follow).toMatchObject({ offsetX: 8, offsetY: -3, offsetZ: 0 });
    expect(engine.hasComponent(cameraId, CameraPath)).toBe(false);
    expect(getCameraPath(engine, cameraId)).toBeUndefined();
  });

  it("setPosition() clears follow/path behavior and updates the camera position", async () => {
    const engine = await makeEngine();
    const cameraId = seedCamera(engine);
    engine.addComponent(cameraId, FollowTarget, {
      entityId: unpackEntityId(engine.createEntity()),
      lerp: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
    });
    engine.addComponent(cameraId, CameraPath, { index: 1, progress: 0.2 });
    setCameraPath(engine, cameraId, { waypoints: PATH, opts: {}, elapsed: 0.25 });
    const handle = createCamera2DHandle(cameraId, engine, recordingLog());

    handle.setPosition(12, 34);

    expect(engine.hasComponent(cameraId, FollowTarget)).toBe(false);
    expect(engine.hasComponent(cameraId, CameraPath)).toBe(false);
    expect(getCameraPath(engine, cameraId)).toBeUndefined();
    expect(engine.getComponent(cameraId, Camera)).toMatchObject({ x: 12, y: 34 });
  });

  it("playPath() throws and logs when called with an empty path", async () => {
    const engine = await makeEngine();
    const cameraId = seedCamera(engine);
    const log = recordingLog();
    const handle = createCamera2DHandle(cameraId, engine, log);

    const error = thrown(() => handle.playPath([]));

    expect(error).toBeInstanceOf(CameraEmptyPathError);
    expect(error).toMatchObject({ code: "CAMERA:EMPTY_PATH" });
    expect(log.errors).toEqual([
      {
        message: error instanceof Error && error.message,
        meta: expect.objectContaining({ code: "CAMERA:EMPTY_PATH" }),
      },
    ]);
    expect(getCameraPath(engine, cameraId)).toBeUndefined();
  });

  it("playPath() stores path data, adds CameraPath, and removes FollowTarget", async () => {
    const engine = await makeEngine();
    const cameraId = seedCamera(engine);
    engine.addComponent(cameraId, FollowTarget, {
      entityId: unpackEntityId(engine.createEntity()),
      lerp: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
    });
    const handle = createCamera2DHandle(cameraId, engine, recordingLog());
    const waypoints: CameraWaypoint[] = [
      { position: { x: 10, y: 20, z: 0 }, duration: 1 },
      { position: { x: 30, y: 40, z: 0 }, duration: 2, zoom: 2 },
    ];

    handle.playPath(waypoints, { loop: true });

    expect(engine.hasComponent(cameraId, FollowTarget)).toBe(false);
    expect(engine.getComponent(cameraId, CameraPath)).toEqual({ index: 0, progress: 0 });
    expect(getCameraPath(engine, cameraId)).toEqual({
      waypoints,
      opts: { loop: true },
      elapsed: 0,
    });
  });

  it("setZoom(), setBounds(), activate(), and deactivate() mutate camera state", async () => {
    const engine = await makeEngine();
    const cameraId = seedCamera(engine);
    const handle = createCamera2DHandle(cameraId, engine, recordingLog());

    handle.setZoom(2.5);
    handle.setBounds({ x: 5, y: 6, width: 7, height: 8 });
    expect(engine.getComponent(cameraId, CameraBounds)).toMatchObject({
      minX: 5,
      minY: 6,
      minZ: 0,
      maxX: 12,
      maxY: 14,
      maxZ: 0,
    });

    handle.activate();
    expect(engine.getComponent(cameraId, Camera)).toMatchObject({ zoom: 2.5, active: 1 });

    handle.deactivate();
    handle.setBounds(null);

    expect(engine.getComponent(cameraId, Camera)).toMatchObject({ zoom: 2.5, active: 0 });
    expect(engine.hasComponent(cameraId, CameraBounds)).toBe(false);
  });

  it("shake() clamps trauma and preserves support fields on updates", async () => {
    const engine = await makeEngine();
    const cameraId = seedCamera(engine);
    const handle = createCamera2DHandle(cameraId, engine, recordingLog());

    handle.shake(0.6);

    const initialShake = engine.getComponent(cameraId, CameraShake);
    expect(initialShake?.trauma).toBeCloseTo(0.6, 6);
    expect(initialShake?.decay).toBeGreaterThan(0);
    expect(initialShake?.maxX).toBeGreaterThan(0);
    expect(initialShake?.maxY).toBeGreaterThan(0);

    engine.addComponent(cameraId, CameraShake, { trauma: 0.4, decay: 0.5, maxX: 2, maxY: 3 });

    handle.shake(0.8);

    const shake = engine.getComponent(cameraId, CameraShake);
    expect(shake).toBeDefined();
    expect(shake).toMatchObject({ trauma: 1, decay: 0.5, maxX: 2, maxY: 3 });

    // Any other field of the component (e.g. 3D shake axes) keeps its zero default.
    const extraFields = Object.entries(shake ?? {}).filter(
      ([key]) => !["trauma", "decay", "maxX", "maxY"].includes(key),
    );
    expect(extraFields.every(([, v]) => v === 0)).toBe(true);
  });

  it("setViewport() rejects unknown viewports and records known viewport ids", async () => {
    const engine = await makeEngine();
    const cameraId = seedCamera(engine);
    const log = recordingLog();
    const handle = createCamera2DHandle(cameraId, engine, log);

    const error = thrown(() => handle.setViewport("nowhere"));

    expect(error).toBeInstanceOf(CameraViewportNotFoundError);
    expect(error).toMatchObject({ code: "CAMERA:VIEWPORT_NOT_FOUND" });
    expect(log.errors).toHaveLength(1);
    expect(getCameraViewport(engine, cameraId)).toBeUndefined();

    handle.setViewport("main");

    expect(getCameraViewport(engine, cameraId)).toBe("main");
  });
});
