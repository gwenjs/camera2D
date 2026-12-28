import { ScreenPlugin, StaticSizeProvider, writeCameraViews } from "@gwenjs/renderer-core";
import type { RenderView } from "@gwenjs/renderer-core";
import { afterEach, describe, expect, it } from "vitest";
import { stopEngines } from "./support/engines.js";
import { bootEngine, cameraFor } from "./support/targets.js";

afterEach(stopEngines);

/** The matrices a renderer draws the `main` viewport with. */
async function mainView(): Promise<RenderView> {
  const engine = await bootEngine();
  await engine.use(ScreenPlugin({ sizeProvider: StaticSizeProvider({ width: 800, height: 600 }) }));
  await cameraFor(engine, "FlatCamera", { zoom: 2, position: { x: 30, y: 40 } });
  await engine.advance(1 / 60);
  const view: RenderView = {
    viewportId: "",
    eye: "none",
    viewMatrix: new Float32Array(16),
    projectionMatrix: new Float32Array(16),
    pixelRect: { x: 0, y: 0, width: 0, height: 0 },
  };
  expect(writeCameraViews(engine, [view])).toBe(1);
  return view;
}

/** Clip depth of the world point at `z` on the axis of the camera. A GPU cuts what is outside -1 to 1. */
function depthOf(view: RenderView, z: number): number {
  const at = (matrix: Float32Array, index: number): number => matrix[index] ?? Number.NaN;
  const seen =
    at(view.viewMatrix, 2) * 30 +
    at(view.viewMatrix, 6) * 40 +
    at(view.viewMatrix, 10) * z +
    at(view.viewMatrix, 14);
  return at(view.projectionMatrix, 10) * seen + at(view.projectionMatrix, 14);
}

describe("use2DCamera and objects with a depth", () => {
  it("an object 100 units deep is not cut, whether it is centred on the plane or stands on it", async () => {
    const view = await mainView();

    for (const z of [-100, -50, 0, 50, 100]) {
      expect(Math.abs(depthOf(view, z)), `depth at z ${z}`).toBeLessThan(1);
    }
  });

  it("the cut is 1000 units in front of the plane and behind it", async () => {
    const view = await mainView();

    expect(depthOf(view, 1000)).toBeCloseTo(-1, 5);
    expect(depthOf(view, -1000)).toBeCloseTo(1, 5);
    expect(Math.abs(depthOf(view, 1001))).toBeGreaterThan(1);
    expect(Math.abs(depthOf(view, -1001))).toBeGreaterThan(1);
  });
});
