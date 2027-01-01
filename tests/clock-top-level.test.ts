// @vitest-environment node
// gwenjs/gwen#2124 and #2408: what asks for the real camera clock is the `clock` key of the options
// of `use2DCamera`, or of `shake` of a handle.
// Real `gwen()` builds of a game on the built package (`pnpm build` first) and the installed
// camera-core. The engine stays outside the bundle, so Node can play the game.
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gwen } from "@gwenjs/vite";
import { build } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { root } from "./support/repo.js";

/** Only the code of camera-core behind `cameraRealClock` holds it: a camera's end on the real clock. */
const REAL_CLOCK = "realCameras.delete";

/** A camera with no clock of its own, and `shakes`, which shakes it. */
const shaken = (shakes: string): string =>
  `{ const camera = use2DCamera({ priority: 1 }); ${shakes}; return camera; }`;

const games: string[] = [];
afterEach(() => {
  for (const game of games.splice(0)) rmSync(game, { recursive: true, force: true });
});

/** A game whose camera is `camera`, on line 6 of `src/main.js`, plain JavaScript: the line is the one written. */
const main = (camera: string): string => `import { createEngine } from "@gwenjs/core/node";
import { withCleanup } from "#gwen/core";
import { RenderHostPlugin } from "@gwenjs/renderer-core";
import { CameraCorePlugin } from "@gwenjs/camera-core";
import { use2DCamera } from "@gwenjs/camera2d";
const make = (bounds, options) => ${camera};
/** Paused (\`timeScale\` 0), a camera travels 10 units in one second along x: the x it reaches, and how many frames move its y (a shake). */
export async function play() {
  const engine = await createEngine({ maxEntities: 100 });
  try {
    await engine.use(RenderHostPlugin());
    await engine.use(CameraCorePlugin());
    await engine.startExternal();
    const bounds = { minX: -100, maxX: 100 };
    const [handle] = engine.run(() => withCleanup(() => make(bounds, { bounds })));
    engine.timeScale = 0;
    handle.playPath([{ position: { x: 10, y: 0 }, duration: 1 }]);
    const at = () => engine.inject("cameraManager").get("main")?.worldTransform.position;
    let shaken = 0;
    for (let frame = 0; frame < 61; frame += 1) {
      const before = at()?.y;
      await engine.advance(1 / 60);
      if (frame > 0 && at()?.y !== before) shaken += 1;
    }
    return { x: at()?.x, shaken };
  } finally {
    await engine.stop();
  }
}
`;

/** Builds and plays the game of `camera`: is the real clock in the bundle, its notes, and what `play` gives. */
async function gameOf(camera: string) {
  const game = realpathSync(mkdtempSync(path.join(tmpdir(), "camera2d-top-level-")));
  games.push(game);
  const scope = path.join(game, "node_modules/@gwenjs");
  mkdirSync(scope, { recursive: true });
  mkdirSync(path.join(game, "src"));
  symlinkSync(root, path.join(scope, "camera2d"), "dir");
  for (const name of ["core", "kit", "camera-core", "renderer-core"]) {
    symlinkSync(
      realpathSync(path.join(root, "node_modules/@gwenjs", name)),
      path.join(scope, name),
      "dir",
    );
  }
  writeFileSync(path.join(game, "package.json"), '{ "name": "game", "type": "module" }');
  writeFileSync(
    path.join(game, "gwen.config.ts"),
    `import cameraCore from "@gwenjs/camera-core/module";
import camera2d from "@gwenjs/camera2d/module";
export default { modules: [cameraCore(), camera2d()] };
`,
  );
  writeFileSync(path.join(game, "src/main.js"), main(camera));
  const notes: string[] = [];
  await build({
    root: game,
    configFile: false,
    logLevel: "silent",
    plugins: gwen(),
    build: {
      outDir: path.join(game, "dist"),
      minify: false,
      lib: { entry: path.join(game, "src/main.js"), formats: ["es"], fileName: "out" },
      rollupOptions: {
        external: /^@gwenjs\/(core|kit)(\/|$)/,
        onLog(_level, log) {
          if (log.message.includes("cameraRealClock")) notes.push(log.message);
        },
      },
    },
  });
  const out = path.join(game, "dist/out.js");
  const loaded: unknown = await import(pathToFileURL(out).href);
  const play =
    typeof loaded === "object" && loaded !== null && "play" in loaded ? loaded.play : undefined;
  if (typeof play !== "function") throw new Error("the bundle has no play()");
  const played: unknown = await play();
  return { realClock: readFileSync(out, "utf8").includes(REAL_CLOCK), notes, played };
}

/** What a paused camera does: nothing, or the whole path. */
const STILL = { x: 0, shaken: 0 };
const MOVES = { x: 10, shaken: 0 };
/** What a shake on game time does in a pause: one shift, then nothing. */
const FROZEN = { x: expect.any(Number), shaken: 0 };

/** The control of each test where the real clock stays: another key in a variable leaves it out. */
const boundsOnly = async () => (await gameOf("use2DCamera({ bounds })")).realClock;

describe("the real clock of use2DCamera in a build", { timeout: 60_000 }, () => {
  it("bounds in a variable leave the real clock out of the bundle, with no note", async () => {
    expect(await gameOf("use2DCamera({ bounds })")).toEqual({
      realClock: false,
      notes: [],
      played: STILL,
    });
  });

  it.each(["options", "{ ...options }", "{ bounds, clock: options.clock }"])(
    "%s is a doubt: the real clock stays, and the note names the file and the line",
    async (args) => {
      const { realClock, notes } = await gameOf(`use2DCamera(${args})`);

      expect(realClock).toBe(true);
      expect(notes).toEqual([expect.stringContaining("src/main.js:6 ")]);
      expect(await boundsOnly()).toBe(false);
    },
  );

  it('bounds in a variable and clock "real": the paused camera moves on the real clock', async () => {
    const real = await gameOf('use2DCamera({ bounds, clock: "real" })');

    expect(real).toEqual({ realClock: true, notes: [], played: MOVES });
    expect(await boundsOnly()).toBe(false);
  });
});

describe("the real clock of shake in a build", { timeout: 60_000 }, () => {
  it.each([
    'camera.shake(1, { clock: "real" })',
    'camera?.shake(1, { decay: 0.5, clock: "real" })',
    'const { shake } = camera; shake(1, { clock: "real" })',
    'const real = { clock: "real" }; camera.shake(1, real)',
  ])("%s shakes the paused camera, with no note", async (shakes) => {
    const { realClock, notes, played } = await gameOf(shaken(shakes));

    expect({ realClock, notes }).toEqual({ realClock: true, notes: [] });
    expect(played).toEqual({ x: expect.any(Number), shaken: expect.any(Number) });
    expect(played).not.toEqual(FROZEN);
  });

  it.each([
    "camera.shake(1)",
    "camera.shake(1, { decay: 2 })",
    'camera.shake(1, { clock: "sim" })',
    // Another method of this name: its options are not the second argument.
    '({ shake() {} }).shake({ clock: "real" })',
  ])("%s leaves the real clock out of the bundle, with no note", async (shakes) => {
    expect(await gameOf(shaken(shakes))).toEqual({ realClock: false, notes: [], played: FROZEN });
  });
});
