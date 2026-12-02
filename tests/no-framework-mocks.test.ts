import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const TESTS_DIR = new URL("./", import.meta.url);

function testFiles(): string[] {
  return readdirSync(TESTS_DIR, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".test.ts") && !name.endsWith("no-framework-mocks.test.ts"))
    .sort();
}

function read(name: string): string {
  return readFileSync(new URL(name, TESTS_DIR), "utf8");
}

describe("the camera2D tests run on the real core", () => {
  it("no test file mocks a module", () => {
    const mocking = testFiles().filter((name) => /\bvi\.(mock|doMock|hoisted)\(/.test(read(name)));

    expect(mocking).toEqual([]);
  });

  it("no test file reads the removed camera-core stores", () => {
    const reading = testFiles().filter((name) =>
      /\b(cameraPathStore|cameraViewportMap|getCameraStores)\b/.test(read(name)),
    );

    expect(reading).toEqual([]);
  });
});
