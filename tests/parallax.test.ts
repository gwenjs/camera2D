import type { GwenEngine } from "@gwenjs/core";
import { createEngine } from "@gwenjs/core/node";
import { defineSystem } from "@gwenjs/core/system";
import { RENDERER_CONTRACT_VERSION, RenderHostPlugin } from "@gwenjs/renderer-core";
import type { LayerDef, RendererService } from "@gwenjs/renderer-core";
import { afterEach, describe, expect, it } from "vitest";
import { useParallax } from "../src/index.js";
import type { ParallaxLayer } from "../src/index.js";
import { makeEngine, rejection, stopEngines, thrown } from "./support/engines.js";

const bare: GwenEngine[] = [];

afterEach(async () => {
  await stopEngines();
  while (bare.length > 0) {
    await bare.pop()?.stop();
  }
});

/** A renderer service with the given layers; nothing is drawn (no DOM in this suite). */
function rendererWith(name: string, layers: Record<string, LayerDef>): RendererService {
  return {
    name,
    contractVersion: RENDERER_CONTRACT_VERSION,
    layers,
    mount: () => undefined,
    unmount: () => undefined,
    resize: () => undefined,
    getLayerElement: () => {
      throw new Error("no DOM in this suite");
    },
  };
}

function parallaxSystem(layers: readonly ParallaxLayer[]) {
  return defineSystem("ParallaxSystem", () => {
    useParallax(layers);
  })();
}

describe("useParallax on the layer manager", () => {
  it("useParallax records the factor through layerManager.setParallax", async () => {
    const engine = await makeEngine();
    const background: LayerDef = { order: 0 };
    engine.inject("layerManager").register(rendererWith("renderer:test", { background }));

    expect(
      await rejection(
        engine.use(parallaxSystem([{ layer: "background", factor: { x: 0.5, y: 0.25 } }])),
      ),
    ).toBeUndefined();

    expect(background.parallax).toEqual({ x: 0.5, y: 0.25 });
  });

  it("useParallax records each entry on its own layer", async () => {
    const engine = await makeEngine();
    const background: LayerDef = { order: 0 };
    const foreground: LayerDef = { order: 1 };
    engine
      .inject("layerManager")
      .register(rendererWith("renderer:test", { background, foreground }));

    expect(
      await rejection(
        engine.use(
          parallaxSystem([
            { layer: "background", factor: { x: 0.5, y: 0.25 } },
            { layer: "foreground", factor: { x: 2, y: 3 } },
          ]),
        ),
      ),
    ).toBeUndefined();

    expect(background.parallax).toEqual({ x: 0.5, y: 0.25 });
    expect(foreground.parallax).toEqual({ x: 2, y: 3 });
  });

  it("without layerManager useParallax does nothing and throws nothing", async () => {
    const engine = await createEngine({ maxEntities: 100 });
    bare.push(engine);

    expect(
      await rejection(
        engine.use(parallaxSystem([{ layer: "background", factor: { x: 0.5, y: 0.5 } }])),
      ),
    ).toBeUndefined();
  });

  it("a layer no renderer declares rejects RENDERER:UNKNOWN_LAYER", async () => {
    const engine = await makeEngine();

    expect(
      await rejection(engine.use(parallaxSystem([{ layer: "nope", factor: { x: 1, y: 1 } }]))),
    ).toMatchObject({
      code: "RENDERER:UNKNOWN_LAYER",
      message: expect.stringContaining('"nope"'),
    });
  });

  it("a factor written on engine A leaves the layer of engine B untouched", async () => {
    const engineA = await makeEngine();
    const engineB = await makeEngine();
    const layerA: LayerDef = { order: 0 };
    const layerB: LayerDef = { order: 0 };
    engineA.inject("layerManager").register(rendererWith("renderer:test", { background: layerA }));
    engineB.inject("layerManager").register(rendererWith("renderer:test", { background: layerB }));

    expect(
      await rejection(
        engineA.use(parallaxSystem([{ layer: "background", factor: { x: 2, y: 3 } }])),
      ),
    ).toBeUndefined();

    expect(layerA.parallax).toEqual({ x: 2, y: 3 });
    expect(layerB.parallax).toBeUndefined();
  });

  it("useParallax outside an engine throws a context error naming useParallax", () => {
    expect(thrown(() => useParallax([]))).toMatchObject({
      code: "CORE:OUTSIDE_ENGINE_CONTEXT",
      composable: "useParallax",
    });
  });
});
