import type { GwenEngine } from "@gwenjs/core";
import { afterEach, describe, expect, it } from "vitest";
import { stopEngines, thrown } from "./support/engines.js";
import { bootEngine, cameraFor, mainState } from "./support/targets.js";

afterEach(stopEngines);

const STEP = 1 / 60;

/** Advances `frames` steps and returns the largest |x|, |y| and |roll| the camera `main` showed. */
async function peaks(engine: GwenEngine, frames: number) {
  const peak = { x: 0, y: 0, roll: 0 };
  for (let frame = 0; frame < frames; frame += 1) {
    await engine.advance(STEP);
    const state = mainState(engine);
    peak.x = Math.max(peak.x, Math.abs(state.x));
    peak.y = Math.max(peak.y, Math.abs(state.y));
    peak.roll = Math.max(peak.roll, Math.abs(state.roll));
  }
  return peak;
}

describe("camera2D shake", () => {
  it("shake(1) moves the rendered camera by more than 5 px and at most 20 px over the first 10 frames", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "ShakeDefault");

    handle.shake(1);
    const peak = await peaks(engine, 10);

    expect(Math.max(peak.x, peak.y)).toBeGreaterThan(5);
    expect(Math.max(peak.x, peak.y)).toBeLessThanOrEqual(20);
  });

  it("shake(1, { maxOffset: { x: 40, y: 0 } }) never moves the camera on y and moves it on x by more than 20 px", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "ShakeAxis");

    handle.shake(1, { maxOffset: { x: 40, y: 0 } });
    const peak = await peaks(engine, 10);

    expect(peak.y).toBe(0);
    expect(peak.x).toBeGreaterThan(20);
    expect(peak.x).toBeLessThanOrEqual(40);
  });

  it("shake(1, { maxOffset: 3 }) keeps both axes within 3 px and moves them by more than 1 px", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "ShakeSquare");

    handle.shake(1, { maxOffset: 3 });
    const peak = await peaks(engine, 10);

    expect(Math.max(peak.x, peak.y)).toBeGreaterThan(1);
    expect(Math.max(peak.x, peak.y)).toBeLessThanOrEqual(3);
  });

  it("shake(0.5, { decay: 4 }) is over after 0.125 s", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "ShakeDecay");

    handle.shake(0.5, { decay: 4 });
    const during = await peaks(engine, 8);
    // Trauma reaches 0 at 0.125 s, but a frame offsets with the trauma before its decay
    // (node_modules/@gwenjs/camera-core/dist/index.js:373): frame 8 still moves, frame 9 is the first at rest.
    const after = await peaks(engine, 6);

    expect(Math.max(during.x, during.y)).toBeGreaterThan(0);
    expect(after).toEqual({ x: 0, y: 0, roll: 0 });
  });

  it("a second shake without options keeps the amplitude of the first", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "ShakeKeeps");

    handle.shake(0.1, { maxOffset: 40 });
    handle.shake(0.9);
    const peak = await peaks(engine, 10);

    expect(Math.max(peak.x, peak.y)).toBeGreaterThan(20);
  });

  it("shake(1, { maxAngle: 0.2 }) rolls the rendered camera by more than 0.02 rad and at most 0.2 rad", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "ShakeRoll");

    handle.shake(1, { maxAngle: 0.2 });
    const peak = await peaks(engine, 10);

    expect(peak.roll).toBeGreaterThan(0.02);
    expect(peak.roll).toBeLessThanOrEqual(0.2);
  });

  it("shake rejects a maxAngle above PI with CAMERA:INVALID_SHAKE_OPTIONS and accepts PI", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "ShakeBadRoll");
    const flatEngine = await bootEngine();
    const flat = await cameraFor(flatEngine, "ShakeFlatRoll");

    const error = thrown(() => handle.shake(1, { maxAngle: Math.PI + 0.01 }));
    const edge = thrown(() => handle.shake(1, { maxAngle: Math.PI }));
    const edgePeak = await peaks(engine, 10);
    const zero = thrown(() => flat.shake(1, { maxAngle: 0 }));
    const zeroPeak = await peaks(flatEngine, 10);

    expect(error).toMatchObject({
      code: "CAMERA:INVALID_SHAKE_OPTIONS",
      message: expect.stringContaining(
        `shake: "maxAngle" must be a finite number from 0 to PI (${Math.PI}). Received ${Math.PI + 0.01}.`,
      ),
    });
    expect(edge).toBeUndefined();
    expect(edgePeak.roll).toBeGreaterThan(0);
    expect(edgePeak.roll).toBeLessThanOrEqual(Math.PI);
    expect(zero).toBeUndefined();
    expect(Math.max(zeroPeak.x, zeroPeak.y)).toBeGreaterThan(0);
    expect(zeroPeak.roll).toBe(0);
  });

  it("shake rejects a negative maxOffset with CAMERA:INVALID_SHAKE_OPTIONS and leaves no shake", async () => {
    const engine = await bootEngine();
    const handle = await cameraFor(engine, "ShakeBadOffset");

    const error = thrown(() => handle.shake(1, { maxOffset: -1 }));
    const peak = await peaks(engine, 5);

    expect(error).toMatchObject({
      code: "CAMERA:INVALID_SHAKE_OPTIONS",
      message: expect.stringContaining(
        'shake: "maxOffset" must be a finite number of 0 or more. Received -1.',
      ),
    });
    expect(peak).toEqual({ x: 0, y: 0, roll: 0 });
  });
});
