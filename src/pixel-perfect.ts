import { useEngine } from "#gwen/core";
import { onAfterUpdate } from "#gwen/system";
import { addCameraAdjuster } from "@gwenjs/camera-core";
import * as rendererCore from "@gwenjs/renderer-core";
import type { CameraState } from "@gwenjs/renderer-core";

/** Puts `place` on the grid: whole world units, whatever the zoom. The one rounding of this file. */
function snap(place: { x: number; y: number }): void {
  place.x = Math.round(place.x);
  place.y = Math.round(place.y);
}

export function snapCameraToPixels(state: CameraState): CameraState {
  const position = { ...state.worldTransform.position };
  snap(position);
  return {
    ...state,
    pixelPerfect: true,
    worldTransform: { ...state.worldTransform, position },
  };
}

export function usePixelPerfect(viewportId = "main"): void {
  // Names this export when it runs outside an engine: the camera manager lookup would name `useService`.
  const engine = useEngine("usePixelPerfect");
  const cameraManager = rendererCore.useCameraManager();

  // A step is rounded here, once, with its shake.
  onAfterUpdate(() => {
    const state = cameraManager.get(viewportId);

    if (!state || !state.active) {
      return;
    }

    cameraManager.set(viewportId, snapCameraToPixels(state));
  });
  // A picture that pushes a camera with no step (the first one of a level) has no shake and no
  // `onAfterUpdate`. Its pass runs in the render.
  addCameraAdjuster(engine, "@gwenjs/camera2d", (camera) => {
    if (engine.frame.rendering && camera.viewportId === viewportId) snap(camera);
  });
}
