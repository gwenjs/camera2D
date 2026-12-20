import { isEntityDormant, useEngine } from "#gwen/core";
import type { EntityId } from "@gwenjs/schema";
import { createExtensionRegistry, definePlugin } from "@gwenjs/kit/plugin";
import "./augment.js";
import { cameraTracker } from "./cameras.js";
import { CAMERA2D_EXTENSION_API, CAMERA2D_PLUGIN_NAME } from "./extension.js";
import type { Camera2DBehaviour } from "./extension.js";
import type { Camera2DHandle } from "./types.js";

/** Code reported on `engine.errors` when a behaviour throws; the behaviour is then removed. */
export const BEHAVIOUR_FAILED = "CAMERA2D:BEHAVIOUR_FAILED";

/** Name of the registry, as it appears in the `source` of the reported error. */
export const BEHAVIOURS = "camera2d:behaviours";

export const Camera2DPlugin = definePlugin(
  { provides: ["camera2d:extension"], extensionApi: CAMERA2D_EXTENSION_API },
  () => ({
    name: CAMERA2D_PLUGIN_NAME,
    requires: { plugins: ["camera-core"], optional: ["layerManager"] },
    setup(engine) {
      // The engine as the plugin sees it from `setup` has neither `errors` nor `isAlive`.
      const full = useEngine("Camera2DPlugin");
      const tracker = cameraTracker(full);
      const behaviours = createExtensionRegistry<Camera2DBehaviour>({ name: BEHAVIOURS });

      // The frame state read by `run`: one callback for every camera, no allocation per frame.
      let currentId: EntityId;
      let currentHandle: Camera2DHandle;
      let currentDt = 0;
      const run = (behaviour: Camera2DBehaviour): void => {
        behaviour.update(currentId, currentHandle, currentDt);
      };

      engine.provide("camera2d:extension", {
        extensionApi: CAMERA2D_EXTENSION_API,
        get registrations() {
          return behaviours.size;
        },
        cameras: () => tracker.ids,
        handle: (id) => tracker.handles.get(id),
        behaviours,
      });

      // `engine:update` runs before camera-core projects the cameras in `engine:after-update`.
      engine.hooks.hook("engine:update", (dt: number) => {
        if (behaviours.size === 0) return;
        currentDt = dt;
        // `ids` is replaced when a camera is added or removed: a camera made by a behaviour runs next frame.
        for (const id of tracker.ids) {
          const handle = tracker.handles.get(id);
          if (handle === undefined || !full.isAlive(id)) continue;
          // The camera of a sleeping `keepAlive` scene is dormant: no behaviour runs on it.
          if (
            (typeof __GWEN_SCENE_KEEPALIVE__ !== "undefined" ? __GWEN_SCENE_KEEPALIVE__ : true) &&
            isEntityDormant(full, id)
          ) {
            continue;
          }
          currentId = id;
          currentHandle = handle;
          behaviours.invokeEach(full.errors, BEHAVIOUR_FAILED, run);
        }
      });
    },
  }),
);
