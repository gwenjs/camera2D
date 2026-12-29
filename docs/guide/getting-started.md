# Getting Started

## Installation

```bash
pnpm add @gwenjs/camera2d
```

## Setup

Register the module in your `gwen.config.ts`:

```typescript
import { defineConfig } from '@gwenjs/app'
import camera2d from '@gwenjs/camera2d/module'

export default defineConfig({
  modules: [camera2d()],
})
```

## Usage

Call `use2DCamera` in a system, scene or actor factory:

```typescript
import { defineSystem } from '@gwenjs/core/system'
import { use2DCamera } from '@gwenjs/camera2d'

export const CameraSystem2D = defineSystem('CameraSystem2D', () => {
  const camera = use2DCamera({ zoom: 2 })
  camera.follow(playerId, { lerp: 0.1 })
})
```

With no `position`, the camera starts on the player, then glides after it. To start elsewhere, give a `position`.

Viewports declared in `gwen.config.ts`, or the default `main`, exist as soon as the render host is installed, so a system, scene or actor factory can call `use2DCamera()` before the engine starts. The default `main` viewport exists only when `gwen.config.ts` declares no viewport: once you declare `viewports`, declare `main` too if a camera uses it.
