/**
 * `use2DCamera` inside scenes (#30): the calling scope owns the camera whatever fails, the `clock`
 * option, the camera-core warning seen from a 2D game, and the camera of a sleeping scene.
 * Real engine (real WASM), the real scene runtime, the real camera-core and camera2D plugins.
 */
import { afterEach, describe, expect, it } from "vitest";
import { Camera, CameraCorePlugin, getCameraClock } from "@gwenjs/camera-core";
import { createRealEngine, startScenes } from "@gwenjs/core/testing";
import type { RealEngineHandle } from "@gwenjs/core/testing";
import { RenderHostPlugin } from "@gwenjs/renderer-core";
import { GwenError } from "@gwenjs/schema";
import type { EntityId, GwenLogEntry } from "@gwenjs/schema";
import { defineScene, onEnter, useScenes } from "#gwen/scene";
import type { SceneFactory } from "#gwen/scene";
import { Camera2DPlugin } from "../src/plugin.js";
import { use2DCamera } from "../src/use-2d-camera.js";
import type { Use2DCameraOpts } from "../src/types.js";
import { invalidClock } from "./support/unchecked-clock.js";

type Engine = RealEngineHandle["engine"];

const opened: RealEngineHandle[] = [];
/** The engine `world()` is building: scene factories and `onEnter` read it. */
let live: Engine | undefined;
afterEach(async () => {
  live = undefined;
  let first: unknown;
  for (const handle of opened.splice(0).reverse()) {
    try {
      await handle.dispose();
    } catch (error) {
      first ??= error;
    }
  }
  if (first !== undefined) throw first;
});

let seq = 0;
const uid = (base: string): string => `${base}-c2-${(seq += 1)}`;

interface World {
  readonly engine: Engine;
  readonly scenes: ReturnType<typeof useScenes>;
  readonly logs: GwenLogEntry[];
}

/** One real engine with camera-core and camera2D; `scenes[0]` is entered. */
async function world(scenes: SceneFactory[]): Promise<World> {
  const logs: GwenLogEntry[] = [];
  const handle = await createRealEngine({
    variant: "light",
    maxEntities: 64,
    scenes: true,
    logger: { providers: [{ handle: (entry) => void logs.push(entry) }], minLevel: "debug" },
  });
  opened.push(handle);
  const { engine } = handle;
  live = engine;
  await engine.use(RenderHostPlugin());
  await engine.use(CameraCorePlugin());
  await engine.use(Camera2DPlugin());
  await engine.startExternal();
  const main = scenes[0];
  await startScenes(engine, (r) => scenes.forEach((s) => r.register(s)), main?.sceneName);
  return { engine, scenes: engine.run(() => useScenes()), logs };
}

async function frames(engine: Engine, n: number): Promise<void> {
  for (let i = 0; i < n; i += 1) await engine.advance(1 / 60);
}

const alive = (engine: Engine): number => engine.getCapacity().entities.alive;
const cameras = (engine: Engine): EntityId[] =>
  [...engine.createLiveQuery([Camera])].map((camera) => camera.id);
const mainX = (engine: Engine): number | undefined =>
  engine.inject("cameraManager").get("main")?.worldTransform.position.x;

/** A destroyed entity: a follow target `use2DCamera` refuses after it made its entity. */
function deadEntity(engine: Engine): EntityId {
  const id = engine.createEntity();
  engine.destroyEntity(id);
  return id;
}

/** What `run` throws, or `undefined`. */
function thrown(run: () => unknown): unknown {
  try {
    run();
    return undefined;
  } catch (error) {
    return error;
  }
}

/** What a navigation rejects with, or `undefined`. */
function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => undefined,
    (error: unknown) => error,
  );
}

describe("use2DCamera in a scene", () => {
  it("a call that throws inside onEnter leaves no camera entity once the scene is gone, and the previous camera stays active", async () => {
    const A = defineScene(uid("A"), () => {
      use2DCamera({ position: { x: 40, y: 0 } });
    });
    const failing: Record<string, () => Use2DCameraOpts> = {
      // Throws before `createEntity`.
      unknownViewport: () => ({ viewport: "nowhere" }),
      // Throws after `createEntity`.
      deadFollow: () => ({ follow: deadEntity(engineNow()) }),
    };
    const scenes = Object.entries(failing).map(([name, opts]) =>
      defineScene(uid(name), () => {
        onEnter(() => {
          use2DCamera(opts());
        });
      }),
    );
    const w = await world([A, ...scenes]);
    await frames(w.engine, 2);
    const inA = { entities: alive(w.engine), cameras: cameras(w.engine).length };

    const seen: Record<string, unknown> = {};
    for (const [index, scene] of scenes.entries()) {
      const name = Object.keys(failing)[index] ?? "";
      // Second entry: the same failure leaves nothing either.
      for (const entry of [1, 2]) {
        const error = await rejection(w.scenes.replace(scene.sceneName));
        await frames(w.engine, 2);
        seen[`${name}#${entry}`] = {
          threw: error instanceof GwenError ? error.code : String(error),
          entities: alive(w.engine) - inA.entities,
          cameras: cameras(w.engine).length - inA.cameras,
          tracked: w.engine.inject("camera2d:extension").cameras().length,
          mainX: mainX(w.engine),
        };
      }
    }

    const stays = { entities: 0, cameras: 0, tracked: 1, mainX: 40 };
    expect(seen).toEqual({
      "unknownViewport#1": { threw: "CAMERA:VIEWPORT_NOT_FOUND", ...stays },
      "unknownViewport#2": { threw: "CAMERA:VIEWPORT_NOT_FOUND", ...stays },
      "deadFollow#1": { threw: "CAMERA:FOLLOW_TARGET_DEAD", ...stays },
      "deadFollow#2": { threw: "CAMERA:FOLLOW_TARGET_DEAD", ...stays },
    });
  });

  it('use2DCamera({ clock: "fast" }) throws CAMERA:INVALID_CLOCK in dev, names use2DCamera, and makes no entity', async () => {
    let result: { error: unknown; entities: number } | undefined;
    const A = defineScene(uid("A"), () => {
      onEnter(() => {
        const engine = engineNow();
        const before = alive(engine);
        const error = thrown(() => use2DCamera({ clock: invalidClock("fast") }));
        result = { error, entities: alive(engine) - before };
      });
    });
    const holder = defineScene(uid("Hold"), () => {});
    const w = await world([holder, A]);
    await w.scenes.replace(A.sceneName);

    expect(result?.error).toBeInstanceOf(GwenError);
    expect(result?.error).toMatchObject({
      code: "CAMERA:INVALID_CLOCK",
      composable: "use2DCamera",
    });
    expect(String(result?.error instanceof Error ? result.error.message : "")).toContain(
      'clock must be "sim" or "real", got fast.',
    );
    expect(result?.entities).toBe(0);
  });

  it('use2DCamera() in a modal overlay scene reads "real"; clock: "sim" there reads "sim"; a normal scene reads "sim"', async () => {
    expect(await modalClocks()).toEqual({ level: ["sim"], pause: ["real", "sim"] });
  });

  it('with the build feature cameraRealClock off: clock "real" throws CAMERA:FEATURE_DISABLED in dev with no entity, and a modal camera reads "sim" with no throw', async () => {
    globalThis.__GWEN_CAMERA_REAL_CLOCK__ = false;
    try {
      let result: { error: unknown; entities: number } | undefined;
      const A = defineScene(uid("A"), () => {
        onEnter(() => {
          const before = alive(engineNow());
          const error = thrown(() => use2DCamera({ clock: "real" }));
          result = { error, entities: alive(engineNow()) - before };
        });
      });
      const clocks = await modalClocks();
      await (await world([A])).engine.advance(1 / 60);

      expect(result?.error).toMatchObject({ code: "CAMERA:FEATURE_DISABLED" });
      expect(result?.entities).toBe(0);
      expect(clocks).toEqual({ level: ["sim"], pause: ["sim", "sim"] });
    } finally {
      globalThis.__GWEN_CAMERA_REAL_CLOCK__ = undefined;
    }
  });
});

/** A Level scene and a modal Pause pushed over it; the clock of each camera they made. */
async function modalClocks(): Promise<Record<string, Array<string | undefined>>> {
  const made: Record<string, EntityId[]> = {};
  const track = (key: string): void => {
    const engine = engineNow();
    const before = new Set(cameras(engine));
    onEnter(() => {
      made[key] = cameras(engine).filter((id) => !before.has(id));
    });
  };
  const Level = defineScene(uid("Level"), () => {
    track("level");
    use2DCamera();
  });
  const Pause = defineScene(
    uid("Pause"),
    () => {
      track("pause");
      use2DCamera({ priority: 1 });
      use2DCamera({ priority: 2, clock: "sim" });
    },
    { overlay: "modal" },
  );
  const w = await world([Level, Pause]);
  await w.scenes.push(Pause.sceneName);
  const clocks = (key: string): Array<string | undefined> =>
    (made[key] ?? []).map((id) => getCameraClock(w.engine, id));
  return { level: clocks("level"), pause: clocks("pause") };
}

describe("camera-core seen from a 2D game", () => {
  it("scene A (2D camera) -> scene B (none): one dev warning CAMERA:NO_ACTIVE_CAMERA naming the viewport, still one after a second visit", async () => {
    const A = defineScene(uid("A"), () => {
      use2DCamera({ position: { x: 100, y: 0 } });
    });
    const B = defineScene(uid("B"), () => {});
    const w = await world([A, B]);
    const warnings = (): GwenLogEntry[] =>
      w.logs.filter((entry) => entry.payload?.code === "CAMERA:NO_ACTIVE_CAMERA");
    await frames(w.engine, 3);
    const inA = warnings().length;
    await w.scenes.replace(B.sceneName);
    await frames(w.engine, 3);
    const inB = warnings().map((entry) => ({ level: entry.level, message: entry.message }));
    await w.scenes.replace(A.sceneName);
    await frames(w.engine, 3);
    await w.scenes.replace(B.sceneName);
    await frames(w.engine, 3);

    expect(inA).toBe(0);
    expect(inB).toHaveLength(1);
    expect(inB[0]?.level).toBe("warn");
    expect(inB[0]?.message).toContain('Viewport "main" has no active camera');
    expect(warnings()).toHaveLength(1);
  });

  it("camera2d:camera-removed fires once per camera when its scope ends, two cameras on two engines", async () => {
    const removed: string[] = [];
    const run = async (tag: string): Promise<{ made: EntityId[]; removed: string[] }> => {
      const A = defineScene(uid("A"), () => {
        use2DCamera();
        use2DCamera({ priority: 1 });
      });
      const B = defineScene(uid("B"), () => {});
      const w = await world([A, B]);
      w.engine.hooks.hook("camera2d:camera-removed", (id) => void removed.push(`${tag}:${id}`));
      const made = cameras(w.engine);
      await frames(w.engine, 2);
      await w.scenes.replace(B.sceneName);
      await frames(w.engine, 2);
      return { made, removed: removed.filter((entry) => entry.startsWith(`${tag}:`)) };
    };
    const one = await run("e1");
    const two = await run("e2");

    expect([...one.removed].sort()).toEqual(one.made.map((id) => `e1:${id}`).sort());
    expect([...two.removed].sort()).toEqual(two.made.map((id) => `e2:${id}`).sort());
    expect(one.made).toHaveLength(2);
  });
});

describe("the camera of a sleeping scene", () => {
  it("a kept scene asleep under a pushed scene: no camera2D behaviour runs on its camera for 60 frames, and it runs again after back()", async () => {
    const A = defineScene(
      uid("A"),
      () => {
        use2DCamera({ position: { x: 0, y: 0 } });
      },
      { keepAlive: true },
    );
    const B = defineScene(uid("B"), () => {
      use2DCamera({ position: { x: 500, y: 0 } });
    });
    const w = await world([A, B]);
    const runs = new Map<EntityId, number>();
    w.engine.inject("camera2d:extension").behaviours.register("parallax-probe", {
      name: "parallax-probe",
      update: (id) => void runs.set(id, (runs.get(id) ?? 0) + 1),
    });
    await frames(w.engine, 10);
    const [id] = cameras(w.engine);
    if (id === undefined) throw new Error("scene A made no camera");
    const awake = runs.get(id) ?? 0;

    await w.scenes.push(B.sceneName);
    const atSleep = runs.get(id) ?? 0;
    await frames(w.engine, 60);
    const asleep = (runs.get(id) ?? 0) - atSleep;
    const others = [...runs.keys()].filter((key) => key !== id).length;

    await w.scenes.back();
    const atWake = runs.get(id) ?? 0;
    await frames(w.engine, 10);

    expect({ awake, asleep, others, afterBack: (runs.get(id) ?? 0) - atWake }).toEqual({
      awake: 10,
      asleep: 0,
      others: 1,
      afterBack: 10,
    });
  });
});

/** The engine `world()` is building. A read before it exists is a test bug, never a game path. */
function engineNow(): Engine {
  if (live === undefined) throw new Error("the engine is not set yet");
  return live;
}
