/** The two forms of the bounds. `pnpm typecheck` runs these checks: Vitest does not read types. */
import type { BoundsOpts2D } from "@gwenjs/camera-core";
import { expectTypeOf, it } from "vitest";
import type { Camera2DHandle, Rect, Use2DCameraOpts } from "../src/index.js";

type Bounds = NonNullable<Use2DCameraOpts["bounds"]>;

it("a box or sides compile, in the option and in setBounds()", () => {
  expectTypeOf<Rect>().toExtend<Bounds>();
  expectTypeOf<BoundsOpts2D>().toExtend<Bounds>();
  expectTypeOf<Parameters<Camera2DHandle["setBounds"]>>().toEqualTypeOf<[Bounds | null]>();
});

it("a box and sides in one object do not compile", () => {
  expectTypeOf<Rect & { maxY: number }>().not.toExtend<Bounds>();
  // @ts-expect-error a box has its four sides: `maxY` is one too many.
  const both: Bounds = { x: 0, y: 0, width: 3000, height: 600, maxY: 600 };
  // @ts-expect-error `y` belongs to a box.
  const mixed: Bounds = { minX: 0, maxX: 3000, y: 0 };
  expectTypeOf([both, mixed]).toEqualTypeOf<Bounds[]>();
});
