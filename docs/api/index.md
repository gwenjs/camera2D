# API Reference

`use2DCamera` is the normal game form. `useCamera` from `@gwenjs/camera-core` is the building block for a custom camera plugin.

## Root entry `@gwenjs/camera2d`

### `use2DCamera(opts?)`

Creates a camera entity, binds it to a viewport and returns its handle. Call it inside a system, scene or actor factory.

```typescript
function use2DCamera(opts?: Use2DCameraOpts): Camera2DHandle
```

```typescript
import { defineSystem } from '@gwenjs/core/system'
import { use2DCamera } from '@gwenjs/camera2d'

export const CameraSystem2D = defineSystem('CameraSystem2D', () => {
  const camera = use2DCamera({ zoom: 2 })
  camera.follow(playerId, { lerp: 0.1 })
})
```

The `viewport` option names the viewport the camera renders to; it defaults to `main`. Viewports declared in `gwen.config.ts`, or the default `main`, exist as soon as the render host is installed, so a system, scene or actor factory can call `use2DCamera()` before the engine starts. The default `main` viewport exists only when `gwen.config.ts` declares no viewport: once you declare `viewports`, declare `main` too if a camera uses it.

The camera draws what lies within 1000 world units in front of the plane `z = 0`, and 1000 behind it. A renderer that draws 3D objects cuts what is farther.

**Throws** `CameraViewportNotFoundError` (`CAMERA:VIEWPORT_NOT_FOUND`) when the viewport does not exist.

**Throws** `GwenPluginNotFoundError` (`CORE:PLUGIN_NOT_FOUND`) in dev when camera-core is not installed: nothing would draw the camera. In a scene, or on a running engine, the call throws before any entity exists. In the setup of a plugin or a system before the start, camera-core can still come: `engine.start()` rejects if it did not. The fix is `modules: [camera2d()]` in `gwen.config.ts`. With no config file, await `engine.use(CameraCorePlugin())` before the first scene: a scene that installs it itself with `useSystem()` makes its camera in `onEnter`, not in its factory. `Camera2DPlugin` itself is not needed to draw the camera.

### `Use2DCameraOpts`

```typescript
interface Use2DCameraOpts {
  viewport?: string
  priority?: number
  zoom?: number
  position?: Vec2
  follow?: EntityId
  lerp?: number
  offset?: Vec2
  offsetSpace?: FollowOffsetSpace // 'world' | 'heading'
  bounds?: Rect | BoundsOpts2D // never both in one object
  clock?: CameraClock // 'sim' | 'real'
}
```

#### Where the camera starts

- With a `position`, the origin included, the camera starts there, then glides to what it follows. An axis left out is 0: TypeScript asks for both, so this is for JavaScript and data files.
- With no `position`, it starts on the first target it follows, `offset` and `bounds` included, then glides. The `follow` option and `follow()` do the same.
- With no `position`, nothing to follow and no path, it stays at the origin.

In each case, `bounds` apply: [what the camera shows](#bounds) stays inside them.

`setPosition()` also gives the camera a place, and so does `playPath()` once a step has run: a later follow glides from it.

`follow`, `lerp`, `offset` and `offsetSpace` go to `setCameraFollow` like `Camera2DHandle.follow` below. When that call throws, `use2DCamera` destroys the camera entity it made and rethrows the error unchanged. The scope that calls `use2DCamera` owns the camera from its first line: when the scope ends, the camera is destroyed and `camera2d:camera-removed` fires once.

`clock` is the camera-core clock of the camera. `'sim'`: follow, path and shake stop while the game is paused and slow down with `timeScale`. `'real'`: they keep running (a menu camera). Omitted: `'real'` in a modal overlay scene, `'sim'` elsewhere. In dev, another value throws `CAMERA:INVALID_CLOCK`, and `'real'` in a build with the feature `cameraRealClock` off throws `CAMERA:FEATURE_DISABLED`, before any entity exists. The real clock is camera-core's build feature `cameraRealClock`: the camera2D module turns it on for a `use2DCamera({ clock: 'real' })` or a `shake(intensity, { clock: 'real' })` in the game, and a modal overlay scene turns it on through `sceneStack`.

Behaviours of the `camera2d:extension` registry do not run on the camera of a sleeping `keepAlive` scene: its entity is dormant.

### `Camera2DHandle`

What `use2DCamera` returns.

```typescript
interface Camera2DHandle {
  follow(targetId: EntityId, opts?: { lerp?: number; offset?: Vec2; offsetSpace?: FollowOffsetSpace }): void
  setPosition(x: number, y: number): void
  playPath(waypoints: CameraWaypoint[], opts?: PathOpts): void
  setZoom(zoom: number): void
  setBounds(bounds: Rect | BoundsOpts2D | null): void
  setViewport(viewportId: string): void
  shake(intensity: number, opts?: ShakeOpts): void
  activate(): void
  deactivate(): void
}
```

#### `follow(targetId, opts?)`

The camera follows the 2D transform of `targetId` (the one `useTransform()` writes). A `Camera` component on the target is not read. The call goes to `setCameraFollow` from `@gwenjs/camera-core` and replaces the whole follow; it also stops a path. A camera that has [no place yet](#where-the-camera-starts) starts on the target.

| Option | Default | Meaning |
|---|---|---|
| `lerp` | `0.1` | Share of the distance covered per 1/60 s, from 0 to 1. `1` sits on the target each frame, `0` does not move. The first jump of a camera with no `position` does not use it. |
| `offset` | `{ x: 0, y: 0 }` | Distance kept from the target, in world units. |
| `offsetSpace` | `'world'` | `'world'` keeps the offset on the world axes. `'heading'` turns it with the target `rotation`. |

`setPosition` and `playPath` stop the follow.

#### `playPath(waypoints, opts?)`

The camera goes to one waypoint at a time, over its `duration` in seconds. `0` is a cut.

| Field | What the path does |
|---|---|
| `position` | Moves the camera, from the waypoint before or from its place. A 2D camera uses `z: 0`. |
| `zoom` | Goes from the zoom of the camera to this one. |
| `rotation` | Turns the camera by the short way. A 2D camera uses only `z`. |
| `easing` | Curves the move, the zoom and the turn. Default `linear`. |

A field left out does not change the camera. `onWaypoint(index)` runs for each waypoint reached, the last one too, then `onComplete` if the path does not loop. They run once the cameras of the step are placed: what they change is seen at the next step. A path started in `onComplete` plays. More in [camera paths](https://gwenjs.github.io/gwen/api/camera-core#camera-paths).

#### Bounds

The `bounds` option and `setBounds()` keep what the camera shows in the level: see [Keep the camera in the level](../guide/bounds.md). They take a [`Rect`](#parallaxlayer-and-rect), or the sides that stop the camera, the `BoundsOpts2D` of `@gwenjs/camera-core`. A side left out is open.

```typescript
camera.setBounds({ x: 0, y: 0, width: 4000, height: 2000 })
camera.setBounds({ minX: 0, maxX: 4000, maxY: 2000 }) // an open sky
camera.setBounds(null) // no bounds
```

In dev, a side that is not a number, or infinite on the wrong end, throws [`CAMERA2D:INVALID_BOUNDS`](./errors.md#camera2d-invalid-bounds).

#### `shake(intensity, opts?)`

Adds `intensity` trauma (the total is capped at 1). The options are camera-core `ShakeOpts`; an omitted option keeps the value the camera already stores.

| Option | Default | Meaning |
|---|---|---|
| `maxOffset` | `20` | Peak offset in screen pixels: a number for both axes, or `{ x, y }`. |
| `maxAngle` | `0` | Peak roll in radians, 0 to PI. A 2D camera applies only the roll. |
| `decay` | `1` | Trauma lost per second, above 0. |
| `clock` | the clock of the camera | `'real'`: this shake runs on real time on any camera (a shake under a pause menu). `'sim'`: it runs on the clock of the camera. |

#### Errors

The handle does not log these errors: they throw. A throwing call writes nothing, so a throwing `follow` keeps the previous follow. `CAMERA2D:INVALID_BOUNDS` is of this package, the others come from camera-core.

| Code | Thrown by | When |
|---|---|---|
| `CAMERA:FOLLOW_TARGET_DEAD` | `follow` | The target is destroyed. |
| `CAMERA:FOLLOW_TARGET_NO_TRANSFORM` | `follow` | The target is alive and has no 2D transform. |
| `CAMERA:FOLLOW_TARGET_DORMANT` | `follow` | The target is a pooled actor its pool released. A released target with no 2D transform gets `CAMERA:FOLLOW_TARGET_NO_TRANSFORM` first. The pool releases at the end of the frame, so a follow asked in the frame of the `release()` is accepted and the next frame fires `camera:follow-lost` with reason `dormant`. |
| `CAMERA:INVALID_FOLLOW_OPTIONS` | `follow` | An option is out of range, for example `lerp` above 1. |
| [`CAMERA2D:INVALID_BOUNDS`](./errors.md#camera2d-invalid-bounds) | `setBounds` | In dev, a side is not a number, or infinite on the wrong end. |
| [`CAMERA:NOT_A_CAMERA`](./errors.md) | `activate`, `deactivate`, `setZoom` | The entity is alive and has no `Camera`. On a destroyed camera, the three calls do nothing: a cleanup can call `deactivate()`. |
| [`CAMERA:NOT_A_CAMERA`](./errors.md) | `follow`, `setPosition`, `playPath`, `shake` | The entity has no `Camera`, or is destroyed. |
| `CAMERA:INVALID_SHAKE_OPTIONS` | `shake` | An option is out of range, for example a negative `maxOffset`. |

### `createCamera2DHandle(id, engine, log)`

Wraps an existing camera entity in a `Camera2DHandle`.

```typescript
function createCamera2DHandle(id: EntityId, engine: GwenPluginEngine, log: Pick<GwenLogger, 'error'>): Camera2DHandle
```

### `usePixelPerfect(viewportId?)`

Snaps the camera position of a viewport to whole world units (whole pixels at zoom 1) after each update, and marks it `pixelPerfect`: the camera is drawn on them between two steps too. A picture drawn before the first update is snapped too. The camera keeps its exact place, so a slow follow still arrives. A `lookAt` of `@gwenjs/camera3d` on the same camera aims from that exact place: without a shake, the drawn one is at most half a unit away on each axis at a step, one unit between two steps. A camera that another one hid at the last step is on them as soon as a picture shows it. If it shakes, its shake is not rounded until the next step. A package that pushes its own camera state gives a new object at each step: the grid writes in it. `viewportId` defaults to `main`.

```typescript
function usePixelPerfect(viewportId?: string): void
```

**Throws** `CameraViewportNotFoundError` (`CAMERA:VIEWPORT_NOT_FOUND`) when no viewport has this name at the call, as `use2DCamera({ viewport })` does. A viewport that has no camera yet is accepted. A game that declares its viewports without `main` must give a name.

### `useParallax(layers)`

Records the parallax factor of each named layer on the `layerManager` service. It does nothing when no layer manager is installed. A layer no registered renderer declares throws `RENDERER:UNKNOWN_LAYER`.

```typescript
function useParallax(layers: readonly ParallaxLayer[]): void
```

### `ParallaxLayer` and `Rect`

```typescript
interface ParallaxLayer {
  layer: string
  factor: { x: number; y: number }
}

interface Rect {
  x: number
  y: number
  width: number
  height: number
  holds?: 'view' | 'center' // default 'view'
}
```

### `Camera2DPlugin`

The plugin, made with `definePlugin`. It `requires` the `camera-core` plugin and provides the `camera2d:extension` service. Install it with `engine.use(Camera2DPlugin())` after `CameraCorePlugin`.

## Subpath `@gwenjs/camera2d/module`

The `defineGwenModule` declaration, as the default export. It takes no options. It adds `Camera2DPlugin` and the auto-imports `use2DCamera`, `useParallax` and `usePixelPerfect`.

## Subpath `@gwenjs/camera2d/extension`

The surface for a plugin that extends the camera: `CAMERA2D_EXTENSION_API`, `CAMERA2D_PLUGIN_NAME`, `Camera2DHooks` and the types `Camera2DBehaviour`, `Camera2DExtensionService`, `Camera2DHandle`, `Rect`. See the README section "Extending".

```typescript
interface Camera2DBehaviour {
  readonly name: string
  update(id: EntityId, handle: Camera2DHandle, dt: number): void
}
```
