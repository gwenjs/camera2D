import { defineHooks } from "#gwen/core";
import type { EntityId } from "@gwenjs/schema";

/**
 * The runtime hooks `@gwenjs/camera2d` emits, all in the `camera2d` namespace.
 * `augment.ts` merges them into `GwenRuntimeHooks`.
 */
export const Camera2DHooks = defineHooks({
  /** Fired when `use2DCamera` has created a camera, after it is listed by `cameras()`. */
  "camera2d:camera-added": (_id: EntityId): void => undefined,
  /** Fired when the scope of a camera ends, while its entity is still alive and no longer listed. */
  "camera2d:camera-removed": (_id: EntityId): void => undefined,
});
