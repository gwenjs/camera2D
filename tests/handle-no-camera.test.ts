/** A handle whose entity lost its `Camera`, is destroyed, or was made in a query loop. Real engine. */
import { Camera, CameraCorePlugin } from "@gwenjs/camera-core";
import type { EntityId } from "@gwenjs/schema";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineActor, onDestroy } from "#gwen/actor";
import { withCleanup } from "#gwen/core";
import type { GwenEngine } from "#gwen/core";
import { Camera2DPlugin } from "../src/plugin.js";
import type { Camera2DHandle, Use2DCameraOpts } from "../src/types.js";
import { use2DCamera } from "../src/use-2d-camera.js";
import { makeEngine, stopEngines, theOnly } from "./support/engines.js";

afterEach(async () => {
  vi.unstubAllGlobals();
  await stopEngines();
});

const STEP = 1 / 60;

/** The calls that write the `Camera` themselves, and what each one leaves in it. */
const calls: { call: string; run(handle: Camera2DHandle): void; leaves: object }[] = [
  { call: "activate", run: (handle) => handle.activate(), leaves: { active: 1 } },
  { call: "deactivate", run: (handle) => handle.deactivate(), leaves: { active: 0 } },
  { call: "setZoom", run: (handle) => handle.setZoom(2), leaves: { zoom: 2 } },
];

const camerasOf = (engine: GwenEngine): EntityId[] =>
  [...engine.createLiveQuery([Camera])].map((camera) => camera.id);

const viewOfMain = (engine: GwenEngine) => engine.inject("cameraManager").get("main");

async function bootEngine(): Promise<GwenEngine> {
  const engine = await makeEngine();
  await engine.use(CameraCorePlugin());
  await engine.use(Camera2DPlugin());
  return engine;
}

function cameraOn(engine: GwenEngine, opts?: Use2DCameraOpts): Camera2DHandle {
  const [handle] = engine.run(() => withCleanup(() => use2DCamera(opts)));
  return handle;
}

/** A camera at 1,2 that was drawn once, and its entity. */
async function drawnCamera() {
  const engine = await bootEngine();
  const handle = cameraOn(engine, { position: { x: 1, y: 2 } });
  await engine.advance(STEP);
  return { engine, handle, id: theOnly(camerasOf(engine)) };
}

describe("a call on a live entity that lost its Camera", () => {
  describe.each([
    ["dev", true],
    ["production", false],
  ])("in %s", (_mode, dev) => {
    it.each(calls)("$call throws CAMERA:NOT_A_CAMERA, and makes no camera", async (row) => {
      vi.stubGlobal("__GWEN_DEV__", dev);
      const { engine, handle, id } = await drawnCamera();
      engine.removeComponent(id, Camera);
      await engine.advance(STEP);

      expect(() => row.run(handle)).toThrow(
        expect.objectContaining({
          code: "CAMERA:NOT_A_CAMERA",
          message: expect.stringContaining(`${row.call}: entity ${id} is not a live camera`),
        }),
      );
      await engine.advance(STEP);
      expect(engine.getComponent(id, Camera)).toBeUndefined();
      expect(viewOfMain(engine)).toBeUndefined();
    });
  });
});

describe("a call on a destroyed camera", () => {
  it.each(calls)("$call says nothing and writes nothing", async ({ run }) => {
    const { engine, handle, id } = await drawnCamera();
    engine.destroyEntity(id);
    // The new entity takes the slot of the camera.
    const next = engine.createEntity();
    await engine.advance(STEP);

    expect(() => run(handle)).not.toThrow();
    await engine.advance(STEP);
    expect(engine.hasComponent(next, Camera)).toBe(false);
    expect(camerasOf(engine)).toEqual([]);
  });

  it("deactivate() in the onDestroy of an actor reports no error", async () => {
    const engine = await bootEngine();
    const errors: string[] = [];
    engine.errors.on((event) => void errors.push(event.code));
    const left: string[] = [];
    const Operator = defineActor("camera2d-test-operator", () => {
      const camera = use2DCamera();
      onDestroy(() => {
        for (const id of camerasOf(engine)) engine.destroyEntity(id);
        camera.deactivate();
        left.push("done");
      });
    });
    await engine.use(Operator._plugin);
    const operator = engine.run(() => Operator._plugin.spawn());
    await engine.advance(STEP);

    engine.run(() => Operator._plugin.despawn(operator));
    await engine.advance(STEP);

    expect(left).toEqual(["done"]);
    expect(errors).toEqual([]);
  });
});

describe("a camera made in a query loop", () => {
  it.each(calls)("takes $call in the same loop", async ({ run, leaves }) => {
    const { engine, id: first } = await drawnCamera();
    for (const _chunk of engine.createQuery([Camera])) run(cameraOn(engine));
    await engine.advance(STEP);

    const made = camerasOf(engine).filter((id) => id !== first);
    expect(engine.getComponent(theOnly(made), Camera)).toMatchObject(leaves);
  });
});

describe("a Camera put back in a query loop", () => {
  it.each(calls)(
    "refuses $call before the loop closes, and is whole after",
    async ({ call, run }) => {
      const { engine, handle, id } = await drawnCamera();
      const camera = engine.getComponent(id, Camera);
      cameraOn(engine);
      engine.removeComponent(id, Camera);
      await engine.advance(STEP);

      const codes: unknown[] = [];
      for (const _chunk of engine.createQuery([Camera])) {
        engine.addComponent(id, Camera, { ...camera });
        try {
          run(handle);
          codes.push(`${call} is taken`);
        } catch (error) {
          codes.push(error);
        }
      }
      await engine.advance(STEP);

      expect(codes).toEqual([expect.objectContaining({ code: "CAMERA:NOT_A_CAMERA" })]);
      expect(engine.getComponent(id, Camera)).toEqual(camera);
    },
  );
});
