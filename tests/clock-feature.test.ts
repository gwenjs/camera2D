/**
 * The build feature `cameraRealClock` belongs to camera-core. The camera2D module adds one rule
 * to it: `use2DCamera({ clock: "real" })`. A real `gwen()` build of a temp game that lists the real
 * camera-core and camera2D modules turns the flag on for that use, and leaves it off when the
 * game makes a 2D camera with no real clock, though camera2D's own code imports `setCameraClock`.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gwen } from "@gwenjs/vite";
import { build } from "vite";
import { afterEach, describe, expect, it } from "vitest";

/** A build that never ends fails by this timeout. */
const TIMEOUT = 60_000;
const here = path.dirname(fileURLToPath(import.meta.url));
const CAMERA2D_MODULE = pathToFileURL(path.join(here, "../src/module.ts")).href;
const CAMERA_CORE_MODULE = pathToFileURL(
  path.join(here, "../node_modules/@gwenjs/camera-core/dist/module.js"),
).href;

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function write(root: string, rel: string, code: string): void {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, code);
}

/**
 * A game of its own. Both modules are the real ones; each package is a stub that exports the
 * names the game imports. The camera2D stub imports `setCameraClock` as camera2D's code does.
 */
function game(source: string): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "camera2d-clock-")));
  roots.push(root);
  write(root, "package.json", `{ "name": "game", "type": "module" }`);
  write(
    root,
    "gwen.config.ts",
    `import cameraCore from "@gwenjs/camera-core/module";\n` +
    `import camera2d from "@gwenjs/camera2d/module";\n` +
    `export default { modules: [cameraCore(), camera2d()] };\n`,
  );
  const stub = (name: string, index: string, module: string): void => {
    write(
      root,
      `node_modules/${name}/package.json`,
      JSON.stringify({
        name,
        type: "module",
        exports: { ".": "./index.js", "./module": "./module.mjs" },
      }),
    );
    write(root, `node_modules/${name}/index.js`, index);
    write(root, `node_modules/${name}/module.mjs`, `export { default } from "${module}";\n`);
  };
  stub("@gwenjs/camera-core", "export const setCameraClock = (...a) => a;\n", CAMERA_CORE_MODULE);
  stub(
    "@gwenjs/camera2d",
    `import { setCameraClock } from "@gwenjs/camera-core";\nexport const use2DCamera = (o) => [setCameraClock, o];\n`,
    CAMERA2D_MODULE,
  );
  write(
    root,
    "src/flags.js",
    `const REAL = typeof __GWEN_CAMERA_REAL_CLOCK__ !== "undefined" ? __GWEN_CAMERA_REAL_CLOCK__ : "unset";\nexport const report = () => REAL;\n`,
  );
  write(root, "src/game.ts", source);
  write(root, "src/main.ts", `export { report } from "./flags.js";\nimport "./game.ts";\n`);
  return root;
}

/** Builds the game with the plugins of `gwen()`; the value of the flag the game reads. */
async function realClockFlag(root: string): Promise<unknown> {
  const outDir = path.join(root, "dist");
  await build({
    root,
    configFile: false,
    logLevel: "silent",
    plugins: gwen(),
    build: {
      outDir,
      minify: false,
      lib: { entry: path.join(root, "src/main.ts"), formats: ["es"], fileName: "out" },
    },
  });
  const loaded: unknown = await import(pathToFileURL(path.join(outDir, "out.js")).href);
  if (typeof loaded !== "object" || loaded === null || !("report" in loaded)) return "no report";
  return typeof loaded.report === "function" ? loaded.report() : "no report";
}

const use = (opts: string): string =>
  `import { use2DCamera } from "@gwenjs/camera2d";\nexport const c = use2DCamera(${opts});\n`;

describe("module feature cameraRealClock seen from camera2D", { timeout: TIMEOUT }, () => {
  it('gwen build: use2DCamera({ clock: "real" }) turns the flag on; no clock and clock "sim" leave it off', async () => {
    const flags = {
      real: await realClockFlag(game(use(`{ clock: "real" }`))),
      none: await realClockFlag(game(use(`{ zoom: 2 }`))),
      sim: await realClockFlag(game(use(`{ clock: "sim" }`))),
    };

    expect(flags).toEqual({ real: true, none: false, sim: false });
  });
});
