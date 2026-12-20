# Examples

## Basic Usage

```typescript
import { defineSystem } from '@gwenjs/core/system'
import { use2DCamera, usePixelPerfect } from '@gwenjs/camera2d'

export const CameraSystem2D = defineSystem('CameraSystem2D', () => {
  const camera = use2DCamera({ zoom: 2 })
  usePixelPerfect()
  camera.follow(playerId, { lerp: 0.1 })
})
```

## Follow with a heading offset

The target needs a 2D transform: call `useTransform()` in its actor. With `offsetSpace: 'heading'`, the offset turns with the target `rotation`.

```typescript
const camera = use2DCamera({ follow: shipId, lerp: 0.2, offset: { x: -40, y: 0 }, offsetSpace: 'heading' })
```

## Shake

`maxOffset` is in screen pixels (default 20). `maxAngle` is the peak roll in radians (default 0). `decay` is the trauma lost per second (default 1).

```typescript
camera.shake(0.5)
camera.shake(1, { maxOffset: { x: 30, y: 10 }, maxAngle: 0.05, decay: 2 })
```

## A second viewport

Declare the viewports in `gwen.config.ts`, then name one in `use2DCamera`. The module takes no options.

Viewports declared in `gwen.config.ts`, or the default `main`, exist as soon as the render host is installed, so a system, scene or actor factory can call `use2DCamera()` before the engine starts. The default `main` viewport exists only when `gwen.config.ts` declares no viewport: once you declare `viewports`, declare `main` too if a camera uses it.

```typescript
// gwen.config.ts
import { defineConfig } from '@gwenjs/app'
import camera2d from '@gwenjs/camera2d/module'

export default defineConfig({
  modules: [camera2d()],
  viewports: {
    main: { x: 0, y: 0, width: 1, height: 1 },
    hud: { x: 0, y: 0, width: 1, height: 0.1 },
  },
})
```

```typescript
const hud = use2DCamera({ viewport: 'hud', priority: 4 })
```
