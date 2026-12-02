# @gwenjs/camera2d

2D camera plugin for GWEN: viewport binding, follow, paths, shake, bounds, pixel snapping and layer parallax.

## Install

```sh
pnpm add @gwenjs/camera2d
```

The plugin needs `camera-core` from the framework, which the GWEN build installs for you. Declare the module in `gwen.config.ts`:

```ts
import { defineConfig } from "@gwenjs/app";

export default defineConfig({ modules: ["@gwenjs/camera2d"] });
```

## Usage

```ts
import { defineSystem } from "@gwenjs/core/system";

export const CameraSystem2D = defineSystem("CameraSystem2D", () => {
  const camera = use2DCamera({ zoom: 2, position: { x: 0, y: 0 } });
  usePixelPerfect();
  useParallax([{ layer: "background", factor: { x: 0.5, y: 0.5 } }]);
  camera.follow(playerId, { lerp: 0.1 });
});
```

`useParallax` writes the factor on the shared layer manager and does nothing when none is installed. The renderers apply it. A layer no registered renderer declares throws `RENDERER:UNKNOWN_LAYER`, so register the renderer first.

## Public API

Root entry `@gwenjs/camera2d`:

- `Camera2DPlugin`: the plugin, `requires` the `camera-core` plugin.
- `use2DCamera`: creates a camera entity and returns a `Camera2DHandle`; options are `Use2DCameraOpts`.
- `createCamera2DHandle`: wraps an existing camera entity in a `Camera2DHandle`.
- `usePixelPerfect`: snaps the camera position to whole pixels after each update.
- `useParallax`: sets the parallax factor of named layers; each entry is a `ParallaxLayer`.
- `Rect`: the bounds rectangle type.

Subpath `@gwenjs/camera2d/module`: the `defineGwenModule` declaration (default export).
