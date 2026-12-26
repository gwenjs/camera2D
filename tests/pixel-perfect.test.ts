import type { GwenEngine } from "#gwen/core";
import { defineSystem } from "#gwen/system";
import { readCameraPose } from "@gwenjs/renderer-core";
import type { CameraState } from "@gwenjs/renderer-core";
import { afterEach, describe, expect, it } from "vitest";
import { snapCameraToPixels, usePixelPerfect } from "../src/pixel-perfect.js";
import { makeEngine, rejection, stopEngines } from "./support/engines.js";

afterEach(stopEngines);

function cameraState(viewportId: string, x: number, y: number, active = true): CameraState {
  return {
    worldTransform: { position: { x, y, z: 5 }, rotation: { x: 0, y: 0, z: 0.5 } },
    projection: { type: "orthographic", zoom: 1.5, near: -1, far: 1 },
    viewportId,
    active,
    priority: 3,
  };
}

function hudState(x: number, y: number, active = true): CameraState {
  return cameraState("hud", x, y, active);
}

async function engineWithHudPixelPerfect(): Promise<GwenEngine> {
  const engine = await makeEngine();
  engine.inject("viewportManager").set("hud", { x: 0, y: 0, width: 1, height: 0.1 });
  const HudPixelPerfect = defineSystem("HudPixelPerfect", () => {
    usePixelPerfect("hud");
  });
  expect(await rejection(engine.use(HudPixelPerfect()))).toBeUndefined();
  return engine;
}

describe("pixel-perfect runtime", () => {
  it("snapCameraToPixels rounds x and y while preserving z and metadata", () => {
    const state: CameraState & { custom: { preserved: boolean } } = {
      worldTransform: {
        position: { x: 12.4, y: -3.6, z: 9.25 },
        rotation: { x: 1, y: 2, z: 3 },
      },
      projection: { type: "orthographic", zoom: 2, near: -1, far: 1 },
      viewportId: "hud",
      active: true,
      priority: 7,
      custom: { preserved: true },
    };

    const snapped = snapCameraToPixels(state);

    expect(snapped).not.toBe(state);
    expect(snapped.worldTransform).not.toBe(state.worldTransform);
    expect(snapped.worldTransform.position).toEqual({ x: 12, y: -4, z: 9.25 });
    expect(snapped.worldTransform.rotation).toBe(state.worldTransform.rotation);
    expect(snapped.projection).toBe(state.projection);
    expect(snapped.priority).toBe(7);
    expect(snapped.active).toBe(true);
    expect(snapped.viewportId).toBe("hud");
    expect(Reflect.get(snapped, "custom")).toBe(state.custom);
  });

  it("usePixelPerfect registers an after-update callback", async () => {
    const engine = await makeEngine();
    engine.inject("cameraManager").set("main", cameraState("main", 0.4, 0.6));
    expect(
      await rejection(
        engine.use(
          defineSystem("MainPixelPerfect", () => {
            usePixelPerfect();
          })(),
        ),
      ),
    ).toBeUndefined();
    expect(engine.inject("cameraManager").get("main")?.worldTransform.position).toEqual({
      x: 0.4,
      y: 0.6,
      z: 5,
    });

    await engine.advance(1 / 60);

    expect(engine.inject("cameraManager").get("main")?.worldTransform.position).toEqual({
      x: 0,
      y: 1,
      z: 5,
    });
  });

  it("snaps the active camera state for the viewport on each after-update callback", async () => {
    const engine = await engineWithHudPixelPerfect();
    engine.inject("cameraManager").set("hud", hudState(8.8, 15.2));

    await engine.advance(1 / 60);

    expect(engine.inject("cameraManager").get("hud")).toEqual({
      ...hudState(9, 15),
      pixelPerfect: true,
    });

    engine.inject("cameraManager").set("hud", hudState(1.4, 2.4));
    await engine.advance(1 / 60);

    expect(engine.inject("cameraManager").get("hud")?.worldTransform.position).toEqual({
      x: 1,
      y: 2,
      z: 5,
    });
  });

  it("ignores an absent camera state", async () => {
    const engine = await engineWithHudPixelPerfect();
    const errors: unknown[] = [];
    const stopRecording = engine.errors.on((event) => errors.push(event));

    await engine.advance(1 / 60);
    stopRecording();

    expect(errors).toEqual([]);
    expect(engine.inject("cameraManager").get("hud")).toBeUndefined();
  });

  it("ignores inactive camera state", async () => {
    const engine = await engineWithHudPixelPerfect();
    engine.inject("cameraManager").set("hud", hudState(1.2, 2.6, false));

    await engine.advance(1 / 60);

    expect(engine.inject("cameraManager").get("hud")?.worldTransform.position).toEqual({
      x: 1.2,
      y: 2.6,
      z: 5,
    });
  });

  it("draws a camera on whole pixels between two steps", async () => {
    const engine = await makeEngine(60);
    const cameras = engine.inject("cameraManager");
    let step = 0;
    engine.hooks.hook("engine:update", () => {
      step += 1;
      cameras.clearFrame();
      cameras.set("main", cameraState("main", 5 * step, 5 * step));
    });
    const drawn: number[][] = [];
    engine.hooks.hook("engine:render", () => {
      const state = cameras.get("main");
      if (state === undefined) return;
      const [x, y] = readCameraPose(engine, state);
      drawn.push([x, y]);
    });
    expect(
      await rejection(
        engine.use(
          defineSystem("MainPixelPerfect", () => {
            usePixelPerfect();
          })(),
        ),
      ),
    ).toBeUndefined();

    await engine.startExternal();
    for (let frame = 0; frame < 8; frame += 1) {
      await engine.advance(1 / 120);
    }

    expect(drawn.slice(3)).toEqual([
      [8, 8],
      [10, 10],
      [13, 13],
      [15, 15],
    ]);
  });
});
