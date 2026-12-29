/** Bounds with an open side. Real engine, `ScreenPlugin` with a view of 400 x 300. */
import { CameraCorePlugin } from "@gwenjs/camera-core";
import { ScreenPlugin } from "@gwenjs/renderer-core";
import type { ScreenSizeProvider } from "@gwenjs/schema";
import { afterEach, describe, expect, it } from "vitest";
import type { Rect, Use2DCameraOpts } from "../src/types.js";
import { stopEngines, thrown } from "./support/engines.js";
import { cameraFor, mainState, movableTargetAt, targetEngine } from "./support/targets.js";

afterEach(stopEngines);

type Bounds = NonNullable<Use2DCameraOpts["bounds"]>;

const VIEW: ScreenSizeProvider = {
  getSize: () => ({ width: 400, height: 300 }),
  subscribe: () => () => {},
};

/** An engine with a view of 400 x 300, and a hero to follow. `place` is what the renderer gets. */
async function openLevel() {
  const engine = await targetEngine();
  await engine.use(ScreenPlugin({ sizeProvider: VIEW }));
  await engine.use(CameraCorePlugin());
  await engine.startExternal();
  const hero = movableTargetAt(engine, 0, 0);
  return {
    engine,
    film: (bounds?: Bounds) =>
      cameraFor(engine, "Filming", { follow: hero.id, lerp: 1, ...(bounds ? { bounds } : {}) }),
    async place(x: number, y: number): Promise<number[]> {
      hero.moveTo(x, y);
      for (let i = 0; i < 3; i += 1) await engine.advance(1 / 60);
      const state = mainState(engine);
      return [state.x, state.y];
    },
  };
}

/** A floor at 600, two walls, no ceiling. */
const OPEN_SKY: Bounds = { minX: 0, maxX: 3000, maxY: 600 };

/** Each hero, the camera that holds its view (400 x 300), and the one that holds its centre. */
const HEROES: [string, number[], number[], number[]][] = [
  ["high above the level", [1000, -5000], [1000, -5000], [1000, -5000]],
  ["past the left wall", [-100, -5000], [200, -5000], [0, -5000]],
  ["past the right wall", [3500, -5000], [2800, -5000], [3000, -5000]],
  ["under the floor", [1000, 900], [1000, 450], [1000, 600]],
];

describe("bounds with an open top", () => {
  it.each(HEROES)("the option holds the view of a hero %s", async (_name, [x = 0, y = 0], view) => {
    const { film, place } = await openLevel();
    await film(OPEN_SKY);

    expect(await place(x, y)).toEqual(view);
  });

  it.each(HEROES)(
    "setBounds() holds the view of a hero %s",
    async (_name, [x = 0, y = 0], view) => {
      const { film, place } = await openLevel();
      const camera = await film();
      camera.setBounds(OPEN_SKY);

      expect(await place(x, y)).toEqual(view);
    },
  );

  it.each(HEROES)(
    'holds: "center" holds the centre on a hero %s',
    async (_name, [x = 0, y = 0], _view, centre) => {
      const { film, place } = await openLevel();
      await film({ ...OPEN_SKY, holds: "center" });

      expect(await place(x, y)).toEqual(centre);
    },
  );

  it("the camera goes up with a hero that jumps, and never shows what is under the floor", async () => {
    const { film, place } = await openLevel();
    await film(OPEN_SKY);

    const seen: number[] = [];
    for (const y of [580, 200, -900, 200, 580]) seen.push((await place(1000, y))[1] ?? Number.NaN);

    expect(seen).toEqual([450, 200, -900, 200, 450]);
  });
});

describe("a second setBounds()", () => {
  const SIDES = ["minX", "maxX", "minY", "maxY"] as const;
  const CLOSED = { minX: 0, maxX: 1000, minY: 0, maxY: 600 };
  /** A hero past the side, and the place of a camera that this side does not stop. */
  const PAST = {
    minX: [-5000, 300],
    maxX: [5000, 300],
    minY: [500, -5000],
    maxY: [500, 5000],
  };

  it.each(SIDES)("opens %s when it leaves it out", async (side) => {
    const { film, place } = await openLevel();
    const camera = await film(CLOSED);
    const [x = 0, y = 0] = PAST[side];
    expect(await place(x, y)).not.toEqual([x, y]);

    const { [side]: _open, ...others } = CLOSED;
    camera.setBounds(others);

    expect(await place(x, y)).toEqual([x, y]);
  });

  it("sides replace a box, and a box replaces sides", async () => {
    const { film, place } = await openLevel();
    const box: Rect = { x: 0, y: 0, width: 1000, height: 600 };
    const camera = await film(box);
    expect(await place(500, -5000)).toEqual([500, 150]);

    camera.setBounds(OPEN_SKY);
    expect(await place(500, -5000)).toEqual([500, -5000]);

    camera.setBounds(box);
    expect(await place(500, -5000)).toEqual([500, 150]);
  });
});

describe("bounds with a side that is no place", () => {
  /** Boxes read from a data file: a field is missing, or `Infinity` was saved, which JSON writes `null`. */
  const noHeight: Rect = JSON.parse('{ "x": 0, "y": 0, "width": 3000 }');
  const noX: Rect = JSON.parse('{ "y": 0, "width": 3000, "height": 600 }');
  const nullHeight: Rect = JSON.parse('{ "x": 0, "y": 0, "width": 3000, "height": null }');
  const textX: Rect = JSON.parse('{ "x": "0", "y": 0, "width": 3000, "height": 600 }');

  /** The bounds, the side and the value that the error names, and the line that it gives. */
  const WRONG: [string, Bounds, string, string][] = [
    [
      "a box from -Infinity, with an infinite height",
      { x: 0, y: -Infinity, width: 3000, height: Infinity },
      "maxY is NaN: y + height is -Infinity + Infinity.",
      "{ minX: 0, maxX: 3000, maxY: <number> }",
    ],
    [
      "a box from -Infinity, with an infinite width",
      { x: -Infinity, y: 0, width: Infinity, height: 600, holds: "center" },
      "maxX is NaN: x + width is -Infinity + Infinity.",
      '{ maxX: <number>, minY: 0, maxY: 600, holds: "center" }',
    ],
    [
      "a box with no height",
      noHeight,
      "maxY is NaN: y + height is 0 + undefined.",
      "{ minX: 0, maxX: 3000, minY: 0, maxY: <number> }",
    ],
    [
      "a box with x NaN",
      { x: Number.NaN, y: 0, width: 3000, height: 600 },
      "minX is NaN: x is NaN.",
      "{ minX: <number>, maxX: <number>, minY: 0, maxY: 600 }",
    ],
    [
      "sides with minY NaN",
      { minX: 0, minY: Number.NaN },
      "minY is NaN.",
      "{ minX: 0, minY: <number> }",
    ],
    [
      "a box from -Infinity, with a height",
      { x: 0, y: -Infinity, width: 3000, height: 600 },
      "maxY is -Infinity: y + height is -Infinity + 600.",
      "{ minX: 0, maxX: 3000, maxY: <number> }",
    ],
    [
      "a box with no x",
      noX,
      "minX is undefined: x is undefined.",
      "{ minX: <number>, maxX: <number>, minY: 0, maxY: 600 }",
    ],
    [
      "a box with a height of null",
      nullHeight,
      "maxY is 0: y + height is 0 + null.",
      "{ minX: 0, maxX: 3000, minY: 0, maxY: <number> }",
    ],
    [
      "a box with a text for x",
      textX,
      'minX is "0": x is "0".',
      "{ minX: <number>, maxX: <number>, minY: 0, maxY: 600 }",
    ],
    [
      "a box from a number too large for the engine",
      { x: 0, y: -Number.MAX_VALUE, width: 3000, height: 600 },
      `maxY is -${Number.MAX_VALUE}: y + height is -${Number.MAX_VALUE} + 600.`,
      "{ minX: 0, maxX: 3000, maxY: <number> }",
    ],
    [
      "sides with minX Infinity",
      { minX: Infinity, maxY: 600 },
      "minX is Infinity.",
      "{ minX: <number>, maxY: 600 }",
    ],
  ];

  const refusal = (composable: string, what: string, line: string) => ({
    code: "CAMERA2D:INVALID_BOUNDS",
    composable,
    docsUrl: "https://gwenjs.github.io/camera2D/api/errors#camera2d-invalid-bounds",
    message: expect.stringContaining(`[${composable}()] ${what}\nFix: `),
    hint: expect.stringContaining(line),
  });

  it.each(WRONG)(
    "the option refuses %s, and makes no entity",
    async (_name, bounds, what, line) => {
      const { engine, film } = await openLevel();
      const before = engine.getStats().entityCount;

      const error: unknown = await film(bounds).catch((reason: unknown) => reason);

      expect(error).toMatchObject(refusal("use2DCamera", what, `bounds: ${line}`));
      expect(engine.getStats().entityCount).toBe(before);
    },
  );

  it.each(WRONG)(
    "setBounds() refuses %s, and keeps the bounds",
    async (_name, wrong, what, line) => {
      const { film, place } = await openLevel();
      const camera = await film(OPEN_SKY);

      const error = thrown(() => camera.setBounds(wrong));

      expect(error).toMatchObject(refusal("setBounds", what, `setBounds(${line})`));
      expect(await place(3500, 900)).toEqual([2800, 450]);
    },
  );
});
