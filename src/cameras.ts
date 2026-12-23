import { createEngineLocal } from "#gwen/core";
import type { EntityId, GwenPluginEngine } from "@gwenjs/schema";
import type { Camera2DHandle } from "./types.js";

/** The cameras `use2DCamera` made on one engine. `ids` is replaced, never mutated. */
interface CameraTracker {
  readonly handles: Map<EntityId, Camera2DHandle>;
  ids: readonly EntityId[];
}

const trackers = createEngineLocal<CameraTracker>(() => ({ handles: new Map(), ids: [] }));

/** The cameras of `engine`. Per engine, so it outlives a swap of the plugin. */
export function cameraTracker(engine: GwenPluginEngine): CameraTracker {
  return trackers.get(engine);
}

/** Lists `id` with its `handle`. */
export function trackCamera(engine: GwenPluginEngine, id: EntityId, handle: Camera2DHandle): void {
  const tracker = trackers.get(engine);
  tracker.handles.set(id, handle);
  tracker.ids = [...tracker.ids, id];
}

/** Unlists `id`. Returns `false` when it was not listed. */
export function untrackCamera(engine: GwenPluginEngine, id: EntityId): boolean {
  const tracker = trackers.get(engine);
  if (!tracker.handles.delete(id)) return false;
  tracker.ids = tracker.ids.filter((tracked) => tracked !== id);
  return true;
}
