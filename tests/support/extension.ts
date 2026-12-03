import { Camera, CameraCorePlugin } from "@gwenjs/camera-core";
import { onCleanup } from "@gwenjs/core";
import type { EntityId, GwenEngine, GwenPlugin } from "@gwenjs/core";
import { defineSystem } from "@gwenjs/core/system";
import { definePlugin } from "@gwenjs/kit/plugin";
import type { GwenErrorPayload } from "@gwenjs/schema";
import { expect } from "vitest";
import type { Camera2DBehaviour, Camera2DExtensionService } from "../../src/extension.js";
import { Camera2DPlugin } from "../../src/plugin.js";
import { use2DCamera } from "../../src/use-2d-camera.js";
import type { Camera2DHandle, Use2DCameraOpts } from "../../src/types.js";
import { makeEngine } from "./engines.js";

/** The `camera2d:extension` service of `engine`. Absent is a failed assertion, never a throw. */
export function extensionOf(engine: GwenEngine): Camera2DExtensionService {
  const service = engine.tryInject("camera2d:extension");
  expect(service !== undefined, "camera2d:extension is provided").toBe(true);
  if (service === undefined) throw new Error("unreachable");
  return service;
}

/**
 * Installs `plugin` on `engine`. The service is asserted FIRST, so that a base without the extension
 * point fails an assertion and not the `use()` of an extension that needs it.
 */
export async function install(engine: GwenEngine, plugin: GwenPlugin): Promise<void> {
  extensionOf(engine);
  await engine.use(plugin);
}

/** A real engine with the render host, a `main` viewport, camera-core and camera2d installed. */
export async function makeCameraEngine(): Promise<GwenEngine> {
  const engine = await makeEngine();
  await engine.use(CameraCorePlugin());
  await engine.use(Camera2DPlugin());
  return engine;
}

/** What `addCamera` made: the entity and the handle `use2DCamera` returned. */
export interface MadeCamera {
  readonly id: EntityId;
  readonly handle: Camera2DHandle;
}

/** Installs the system `name`, which calls `use2DCamera(opts)`. Remove the camera with `unuse(name)`. */
export async function addCamera(
  engine: GwenEngine,
  name: string,
  opts?: Use2DCameraOpts,
): Promise<MadeCamera> {
  let handle: Camera2DHandle | undefined;
  const before = new Set<EntityId>([...engine.createLiveQuery([Camera])].map((row) => row.id));
  await engine.use(
    defineSystem(name, () => {
      handle = use2DCamera(opts);
    })(),
  );
  const made = [...engine.createLiveQuery([Camera])]
    .map((row) => row.id)
    .filter((id) => !before.has(id));
  expect(made.length, `${name} made one camera`).toBe(1);
  expect(handle !== undefined, `${name} returned a handle`).toBe(true);
  const [id] = made;
  if (id === undefined || handle === undefined) throw new Error("unreachable");
  return { id, handle };
}

/** A behaviour that appends `${label}:${id}` to `log` at each call. */
export function loggingBehaviour(label: string, log: string[]): Camera2DBehaviour {
  return {
    name: label,
    update(id) {
      log.push(`${label}:${String(id)}`);
    },
  };
}

/**
 * An extension of the camera plugin as a community author writes it (ticket C6): the base is named
 * by the object form with literals, the behaviours are registered in `setup` and disposed by
 * `onCleanup`. `minor` is the minor of the extension API the extension was built for.
 */
export function behaviourExtension(
  name: string,
  behaviours: readonly Camera2DBehaviour[],
  minor = 0,
): GwenPlugin {
  const create = definePlugin({ provides: [] }, () => ({
    name,
    requires: { plugins: [{ name: "@gwenjs/camera2d", extensionApi: { major: 1, minor } }] },
    setup(engine) {
      const service = engine.inject("camera2d:extension");
      for (const behaviour of behaviours) onCleanup(service.behaviours.register(name, behaviour));
    },
  }));
  return create();
}

/** An extension that listens to the camera hooks in its `setup`, through the scoped hook. */
export function hookExtension(
  name: string,
  listeners: {
    readonly added?: (id: EntityId) => void;
    readonly removed?: (id: EntityId) => void;
  },
): GwenPlugin {
  const create = definePlugin({ provides: [] }, () => ({
    name,
    requires: { plugins: [{ name: "@gwenjs/camera2d", extensionApi: { major: 1, minor: 0 } }] },
    setup(engine) {
      if (listeners.added) engine.hooks.hook("camera2d:camera-added", listeners.added);
      if (listeners.removed) engine.hooks.hook("camera2d:camera-removed", listeners.removed);
    },
  }));
  return create();
}

/** Records every payload of `engine.errors` until the returned function is called. */
export function recordErrors(engine: GwenEngine): { events: GwenErrorPayload[]; stop(): void } {
  const events: GwenErrorPayload[] = [];
  const stop = engine.errors.on((event) => events.push(event));
  return { events, stop };
}
