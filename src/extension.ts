/**
 * @file The extension surface of `@gwenjs/camera2d`: the only file an extension imports.
 *
 * An extension names the base in `requires.plugins` with literals
 * (`{ name: "@gwenjs/camera2d", extensionApi: { major: 1, minor: 0 } }`), reads the service
 * `camera2d:extension` in its `setup`, registers behaviours and listens to the `camera2d:*` hooks.
 * Nothing else of the plugin is open to it.
 */

import type { EntityId } from "@gwenjs/core";
import type { ExtensionRegistry } from "@gwenjs/kit/plugin";
import type { GwenExtensionService } from "@gwenjs/schema";
import "./augment.js";
import type { Camera2DHandle } from "./types.js";

export { Camera2DHooks } from "./hooks.js";
export type { Camera2DHandle, Rect } from "./types.js";

/** Version of the extension surface of `@gwenjs/camera2d`. It is not the package version. */
export const CAMERA2D_EXTENSION_API = Object.freeze({ major: 1, minor: 0 } as const);

/** The runtime name of the camera plugin: what an extension writes in `requires.plugins`. */
export const CAMERA2D_PLUGIN_NAME = "@gwenjs/camera2d" as const;

/** A contribution run once per frame for every camera made by `use2DCamera`. */
export interface Camera2DBehaviour {
  /** A readable name, for diagnostics. */
  readonly name: string;
  /**
   * Runs in `engine:update`, before camera-core projects the camera in `engine:after-update`.
   * `dt` is the frame delta in seconds. A throw is reported on `engine.errors` and removes the
   * behaviour.
   */
  update(id: EntityId, handle: Camera2DHandle, dt: number): void;
}

/** The `camera2d:extension` service. Extensions read the cameras and register behaviours. */
export interface Camera2DExtensionService extends GwenExtensionService {
  /** The cameras `use2DCamera` made and whose scope is still alive, in creation order. */
  cameras(): readonly EntityId[];
  /** The handle of camera `id`, or `undefined` when `id` is not one of `cameras()`. */
  handle(id: EntityId): Camera2DHandle | undefined;
  /** Behaviours in registration order. */
  readonly behaviours: ExtensionRegistry<Camera2DBehaviour>;
}
