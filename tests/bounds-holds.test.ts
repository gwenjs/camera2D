/** What the bounds of a camera hold. Real engine, `ScreenPlugin` with a view of 400 x 300. */
import { CameraCorePlugin } from "@gwenjs/camera-core";
import { createRealEngine, startScenes } from "@gwenjs/core/testing";
import type { RealEngineHandle } from "@gwenjs/core/testing";
import { RenderHostPlugin, ScreenPlugin } from "@gwenjs/renderer-core";
import type { EntityId, ScreenSizeProvider } from "@gwenjs/schema";
import { afterEach, describe, expect, it } from "vitest";
import { defineActor, useActor, useEntityId } from "#gwen/actor";
import { defineScene, onEnter } from "#gwen/scene";
import { Camera2DPlugin } from "../src/plugin.js";
import type { Camera2DHandle, Rect } from "../src/types.js";
import { use2DCamera } from "../src/use-2d-camera.js";

const opened: RealEngineHandle[] = [];
afterEach(async () => {
  for (const handle of opened.splice(0)) await handle.dispose();
});

const VIEW: ScreenSizeProvider = {
  getSize: () => ({ width: 400, height: 300 }),
  subscribe: () => () => {},
};

/** A level of 1000 x 600. The hero is on its far corner. */
const LEVEL: Rect = { x: 0, y: 0, width: 1000, height: 600 };
const Hero = defineActor("BoundsHero", () => ({ id: useEntityId() }));

/** Where the camera is once `film` made it follow the hero at 1000,600 with a lerp of 1. */
async function openLevel(film: (hero: EntityId) => Camera2DHandle) {
  const handle = await createRealEngine({ variant: "light", maxEntities: 64, scenes: true });
  opened.push(handle);
  const { engine } = handle;
  await engine.use(RenderHostPlugin());
  await engine.use(ScreenPlugin({ sizeProvider: VIEW }));
  await engine.use(CameraCorePlugin());
  await engine.use(Camera2DPlugin());
  await engine.use(Hero.plugin);
  const made: Camera2DHandle[] = [];
  const Level = defineScene("BoundsLevel", () => {
    const actor = useActor(Hero);
    onEnter(() => void made.push(film(actor.spawn({ at: [1000, 600] }))));
  });
  await startScenes(engine, (scenes) => scenes.register(Level), "BoundsLevel");
  await engine.startExternal();
  return {
    camera: made[0],
    async place(): Promise<number[]> {
      for (let i = 0; i < 3; i += 1) await engine.advance(1 / 60);
      const position = engine.inject("cameraManager").get("main")?.worldTransform.position;
      return position === undefined ? [] : [position.x, position.y];
    },
  };
}

// The far corner of the view is on 1000,600: 1000 - 400 / 2 and 600 - 300 / 2.
const VIEW_INSIDE = [800, 450];
const CENTRE_INSIDE = [1000, 600];

const cases: [string, Rect, number[]][] = [
  ["the view with no holds", LEVEL, VIEW_INSIDE],
  ['the view with holds: "view"', { ...LEVEL, holds: "view" }, VIEW_INSIDE],
  ['the centre with holds: "center"', { ...LEVEL, holds: "center" }, CENTRE_INSIDE],
];

describe("the bounds of a 2D camera hold", () => {
  it.each(cases)("%s, as an option", async (_name, bounds, expected) => {
    const { place } = await openLevel((hero) => use2DCamera({ follow: hero, lerp: 1, bounds }));

    expect(await place()).toEqual(expected);
  });

  it.each(cases)("%s, with setBounds()", async (_name, bounds, expected) => {
    const { place } = await openLevel((hero) => {
      const camera = use2DCamera({ follow: hero, lerp: 1 });
      camera.setBounds(bounds);
      return camera;
    });

    expect(await place()).toEqual(expected);
  });

  it("the view again after a setBounds() with no holds", async () => {
    const bounds: Rect = { ...LEVEL, holds: "center" };
    const { camera, place } = await openLevel((hero) =>
      use2DCamera({ follow: hero, lerp: 1, bounds }),
    );
    expect(await place()).toEqual(CENTRE_INSIDE);

    camera?.setBounds(LEVEL);

    expect(await place()).toEqual(VIEW_INSIDE);
  });
});
