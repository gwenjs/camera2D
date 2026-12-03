import { GwenPluginExtensionApiError } from "@gwenjs/core";
import { afterEach, describe, expect, it } from "vitest";
import { makeEngine, rejection, stopEngines } from "../support/engines.js";
import {
  addCamera,
  behaviourExtension,
  extensionOf,
  loggingBehaviour,
  makeCameraEngine,
} from "../support/extension.js";
import { Camera2DPlugin } from "../../src/plugin.js";
import { CameraCorePlugin } from "@gwenjs/camera-core";

afterEach(stopEngines);

describe("camera2d extension service", () => {
  it("camera2d provides camera2d:extension with extensionApi 1.0 and no registration", async () => {
    const engine = await makeCameraEngine();

    const service = extensionOf(engine);

    expect(service.extensionApi).toEqual({ major: 1, minor: 0 });
    expect(service.registrations).toBe(0);
    expect(service.cameras()).toEqual([]);
  });

  it("cameras() lists the cameras use2DCamera made in creation order and handle(id) returns the handle it returned", async () => {
    const engine = await makeCameraEngine();

    const first = await addCamera(engine, "FirstCamera");
    const second = await addCamera(engine, "SecondCamera");

    const service = extensionOf(engine);
    expect(service.cameras()).toEqual([first.id, second.id]);
    expect(service.handle(first.id)).toBe(first.handle);
    expect(service.handle(second.id)).toBe(second.handle);
  });

  it("handle(id) is undefined for an entity that use2DCamera did not make", async () => {
    const engine = await makeCameraEngine();
    await addCamera(engine, "OnlyCamera");

    expect(extensionOf(engine).handle(engine.createEntity())).toBeUndefined();
  });

  it("a camera whose scope ended is no longer listed", async () => {
    const engine = await makeCameraEngine();
    const kept = await addCamera(engine, "KeptCamera");
    const gone = await addCamera(engine, "GoneCamera");

    await engine.unuse("GoneCamera");

    const service = extensionOf(engine);
    expect(service.cameras()).toEqual([kept.id]);
    expect(service.handle(gone.id)).toBeUndefined();
  });

  it("two engines list their own cameras", async () => {
    const engineA = await makeCameraEngine();
    const engineB = await makeCameraEngine();

    const inA = await addCamera(engineA, "CameraA");

    expect(extensionOf(engineA).cameras()).toEqual([inA.id]);
    expect(extensionOf(engineB).cameras()).toEqual([]);
  });

  it("cameras made before the plugin is installed are listed once it is", async () => {
    const engine = await makeEngine();
    await engine.use(CameraCorePlugin());
    const early = await addCamera(engine, "EarlyCamera");

    await engine.use(Camera2DPlugin());

    expect(extensionOf(engine).cameras()).toEqual([early.id]);
  });

  it("an extension built for extension API 1.0 installs after camera2d and its behaviour is counted", async () => {
    const engine = await makeCameraEngine();

    const error = await rejection(
      engine.use(behaviourExtension("fx-a", [loggingBehaviour("a", [])])),
    );

    expect(error).toBeUndefined();
    expect(extensionOf(engine).registrations).toBe(1);
  });

  it("an extension built for a minor newer than the installed one is rejected with CORE:PLUGIN_EXTENSION_API_MISMATCH and installs nothing", async () => {
    const engine = await makeCameraEngine();

    const error = await rejection(
      engine.use(behaviourExtension("fx-minor", [loggingBehaviour("m", [])], 1)),
    );

    expect(error).toBeInstanceOf(GwenPluginExtensionApiError);
    expect(error).toMatchObject({
      code: "CORE:PLUGIN_EXTENSION_API_MISMATCH",
      plugin: "fx-minor",
      mismatches: [
        {
          base: "@gwenjs/camera2d",
          required: { major: 1, minor: 1 },
          actual: { major: 1, minor: 0 },
        },
      ],
    });
    expect(extensionOf(engine).registrations).toBe(0);
  });
});
