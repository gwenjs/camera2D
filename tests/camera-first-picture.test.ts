/** The camera on the first pictures of a level. Real engine, real scenes, camera-core and camera2D. */
import { CameraCorePlugin } from "@gwenjs/camera-core";
import { createRealEngine, startScenes } from "@gwenjs/core/testing";
import type { RealEngineHandle } from "@gwenjs/core/testing";
import type { Vec2 } from "@gwenjs/math";
import { readCameraPose, RenderHostPlugin } from "@gwenjs/renderer-core";
import type { EntityId, GwenSceneNavigator } from "@gwenjs/schema";
import { afterEach, describe, expect, it } from "vitest";
import { defineActor, useActor, useEntityId } from "#gwen/actor";
import { defineScene, onEnter, useScenes } from "#gwen/scene";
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
async function openGame(film: Film) {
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
    defineScene(name, () => {
      scenes = useScenes();
      const actor = useActor(Hero);
      const play = film();
      onEnter(() => play(actor.spawn({ at: [x, y] })));
    });
  let pictures: string[] = [];
  engine.hooks.hook("engine:render", () => {
    const state = engine.inject("cameraManager").get("main");
    if (state === undefined) return void pictures.push("none");
    const [x, y] = readCameraPose(engine, state);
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
    goToCave: () => scenes?.replace("Cave"),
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
