/**
 * The warning `CAMERA:NO_ACTIVE_CAMERA` of camera-core is dev text. A `vite build()` of a 2D game's
 * camera code (camera-core's plugin and `use2DCamera`) with `__GWEN_DEV__` false holds none of it,
 * and the same build with `__GWEN_DEV__` true holds it.
 */
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { engineEntryAliases } from "@gwenjs/vite";
import { build } from "vite";
import { describe, expect, it } from "vitest";

const fixture = fileURLToPath(new URL("./fixtures/no-active-camera", import.meta.url));

/** The code of the warning. A minifier keeps a string literal. */
const MARKER = "NO_ACTIVE_CAMERA";

/** The minified code of a build of the fixture; only camera-core and camera2D are bundled. */
async function buildCamera(dev: boolean): Promise<string> {
  const result = await build({
    root: fixture,
    configFile: false,
    logLevel: "silent",
    mode: "production",
    resolve: { alias: engineEntryAliases() },
    define: { __GWEN_DEV__: String(dev) },
    build: {
      write: false,
      minify: true,
      lib: { entry: path.join(fixture, "main.ts"), formats: ["es"], fileName: "out" },
      rollupOptions: {
        external: (id) => /^@gwenjs\/(?!camera-core)/.test(id) || id.startsWith("#gwen/"),
      },
    },
  });
  return (Array.isArray(result) ? result : [result])
    .flatMap((group) => ("output" in group ? group.output : []))
    .flatMap((item) => (item.type === "chunk" ? [item.code] : []))
    .join("\n");
}

describe("a 2D game's bundle", () => {
  it("a prod build holds no NO_ACTIVE_CAMERA and a dev build holds it", async () => {
    const prod = await buildCamera(false);
    const dev = await buildCamera(true);

    expect({ prod: prod.includes(MARKER), dev: dev.includes(MARKER) }).toEqual({
      prod: false,
      dev: true,
    });
  });
});
