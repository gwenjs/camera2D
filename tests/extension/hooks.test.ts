import type { EntityId } from "@gwenjs/schema";
import { afterEach, describe, expect, it } from "vitest";
import { stopEngines } from "../support/engines.js";
import {
  addCamera,
  extensionOf,
  install,
  hookExtension,
  makeCameraEngine,
  recordErrors,
} from "../support/extension.js";

afterEach(stopEngines);

describe("camera2d hooks", () => {
  it("camera2d:camera-added fires once per use2DCamera with the id, after the camera is listed", async () => {
    const engine = await makeCameraEngine();
    const seen: Array<{ id: EntityId; listed: readonly EntityId[]; hasHandle: boolean }> = [];
    await install(
      engine,
      hookExtension("fx-added", {
        added: (id) =>
          seen.push({
            id,
            listed: extensionOf(engine).cameras(),
            hasHandle: extensionOf(engine).handle(id) !== undefined,
          }),
      }),
    );

    const made = await addCamera(engine, "MainCamera");

    expect(seen).toEqual([{ id: made.id, listed: [made.id], hasHandle: true }]);
  });

  it("camera2d:camera-removed fires when the scope ends, after the camera is unlisted and before its entity is destroyed", async () => {
    const engine = await makeCameraEngine();
    const made = await addCamera(engine, "MainCamera");
    const seen: Array<{ id: EntityId; listed: readonly EntityId[]; alive: boolean }> = [];
    await install(
      engine,
      hookExtension("fx-removed", {
        removed: (id) =>
          seen.push({ id, listed: extensionOf(engine).cameras(), alive: engine.isAlive(id) }),
      }),
    );

    await engine.unuse("MainCamera");

    expect(seen).toEqual([{ id: made.id, listed: [], alive: true }]);
    expect(engine.isAlive(made.id)).toBe(false);
  });

  it("a camera2d:camera-added listener of an extension that throws is reported and the camera is still made", async () => {
    const engine = await makeCameraEngine();
    const boom = new Error("listener failed");
    await install(
      engine,
      hookExtension("fx-bad", {
        added: () => {
          throw boom;
        },
      }),
    );
    const recorded = recordErrors(engine);

    const made = await addCamera(engine, "MainCamera");
    await engine.advance(1 / 60);
    recorded.stop();

    expect(extensionOf(engine).cameras()).toEqual([made.id]);
    expect(recorded.events.map((event) => event.error)).toContain(boom);
  });

  it("the camera hook listeners of an extension stop when the extension is removed", async () => {
    const engine = await makeCameraEngine();
    const seen: EntityId[] = [];
    await install(engine, hookExtension("fx-a", { added: (id) => seen.push(id) }));
    await addCamera(engine, "FirstCamera");

    await engine.unuse("fx-a");
    await addCamera(engine, "SecondCamera");

    expect(seen).toHaveLength(1);
  });

  it("stopping the engine fires camera2d:camera-removed for each camera it releases", async () => {
    const engine = await makeCameraEngine();
    const first = await addCamera(engine, "FirstCamera");
    const second = await addCamera(engine, "SecondCamera");
    const seen: EntityId[] = [];
    engine.hooks.hook("camera2d:camera-removed", (id) => seen.push(id));

    await engine.stop();

    expect([...seen].sort()).toEqual([first.id, second.id].sort());
  });
});
