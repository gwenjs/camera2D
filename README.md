# @gwenjs/camera2d

2D camera plugin for GWEN: viewport binding, follow, paths, shake, bounds, pixel snapping and layer parallax.

## Install

```sh
pnpm add @gwenjs/camera2d
```

The plugin needs `camera-core` from the framework, which the GWEN build installs for you. Declare the module in `gwen.config.ts`:

```ts
import { defineConfig } from "@gwenjs/app";
import camera2d from "@gwenjs/camera2d/module";

export default defineConfig({ modules: [camera2d()] });
```

## Usage

```ts
import { defineSystem } from "@gwenjs/core/system";

export const CameraSystem2D = defineSystem("CameraSystem2D", () => {
  const camera = use2DCamera({ zoom: 2 });
  usePixelPerfect();
  useParallax([{ layer: "background", factor: { x: 0.5, y: 0.5 } }]);
  camera.follow(playerId, { lerp: 0.1 });
});
```

With no `position`, the camera starts on the first target it follows; with one, it starts there and glides.

`follow` reads the 2D transform of the target (`useTransform()`), never its `Camera`; `offsetSpace: "heading"` turns the offset with the target rotation. `shake(intensity, { maxOffset, maxAngle, decay })` moves the camera up to 20 px by default. A dead target, a target with no 2D transform, a pooled target its pool released or an option out of range throws (`CAMERA:FOLLOW_TARGET_DEAD`, `CAMERA:FOLLOW_TARGET_NO_TRANSFORM`, `CAMERA:FOLLOW_TARGET_DORMANT`, `CAMERA:INVALID_FOLLOW_OPTIONS`, `CAMERA:INVALID_SHAKE_OPTIONS`). See the API reference.

`useParallax` writes the factor on the shared layer manager and does nothing when none is installed. The renderers apply it. A layer no registered renderer declares throws `RENDERER:UNKNOWN_LAYER`, so register the renderer first.

## Public API

Root entry `@gwenjs/camera2d`. `use2DCamera` is the normal game form; `useCamera` from `@gwenjs/camera-core` is the building block for a custom camera plugin.

- `Camera2DPlugin`: the plugin, `requires` the `camera-core` plugin.
- `use2DCamera`: creates a camera entity and returns a `Camera2DHandle`; options are `Use2DCameraOpts`. Viewports declared in `gwen.config.ts`, or the default `main`, exist as soon as the render host is installed, so a system, scene or actor factory can call `use2DCamera()` before the engine starts. The default `main` viewport exists only when `gwen.config.ts` declares no viewport: once you declare `viewports`, declare `main` too if a camera uses it.
- `createCamera2DHandle`: wraps an existing camera entity in a `Camera2DHandle`.
- `usePixelPerfect`: snaps the camera position to whole world units (whole pixels at zoom 1) after each update, and in a picture drawn before the first one; the drawn camera is on them too, between two steps (one exception, in the API page).
- `useParallax`: sets the parallax factor of named layers; each entry is a `ParallaxLayer`.
- `Rect`: the bounds of a camera, as a box. `bounds` and `setBounds()` also take the sides `minX`, `maxX`, `minY` and `maxY`: one left out is open. They hold what it shows, or its centre with `holds: "center"`.

Subpath `@gwenjs/camera2d/module`: the `defineGwenModule` declaration (default export).

## Extending

`Camera2DPlugin` is a base: another plugin can layer behaviour on the cameras `use2DCamera` makes. The extension surface is the `./extension` entry (`@gwenjs/camera2d/extension`), and nothing else of the package is open to it. Its API version is `CAMERA2D_EXTENSION_API` (`{ major: 1, minor: 0 }`); the plugin name is `CAMERA2D_PLUGIN_NAME`.

An extension names the base in `requires.plugins` with the version as literals, then reads the service `camera2d:extension` (`Camera2DExtensionService`) in its `setup`:

- `cameras()` lists the cameras `use2DCamera` made, in creation order; `handle(id)` returns the `Camera2DHandle` of one.
- `behaviours` is a registry of `Camera2DBehaviour`. Each registered behaviour runs once per frame for every camera, in `engine:update`, before camera-core projects the camera. A behaviour that throws is reported on `engine.errors` with the code `CAMERA2D:BEHAVIOUR_FAILED` and removed.
- The hooks `camera2d:camera-added` and `camera2d:camera-removed` (`Camera2DHooks`) carry the camera id.

```ts
requires: { plugins: [{ name: "@gwenjs/camera2d", extensionApi: { major: 1, minor: 0 } }] },
setup(engine) {
  const cameras = engine.inject("camera2d:extension");
  onCleanup(cameras.behaviours.register("my-plugin", { name: "sway", update: (id, camera, dt) => camera.shake(dt) }));
},
```
