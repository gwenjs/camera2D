# Errors

The codes of this package. Those of camera-core, `CAMERA:…`, are in the [errors of GWEN](https://gwenjs.github.io/gwen/api/errors).

`use2DCamera({ viewport })`, `setViewport()` and `usePixelPerfect()` throw one of them, `CAMERA:VIEWPORT_NOT_FOUND`, when no viewport has the name at the call. Check the spelling. Declare the viewport in `gwen.config.ts`, or add it before the call. With no name, it is `main`: a game that declares its viewports without `main` must give a name. For `usePixelPerfect()`, the camera of the viewport can come later.

On a live entity that has no `Camera`, `activate()`, `deactivate()`, `setZoom()`, `setPosition()`, `follow()`, `playPath()` and `shake()` of the handle throw [`CAMERA:NOT_A_CAMERA`](https://gwenjs.github.io/gwen/api/errors#camera-not-a-camera), and write nothing. On a destroyed camera, the first three do nothing, so a cleanup can call `deactivate()`. The other four throw there too.

While a query loop is open, the engine [holds back the adds, the removals and the destroys](https://gwenjs.github.io/gwen/api/camera-core#verbs-in-a-query-loop). These calls count them: a camera made there is accepted, a camera removed there throws `CAMERA:NOT_A_CAMERA`, and two shakes add up. The target of a follow is the exception: one made there throws `CAMERA:FOLLOW_TARGET_DEAD`, one destroyed there is still accepted.

## CAMERA2D:INVALID_BOUNDS {#camera2d-invalid-bounds}

`use2DCamera({ bounds })` or `setBounds()` got a side that is not a number, a minimum of `Infinity` or a maximum of `-Infinity`: the camera has no place to be. Dev only. `use2DCamera` makes no entity, and `setBounds()` keeps the bounds from before.

```txt
[use2DCamera()] maxY is NaN: y + height is -Infinity + Infinity.
Fix: Write bounds: { minX: 0, maxX: 3000, maxY: <number> }. A side left out is open.
```

Most often, a box has an infinite field to leave a side open. Give the sides instead: see [Leave a side open](../guide/bounds.md#leave-a-side-open). The other causes are a field of a box that is missing or `null` in a data file (JSON writes `Infinity` as `null`), a text in place of a number, a minimum above 3.4e38 or a maximum below -3.4e38, and a wrong calculation. A side given as `null` is open, like one left out.

## CAMERA2D:BEHAVIOUR_FAILED {#camera2d-behaviour-failed}

A behaviour of the `camera2d:extension` registry threw. It is reported on `engine.errors`, and the behaviour is removed.
