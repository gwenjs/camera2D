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
  const camera = use2DCamera({ zoom: 2, position: { x: 0, y: 0 } })
  camera.follow(playerId, { lerp: 0.1 })
})
```

The `viewport` option names the viewport the camera renders to; it defaults to `main`. Viewports declared in `gwen.config.ts`, or the default `main`, exist as soon as the render host is installed, so a system, scene or actor factory can call `use2DCamera()` before the engine starts. The default `main` viewport exists only when `gwen.config.ts` declares no viewport: once you declare `viewports`, declare `main` too if a camera uses it.

**Throws** `CameraViewportNotFoundError` (`CAMERA:VIEWPORT_NOT_FOUND`) when the viewport does not exist.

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
  bounds?: Rect
}
```

### `Camera2DHandle`

What `use2DCamera` returns.

```typescript
interface Camera2DHandle {
  follow(targetId: EntityId, opts?: { lerp?: number; offset?: Vec2 }): void
  setPosition(x: number, y: number): void
  playPath(waypoints: CameraWaypoint[], opts?: PathOpts): void
  setZoom(zoom: number): void
  setBounds(rect: Rect | null): void
  setViewport(viewportId: string): void
  shake(intensity: number): void
  activate(): void
  deactivate(): void
}
```

### `createCamera2DHandle(id, engine, log)`

Wraps an existing camera entity in a `Camera2DHandle`.

```typescript
function createCamera2DHandle(id: EntityId, engine: GwenEngine, log: Pick<GwenLogger, 'error'>): Camera2DHandle
```

### `usePixelPerfect(viewportId?)`

Snaps the camera position of a viewport to whole pixels after each update. `viewportId` defaults to `main`.

```typescript
function usePixelPerfect(viewportId?: string): void
```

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
