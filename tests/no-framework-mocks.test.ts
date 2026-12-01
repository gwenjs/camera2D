import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const TESTS_DIR = new URL("./", import.meta.url);

/** Kept mocked until CST-2 (gwenjs/gwen#282) moves `useParallax` to the layer manager. */
const PARALLAX_EXCEPTION = "parallax.test.ts";

function testFiles(): string[] {
  return readdirSync(TESTS_DIR, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".test.ts") && !name.endsWith("no-framework-mocks.test.ts"))
    .sort();
}

function read(name: string): string {
  return readFileSync(new URL(name, TESTS_DIR), "utf8");
}

describe("the camera2D tests run on the real core", () => {
  it("no test file mocks a module, except the parallax file kept for CST-2", () => {
    const mocking = testFiles().filter((name) => /\bvi\.(mock|doMock|hoisted)\(/.test(read(name)));

    expect(mocking).toEqual([PARALLAX_EXCEPTION]);
  });

  it("no test file reads the removed camera-core stores", () => {
    const reading = testFiles().filter((name) =>
      /\b(cameraPathStore|cameraViewportMap|getCameraStores)\b/.test(read(name)),
    );

    expect(reading).toEqual([]);
  });
});
