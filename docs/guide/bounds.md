# Keep the camera in the level

Give the camera its `bounds`: it stops at the edge of the level, and the hero walks on.

```typescript
const camera = use2DCamera({ follow: heroId, bounds: { x: 0, y: 0, width: 3000, height: 600 } })
```

`setBounds()` changes them later, and `setBounds(null)` removes them. Each call replaces the whole.

## Leave a side open

A floor, two walls and an open sky: give the sides that stop the camera, and leave out the other. `y` goes down, so `maxY` is the floor.

```typescript
use2DCamera({ follow: heroId, bounds: { minX: 0, maxX: 3000, maxY: 600 } })
```

The sides are `minX`, `maxX`, `minY` and `maxY`. A side that a second `setBounds()` leaves out is open again. Write a box or sides, not both: TypeScript refuses the two in one object.

A box cannot do it: with `y: -Infinity`, the floor `y + height` is `NaN` or `-Infinity`, never 600. In dev, it throws [`CAMERA2D:INVALID_BOUNDS`](../api/errors.md#camera2d-invalid-bounds), and the message gives the line to write.

## What stays inside

| `holds` | What stays inside |
|---|---|
| `'view'` (default) | All that the camera shows, so the picture stops at each closed side. The size of the view is the one of its viewport divided by the zoom, read at each step. Between two closed sides that are not farther apart than the view, the camera stays at their middle. |
| `'center'` | The centre of the camera only: at the end of a level, half of the picture shows the outside. |

```typescript
camera.setBounds({ minX: 0, maxX: 3000, maxY: 600, holds: 'center' })
```

A `setBounds()` with no `holds` holds the view again. When the size of the view is not known (no `ScreenPlugin`, a container of size 0), the centre is held and camera-core warns once in dev, `CAMERA:BOUNDS_NO_VIEW_SIZE`. The shake and the rounding of [`usePixelPerfect`](../api/index.md#usepixelperfect-viewportid) come after the bounds: they can show a little of the outside.
