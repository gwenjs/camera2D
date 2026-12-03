/**
 * Declaration merging: types the plugin name, the service and the hooks of `@gwenjs/camera2d`.
 * Loaded as a side effect of the `.` and `./extension` entries.
 */

import type { InferHooks } from "@gwenjs/schema";
import type { Camera2DExtensionService } from "./extension.js";
import type { Camera2DHooks } from "./hooks.js";

declare module "@gwenjs/schema" {
  interface GwenProvides {
    "camera2d:extension": Camera2DExtensionService;
  }

  interface GwenPluginRegistry {
    "@gwenjs/camera2d": { readonly extensionApi: { readonly major: 1; readonly minor: 0 } };
  }

  interface GwenRuntimeHooks extends InferHooks<typeof Camera2DHooks> {}
}
