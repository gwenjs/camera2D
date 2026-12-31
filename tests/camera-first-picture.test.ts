/** The camera on the first pictures of a level. Real engine, real scenes, camera-core and camera2D. */
import { CameraCorePlugin } from "@gwenjs/camera-core";
import { createRealEngine, startScenes } from "@gwenjs/core/testing";
import type { RealEngineHandle } from "@gwenjs/core/testing";
import type { Vec2 } from "@gwenjs/math";
import { readCameraPose, RenderHostPlugin, useViewportManager } from "@gwenjs/renderer-core";
import type { EntityId, GwenSceneNavigator } from "@gwenjs/schema";
import { afterEach, describe, expect, it } from "vitest";
import { defineActor, useActor, useEntityId } from "#gwen/actor";
import { defineScene, onEnter, useScenes, useSystem } from "#gwen/scene";
import { defineSystem, onUpdate } from "#gwen/system";
import { usePixelPerfect } from "../src/pixel-perfect.js";
import { Camera2DPlugin } from "../src/plugin.js";
import type { Camera2DHandle, Use2DCameraOpts } from "../src/types.js";
import { use2DCamera } from "../src/use-2d-camera.js";

const opened: RealEngineHandle[] = [];
afterEach(async () => {
  for (const handle of opened.splice(0)) await handle.dispose();
});

const Hero = defineActor("FirstPictureHero", () => ({ id: useEntityId() }));

/** Makes the camera of a level. It returns what the level does with the hero in `onEnter`. */
type Film = () => (hero: EntityId) => void;

/** The camera is made with the level, then `play` runs in `onEnter`: by default it follows the hero. */
function filmWith(
  opts: Use2DCameraOpts,
  play = (camera: Camera2DHandle, hero: EntityId): void => camera.follow(hero),
): Film {
  return () => {
    const camera = use2DCamera(opts);
    return (hero) => play(camera, hero);
  };
}

/** Meadow, with its hero at 400,200, then Cave, with its hero at 2000,100. */
async function openGame(film: Film, keepAlive = false) {
  const handle = await createRealEngine({
    variant: "light",
    maxEntities: 64,
    scenes: true,
    physicsHz: 60,
  });
  opened.push(handle);
  const { engine } = handle;
  await engine.use(RenderHostPlugin());
  await engine.use(CameraCorePlugin());
  await engine.use(Camera2DPlugin());
  await engine.use(Hero.plugin);
  let scenes: GwenSceneNavigator | undefined;
  const level = (name: string, x: number, y: number) =>
    defineScene(
      name,
      () => {
        scenes = useScenes();
        const actor = useActor(Hero);
        const play = film();
        onEnter(() => play(actor.spawn({ at: [x, y] })));
      },
      { keepAlive },
    );
  let pictures: string[] = [];
  let drawn: number[][] = [];
  engine.hooks.hook("engine:render", () => {
    const state = engine.inject("cameraManager").get("main");
    if (state === undefined) return void pictures.push("none");
    const [x, y] = readCameraPose(engine, state);
    drawn.push([x, y]);
    pictures.push(`${Math.round(x)},${Math.round(y)}`);
  });
  await startScenes(
    engine,
    (registry) => {
      registry.register(level("Meadow", 400, 200));
      registry.register(level("Cave", 2000, 100));
    },
    "Meadow",
  );
  await engine.startExternal();
  return {
    /** Where the camera is on each of the next `count` pictures. */
    async show(count: number, dt = 1 / 60): Promise<string[]> {
      pictures = [];
      for (let i = 0; i < count; i += 1) await engine.advance(dt);
      return pictures;
    },
    /** The place that a renderer gets on each of the next pictures, one for each `dt`, not rounded. */
    async draw(...steps: number[]): Promise<number[][]> {
      drawn = [];
      for (const dt of steps) await engine.advance(dt);
      return drawn;
    },
    /** The place in the state of the camera after one step. */
    async step(): Promise<number[]> {
      await engine.advance(1 / 60);
      const place = engine.inject("cameraManager").get("main")?.worldTransform.position;
      return [place?.x ?? Number.NaN, place?.y ?? Number.NaN];
    },
    goToCave: () => scenes?.replace("Cave"),
    /** Opens Cave over Meadow, which sleeps with `keepAlive`. */
    pushCave: () => scenes?.push("Cave"),
  };
}

describe("with no position, the first pictures of a level are on the hero", () => {
  const films: [string, Film][] = [
    ["follow() in onEnter", filmWith({})],
    ["the follow option", () => (hero) => void use2DCamera({ follow: hero })],
  ];

  it.each(films)("%s, at the first level and after a replace", async (_name, film) => {
    const { show, goToCave } = await openGame(film);
    expect(await show(3)).toEqual(["400,200", "400,200", "400,200"]);
    await goToCave();
    expect(await show(3)).toEqual(["2000,100", "2000,100", "2000,100"]);
  });

  it("offset and bounds are in the first place", async () => {
    // The hero is at 400,200, so the camera wants 410,220. The box has one place whether camera-core
    // holds the centre of the camera inside it, or its view:
    // - x: the box is the line x = 300. The centre is stopped at 300. A view is wider than the line,
    //   so it goes to the middle of it: (300 + 300) / 2 = 300.
    // - y: from -100000 to 100000. 220 is inside, and so is a view of any screen around it.
    const bounds = { x: 300, y: -100_000, width: 0, height: 200_000 };
    const { show } = await openGame(
      () => (hero) => void use2DCamera({ follow: hero, offset: { x: 10, y: 20 }, bounds }),
    );
    expect(await show(3)).toEqual(["300,220", "300,220", "300,220"]);
  });

  it("then it glides", async () => {
    let goRight = (): void => {};
    const film = filmWith({}, (camera, hero) => {
      camera.follow(hero);
      goRight = () => camera.follow(hero, { offset: { x: 100, y: 0 } });
    });
    const { show } = await openGame(film);
    expect(await show(1)).toEqual(["400,200"]);
    goRight();
    expect(await show(3)).toEqual(["400,200", "410,200", "419,200"]);
  });

  it("a first picture with no fixed step is on the hero too", async () => {
    const { show } = await openGame(filmWith({}));
    expect(await show(1, 1 / 1000)).toEqual(["400,200"]);
  });
});

// The second picture blends the last two steps, so it still draws the first one.
describe("with a position, the camera starts there and glides to the hero", () => {
  it("a position away from the hero", async () => {
    const { show } = await openGame(filmWith({ position: { x: 100, y: 200 } }));
    expect(await show(3)).toEqual(["130,200", "130,200", "157,200"]);
  });

  const origin = { x: 0, y: 0 };
  const films: [string, Film][] = [
    ["follow() in onEnter", filmWith({ position: origin })],
    ["the follow option", () => (hero) => void use2DCamera({ position: origin, follow: hero })],
  ];

  it.each(films)("the origin is a position, with %s", async (_name, film) => {
    const { show } = await openGame(film);
    expect(await show(3)).toEqual(["40,20", "40,20", "76,38"]);
  });

  // The type asks for both axes: such a position comes from data, here a level file.
  it.each([
    ['{ "x": 100 }', ["130,20", "130,20", "157,38"]],
    ['{ "y": 100 }', ["40,110", "40,110", "76,119"]],
  ])("an axis left out of the position is 0: %s", async (file, pictures) => {
    const position: Vec2 = JSON.parse(file);
    const { show } = await openGame(filmWith({ position }));
    expect(await show(3)).toEqual(pictures);
  });

  it("setPosition gives the camera a position", async () => {
    const film = filmWith({}, (camera, hero) => {
      camera.setPosition(100, 200);
      camera.follow(hero);
    });
    const { show } = await openGame(film);
    expect(await show(3)).toEqual(["130,200", "130,200", "157,200"]);
  });
});

it("with no position and nothing to follow, the camera stays at the origin", async () => {
  const { show } = await openGame(filmWith({}, () => {}));
  expect(await show(3)).toEqual(["0,0", "0,0", "0,0"]);
});

describe("usePixelPerfect", () => {
  const NO_STEP = 1 / 1000;
  const STEP = 1 / 60;

  /** `filmWith`, on the pixel grid. */
  const onGrid = (opts: Use2DCameraOpts, play?: Parameters<typeof filmWith>[1]): Film => {
    const film = filmWith(opts, play);
    return () => {
      useSystem(defineSystem("OnGrid", () => usePixelPerfect())());
      return film();
    };
  };

  it.each([1, 1.5])("at zoom %d, the pictures before the first step are on the grid", async (zoom) => {
    const film = onGrid({ zoom, position: { x: 10.4, y: -20.6 } }, () => {});
    const { draw } = await openGame(film);
    expect(await draw(NO_STEP, NO_STEP)).toEqual([
      [10, -21],
      [10, -21],
    ]);
  });

  it("the first picture of a camera with no position is on the grid, on the hero", async () => {
    const film = onGrid({}, (camera, hero) => camera.follow(hero, { offset: { x: 0.4, y: 0.6 } }));
    const { draw } = await openGame(film);
    expect(await draw(NO_STEP, STEP, STEP)).toEqual([
      [400, 201],
      [400, 201],
      [400, 201],
    ]);
  });

  it("a camera that takes the view after a step is on the grid, with no other step", async () => {
    let cut = (): void => {};
    const film: Film = () => {
      useSystem(defineSystem("OnGrid", () => usePixelPerfect())());
      const first = use2DCamera();
      const next = use2DCamera({ position: { x: 10.4, y: -20.6 } });
      next.deactivate();
      cut = () => {
        first.deactivate();
        next.activate();
      };
      return () => {};
    };
    const { draw } = await openGame(film);
    await draw(STEP, STEP);
    cut();
    expect(await draw(NO_STEP)).toEqual([[10, -21]]);
  });

  it("a camera of lower priority takes the view with no step, as with no grid", async () => {
    let cut = (): void => {};
    const level = (grid: boolean): Film => {
      return () => {
        if (grid) useSystem(defineSystem("OnGrid", () => usePixelPerfect())());
        const first = use2DCamera({ position: { x: 5.4, y: 0 }, priority: 1 });
        const next = use2DCamera({ position: { x: 30.4, y: 0 } });
        next.deactivate();
        cut = () => {
          first.deactivate();
          next.activate();
        };
        return () => {};
      };
    };
    const places: number[][] = [];
    for (const grid of [false, true]) {
      const { draw } = await openGame(level(grid));
      await draw(STEP, STEP);
      cut();
      places.push((await draw(NO_STEP, NO_STEP, STEP)).map(([x]) => x ?? Number.NaN));
    }
    const near = expect.closeTo(30.4, 4);
    expect(places).toEqual([
      [near, near, near],
      [30, 30, 30],
    ]);
  });

  it("a camera that has the view again with no step is still on the grid", async () => {
    let [take, leave] = [(): void => {}, (): void => {}];
    const film: Film = () => {
      useSystem(defineSystem("OnGrid", () => usePixelPerfect())());
      use2DCamera({ position: { x: 5.4, y: 0 }, priority: 1 });
      const [above, below] = [2, 0].map((priority) => use2DCamera({ priority }));
      above?.deactivate();
      below?.deactivate();
      take = () => above?.activate();
      leave = () => {
        above?.deactivate();
        below?.activate();
      };
      return () => {};
    };
    const { draw } = await openGame(film);
    await draw(STEP, STEP);
    take();
    expect(await draw(NO_STEP)).toEqual([[0, 0]]);
    leave();
    expect(await draw(NO_STEP)).toEqual([[5, 0]]);
  });

  it("a camera hidden at the last step is on the grid, in a picture with no step", async () => {
    let show = (): void => {};
    const film: Film = () => {
      useSystem(defineSystem("OnGrid", () => usePixelPerfect())());
      const top = use2DCamera({ position: { x: 5.4, y: 0 }, priority: 2 });
      use2DCamera({ position: { x: 30.4, y: -20.6 }, priority: 1 });
      const below = use2DCamera();
      below.deactivate();
      show = () => {
        top.deactivate();
        below.activate(); // a camera to push: the picture chooses again
      };
      return () => {};
    };
    const { draw } = await openGame(film);
    expect(await draw(STEP, STEP)).toEqual([
      [5, 0],
      [5, 0],
    ]);
    show();
    expect(await draw(NO_STEP, NO_STEP, STEP)).toEqual([
      [30, -21],
      [30, -21],
      [30, -21],
    ]);
  });

  it("a camera on another viewport is not rounded", async () => {
    const film: Film = () => {
      useViewportManager().set("hud", { x: 0, y: 0, width: 1, height: 0.1 });
      useSystem(defineSystem("OtherGrid", () => usePixelPerfect("hud"))());
      use2DCamera({ position: { x: 10.4, y: -20.6 } });
      return () => {};
    };
    const [[x, y] = []] = await (await openGame(film)).draw(NO_STEP);
    expect([x, y]).toEqual([expect.closeTo(10.4, 4), expect.closeTo(-20.6, 4)]);
  });

  it("a slow follow arrives: the grid does not hold it", async () => {
    // 1 percent of the way per step: under half a unit per step from the first one.
    const film = onGrid({ position: { x: 370, y: 200 } }, (camera, hero) =>
      camera.follow(hero, { lerp: 0.01 }),
    );
    const { draw } = await openGame(film);
    const places = await draw(NO_STEP, ...Array.from({ length: 900 }, () => STEP));
    expect(places[0]).toEqual([370, 200]);
    expect(places.at(-1)).toEqual([400, 200]);
  });

  describe("a grid that does not run leaves the steps alone", () => {
    /** A camera that moves 0.31 at each step, never on the grid. */
    const pan = (): void => {
      const camera = use2DCamera({ position: { x: 0.4, y: 0.4 } });
      let x = 0.4;
      const Pan = defineSystem("Pan", () =>
        onUpdate(() => {
          x += 0.31;
          camera.setPosition(x, 0.4);
        }),
      );
      useSystem(Pan());
    };
    const steps = Array.from({ length: 6 }, () => STEP);
    const panOnly: Film = () => {
      pan();
      return () => {};
    };

    it("paused", async () => {
      const film: Film = () => {
        useSystem(defineSystem("OnGrid", () => usePixelPerfect())()).pause();
        return panOnly();
      };
      const free = await (await openGame(panOnly)).draw(...steps);
      expect(await (await openGame(film)).draw(...steps)).toEqual(free);
      expect(free[5]?.[0]).toBeCloseTo(1.95, 4);
    });

    it("asleep, under a scene that does not use it", async () => {
      let level = 0;
      const film: Film = () => {
        level += 1;
        if (level === 1) return onGrid({})();
        return panOnly();
      };
      const { draw, pushCave } = await openGame(film, true);
      await draw(STEP, STEP);
      await pushCave();
      const seen = await draw(...steps);
      expect(seen.slice(2).map(([x]) => Number.isInteger(x))).toEqual([false, false, false, false]);
    });
  });

  it("a shake is rounded once, with the place", async () => {
    const play = (camera: Camera2DHandle): void => camera.shake(1, { maxOffset: 3 });
    const opts: Use2DCameraOpts = { position: { x: 10.4, y: 20.4 } };
    const steps = Array.from({ length: 30 }, () => STEP);
    const states = async (film: Film): Promise<number[][]> => {
      const { step } = await openGame(film);
      const seen: number[][] = [];
      for (const _ of steps) seen.push(await step());
      return seen;
    };
    const free = await states(filmWith(opts, play));
    expect(await states(onGrid(opts, play))).toEqual(
      free.map((place) => place.map((axis) => Math.round(axis))),
    );
  });
});
