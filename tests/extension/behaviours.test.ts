import type { EntityId } from "@gwenjs/schema";
import { afterEach, describe, expect, it } from "vitest";
import type { Camera2DBehaviour } from "../../src/extension.js";
import { stopEngines } from "../support/engines.js";
import {
  addCamera,
  behaviourExtension,
  extensionOf,
  install,
  loggingBehaviour,
  makeCameraEngine,
  recordErrors,
} from "../support/extension.js";

afterEach(stopEngines);

const CODE = "CAMERA2D:BEHAVIOUR_FAILED";

describe("camera2d behaviours", () => {
  it("a behaviour is called once per frame for each camera with its id, its handle and dt", async () => {
    const engine = await makeCameraEngine();
    const first = await addCamera(engine, "FirstCamera");
    const second = await addCamera(engine, "SecondCamera");
    const calls: Array<{ id: EntityId; handle: unknown; dt: number }> = [];
    const spy: Camera2DBehaviour = {
      name: "spy",
      update: (id, handle, dt) => calls.push({ id, handle, dt }),
    };
    await install(engine, behaviourExtension("fx-spy", [spy]));

    await engine.advance(1 / 60);
    await engine.advance(1 / 30);

    expect(calls).toEqual([
      { id: first.id, handle: first.handle, dt: 1 / 60 },
      { id: second.id, handle: second.handle, dt: 1 / 60 },
      { id: first.id, handle: first.handle, dt: 1 / 30 },
      { id: second.id, handle: second.handle, dt: 1 / 30 },
    ]);
  });

  it("behaviours of two extensions run in registration order for each camera", async () => {
    const engine = await makeCameraEngine();
    const first = await addCamera(engine, "FirstCamera");
    const second = await addCamera(engine, "SecondCamera");
    const log: string[] = [];
    await install(engine, behaviourExtension("fx-a", [loggingBehaviour("a", log)]));
    await install(engine, behaviourExtension("fx-b", [loggingBehaviour("b", log)]));

    await engine.advance(1 / 60);

    expect(log).toEqual([
      `a:${String(first.id)}`,
      `b:${String(first.id)}`,
      `a:${String(second.id)}`,
      `b:${String(second.id)}`,
    ]);
  });

  it("a behaviour runs before camera-core projects the camera in the same frame", async () => {
    const engine = await makeCameraEngine();
    await addCamera(engine, "MainCamera");
    const move: Camera2DBehaviour = {
      name: "move",
      update: (_id, handle) => handle.setPosition(40, 30),
    };
    await install(engine, behaviourExtension("fx-move", [move]));

    await engine.advance(1 / 60);

    expect(engine.inject("cameraManager").get("main")?.worldTransform.position).toMatchObject({
      x: 40,
      y: 30,
    });
  });

  it("a behaviour that throws is reported once with its owner and removed, and the next behaviour still runs", async () => {
    const engine = await makeCameraEngine();
    const { id } = await addCamera(engine, "MainCamera");
    const log: string[] = [];
    const boom = new Error("behaviour failed");
    const failing: Camera2DBehaviour = {
      name: "failing",
      update() {
        throw boom;
      },
    };
    await install(engine, behaviourExtension("fx-bad", [failing]));
    await install(engine, behaviourExtension("fx-good", [loggingBehaviour("good", log)]));
    const recorded = recordErrors(engine);

    await engine.advance(1 / 60);
    await engine.advance(1 / 60);
    recorded.stop();

    const reported = recorded.events.filter((event) => event.code === CODE);
    expect(reported).toHaveLength(1);
    expect(reported[0]).toMatchObject({
      level: "error",
      code: CODE,
      error: boom,
      source: "camera2d:behaviours",
      target: { kind: "plugin", id: "fx-bad", name: "fx-bad" },
    });
    expect(log).toEqual([`good:${String(id)}`, `good:${String(id)}`]);
    expect(extensionOf(engine).registrations).toBe(1);
  });

  it("a behaviour that throws for one camera is removed and not called for the next camera", async () => {
    const engine = await makeCameraEngine();
    const first = await addCamera(engine, "FirstCamera");
    await addCamera(engine, "SecondCamera");
    const seen: EntityId[] = [];
    const failing: Camera2DBehaviour = {
      name: "failing",
      update(id) {
        seen.push(id);
        throw new Error("behaviour failed");
      },
    };
    await install(engine, behaviourExtension("fx-bad", [failing]));

    await engine.advance(1 / 60);
    await engine.advance(1 / 60);

    expect(seen).toEqual([first.id]);
  });

  it("the behaviours of an extension are removed with the extension", async () => {
    const engine = await makeCameraEngine();
    await addCamera(engine, "MainCamera");
    const log: string[] = [];
    await install(engine, behaviourExtension("fx-a", [loggingBehaviour("a", log)]));
    await engine.advance(1 / 60);
    expect(extensionOf(engine).registrations).toBe(1);

    await engine.unuse("fx-a");
    await engine.advance(1 / 60);

    expect(extensionOf(engine).registrations).toBe(0);
    expect(log).toHaveLength(1);
  });

  it("a camera whose entity was destroyed is skipped and the behaviours stay registered", async () => {
    const engine = await makeCameraEngine();
    const dead = await addCamera(engine, "DeadCamera");
    const live = await addCamera(engine, "LiveCamera");
    const log: string[] = [];
    await install(engine, behaviourExtension("fx-a", [loggingBehaviour("a", log)]));
    engine.destroyEntity(dead.id);

    await engine.advance(1 / 60);

    expect(log).toEqual([`a:${String(live.id)}`]);
    expect(extensionOf(engine).registrations).toBe(1);
  });

  it("a frame with no behaviour calls nothing and reports nothing", async () => {
    const engine = await makeCameraEngine();
    await addCamera(engine, "MainCamera");
    const recorded = recordErrors(engine);

    await engine.advance(1 / 60);
    recorded.stop();

    expect(recorded.events.filter((event) => event.code.startsWith("CAMERA2D:"))).toEqual([]);
    expect(extensionOf(engine).registrations).toBe(0);
  });
});
