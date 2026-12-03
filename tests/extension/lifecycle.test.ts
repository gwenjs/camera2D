import { afterEach, describe, expect, it } from "vitest";
import { Camera2DPlugin } from "../../src/plugin.js";
import { stopEngines } from "../support/engines.js";
import {
  addCamera,
  behaviourExtension,
  extensionOf,
  install,
  loggingBehaviour,
  makeCameraEngine,
} from "../support/extension.js";

afterEach(stopEngines);

describe("camera2d extension lifecycle", () => {
  it("the swap order of a hot replace (extension out, camera2d out, camera2d in, extension in) keeps the cameras and the behaviour working", async () => {
    const engine = await makeCameraEngine();
    const made = await addCamera(engine, "MainCamera");
    const log: string[] = [];
    const extension = behaviourExtension("fx-a", [loggingBehaviour("a", log)]);
    await install(engine, extension);

    await engine.unuse("fx-a");
    await engine.unuse("@gwenjs/camera2d");
    await engine.use(Camera2DPlugin());
    await engine.use(extension);
    await engine.advance(1 / 60);

    expect(extensionOf(engine).cameras()).toEqual([made.id]);
    expect(extensionOf(engine).registrations).toBe(1);
    expect(log).toEqual([`a:${String(made.id)}`]);
  });

  it("a registration left behind by a removed camera2d is gone once it is installed again", async () => {
    const engine = await makeCameraEngine();
    extensionOf(engine).behaviours.register("leak", loggingBehaviour("leak", []));
    expect(extensionOf(engine).registrations).toBe(1);

    await engine.unuse("@gwenjs/camera2d");
    await engine.use(Camera2DPlugin());

    expect(extensionOf(engine).registrations).toBe(0);
  });

  it("camera2d cannot be removed while an extension needs it", async () => {
    const engine = await makeCameraEngine();
    await install(engine, behaviourExtension("fx-a", [loggingBehaviour("a", [])]));

    const error = await engine.unuse("@gwenjs/camera2d").then(
      () => undefined,
      (reason: unknown) => reason,
    );

    expect(error).toMatchObject({ code: "CORE:PLUGIN_IN_USE", dependents: ["fx-a"] });
  });
});
