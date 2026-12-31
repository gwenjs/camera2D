/** A handle called while a query loop is open: the engine holds back what it changes. Real engine. */
import {
  Camera,
  CameraBounds,
  CameraPath,
  CameraShake,
  FollowTarget,
  clearCameraShake,
  getCameraPath,
  getCameraViewport,
} from "@gwenjs/camera-core";
import { GwenError } from "@gwenjs/schema";
import type { EntityId } from "@gwenjs/schema";
import { afterEach, describe, expect, it } from "vitest";
import { withCleanup } from "#gwen/core";
import type { GwenEngine } from "#gwen/core";
import { Camera2DPlugin } from "../src/plugin.js";
import type { Camera2DHandle, Use2DCameraOpts } from "../src/types.js";
import { use2DCamera } from "../src/use-2d-camera.js";
import { stopEngines, theOnly } from "./support/engines.js";
import { bootEngine, targetAt } from "./support/targets.js";

afterEach(stopEngines);

const WAY = [{ position: { x: 5, y: 6, z: 0 }, duration: 1 }];

/** Whether a call throws `CAMERA:NOT_A_CAMERA` on an entity that lost its `Camera`, and on a destroyed one. */
interface Refuses {
  removed: boolean;
  destroyed: boolean;
}
/** The call writes the `Camera` itself. A cleanup can call it on a destroyed one. */
const NO_CAMERA: Refuses = { removed: true, destroyed: false };
const NOT_LIVE: Refuses = { removed: true, destroyed: true };
/** The call writes no `Camera`. */
const NEVER: Refuses = { removed: false, destroyed: false };

/** Every call of the handle that writes. */
const calls: {
  call: keyof Camera2DHandle;
  refuses: Refuses;
  /** What the camera does first, so that the call changes something. */
  before?(handle: Camera2DHandle): void;
  run(handle: Camera2DHandle, target: EntityId): void;
}[] = [
  {
    call: "activate",
    refuses: NO_CAMERA,
    before: (handle) => handle.deactivate(),
    run: (handle) => handle.activate(),
  },
  { call: "deactivate", refuses: NO_CAMERA, run: (handle) => handle.deactivate() },
  { call: "setZoom", refuses: NO_CAMERA, run: (handle) => handle.setZoom(2) },
  { call: "setPosition", refuses: NOT_LIVE, run: (handle) => handle.setPosition(5, 6) },
  {
    call: "follow",
    refuses: NOT_LIVE,
    run: (handle, target) => handle.follow(target, { lerp: 0.5 }),
  },
  { call: "playPath", refuses: NOT_LIVE, run: (handle) => handle.playPath(WAY) },
  { call: "shake", refuses: NOT_LIVE, run: (handle) => handle.shake(0.5) },
  { call: "setBounds", refuses: NEVER, run: (handle) => handle.setBounds({ maxX: 4 }) },
  { call: "setViewport", refuses: NEVER, run: (handle) => handle.setViewport("side") },
];

const camerasOf = (engine: GwenEngine): EntityId[] =>
  [...engine.createLiveQuery([Camera])].map((camera) => camera.id);

function cameraOn(engine: GwenEngine, opts?: Use2DCameraOpts): Camera2DHandle {
  const [handle] = engine.run(() => withCleanup(() => use2DCamera(opts)));
  return handle;
}

/** A camera at 1, 2 that was drawn once, its entity, and a target. */
async function setup() {
  const engine = await bootEngine();
  await engine.use(Camera2DPlugin());
  engine.inject("viewportManager").set("side", { x: 0, y: 0, width: 1, height: 1 });
  const target = targetAt(engine, 50, 0);
  const handle = cameraOn(engine, { position: { x: 1, y: 2 } });
  await engine.advance(1 / 60);
  return { engine, handle, target, id: theOnly(camerasOf(engine)) };
}

/** Runs `body` once, in an open query loop or not. */
function run<T>(engine: GwenEngine, where: "in a loop" | "out of a loop", body: () => T): T {
  if (where === "out of a loop") return body();
  for (const _chunk of engine.createQuery([Camera])) return body();
  throw new Error("the loop did not run");
}

/** The code of what `body` throws, or `"taken"`. */
function codeOf(body: () => void): string {
  try {
    body();
    return "taken";
  } catch (error) {
    if (error instanceof GwenError) return error.code;
    throw error;
  }
}

/** All that a call can leave on a camera. */
function stateOf(engine: GwenEngine, id: EntityId) {
  const parts = [Camera, CameraBounds, CameraPath, CameraShake, FollowTarget];
  return {
    rows: parts.map((part) => engine.getComponent(id, part)),
    path: getCameraPath(engine, id)?.waypoints,
    viewport: getCameraViewport(engine, id),
  };
}

/** What `call` leaves on a camera like the one of `setup`, with no loop open. */
async function stateWithNoLoop(row: (typeof calls)[number]) {
  const { engine, handle, target, id } = await setup();
  row.before?.(handle);
  const before = stateOf(engine, id);
  row.run(handle, target);
  const after = stateOf(engine, id);
  expect(after).not.toEqual(before);
  return after;
}

describe.each(["in a loop", "out of a loop"] as const)("a camera lost %s", (where) => {
  it.each(calls)("$call after its Camera is removed", async ({ refuses, before, run: call }) => {
    const { engine, handle, target, id } = await setup();
    before?.(handle);
    const code = run(engine, where, () => {
      engine.removeComponent(id, Camera);
      return codeOf(() => call(handle, target));
    });

    expect(code).toBe(refuses.removed ? "CAMERA:NOT_A_CAMERA" : "taken");
    expect(engine.getComponent(id, Camera)).toBeUndefined();
  });

  it.each(calls)("$call after it is destroyed", async ({ refuses, before, run: call }) => {
    const { engine, handle, target, id } = await setup();
    before?.(handle);
    const code = run(engine, where, () => {
      engine.destroyEntity(id);
      return codeOf(() => call(handle, target));
    });

    expect(code).toBe(refuses.destroyed ? "CAMERA:NOT_A_CAMERA" : "taken");
    expect(camerasOf(engine)).toEqual([]);
  });
});

describe("a camera that a loop holds back", () => {
  it.each(calls)("$call on a camera made there does what it does out of a loop", async (row) => {
    const { engine, target, id: first } = await setup();
    run(engine, "in a loop", () => {
      const handle = cameraOn(engine, { position: { x: 1, y: 2 } });
      row.before?.(handle);
      row.run(handle, target);
    });

    const made = camerasOf(engine).filter((id) => id !== first);
    expect(stateOf(engine, theOnly(made))).toEqual(await stateWithNoLoop(row));
  });

  it.each(calls)(
    "$call on a Camera put back there does what it does out of a loop",
    async (row) => {
      const { engine, handle, target, id } = await setup();
      row.before?.(handle);
      const camera = engine.getComponent(id, Camera);
      cameraOn(engine); // the loop needs a camera to run on
      engine.removeComponent(id, Camera);
      run(engine, "in a loop", () => {
        engine.addComponent(id, Camera, { ...camera });
        row.run(handle, target);
      });

      expect(stateOf(engine, id)).toEqual(await stateWithNoLoop(row));
    },
  );

  it("use2DCamera({ follow }) there makes the camera it makes out of a loop", async () => {
    const { engine, target, id: first } = await setup();
    const others = (known: EntityId[]) => camerasOf(engine).filter((id) => !known.includes(id));
    cameraOn(engine, { follow: target, lerp: 0.5 });
    const second = theOnly(others([first]));
    run(engine, "in a loop", () => cameraOn(engine, { follow: target, lerp: 0.5 }));

    const third = theOnly(others([first, second]));
    expect(stateOf(engine, third)).toEqual(stateOf(engine, second));
  });

  it("two shakes there add up, and the second keeps the options of the first", async () => {
    const { engine, handle, id } = await setup();
    run(engine, "in a loop", () => {
      handle.shake(0.25, { decay: 0.5, maxOffset: { x: 40, y: 12 } });
      handle.shake(0.5);
    });

    const shake = { trauma: 0.75, decay: 0.5, maxX: 40, maxY: 12 };
    expect(engine.getComponent(id, CameraShake)).toMatchObject(shake);
  });

  it("a shake after clearCameraShake there keeps the options of the first", async () => {
    const { engine, handle, id } = await setup();
    run(engine, "in a loop", () => {
      handle.shake(1, { decay: 0.5, maxOffset: { x: 40, y: 12 } });
      clearCameraShake(engine, id);
      handle.shake(0.25);
    });

    const shake = { trauma: 0.25, decay: 0.5, maxX: 40, maxY: 12 };
    expect(engine.getComponent(id, CameraShake)).toMatchObject(shake);
  });
});
