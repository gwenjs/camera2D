import { useEngine } from "#gwen/core";
import { onAfterUpdate } from "#gwen/system";
import { addCameraAdjuster, CameraViewportNotFoundError } from "@gwenjs/camera-core";
import * as rendererCore from "@gwenjs/renderer-core";

/** Puts `place` on the grid: whole world units, whatever the zoom. The one rounding of this file. */
function snap(place: { x: number; y: number }): void {
  place.x = Math.round(place.x);
  place.y = Math.round(place.y);
}

/**
 * Draws the camera of a viewport on whole world units.
 *
 * @param viewportId - A viewport that exists at the call. Its camera can come later.
 * @throws {CameraViewportNotFoundError} `CAMERA:VIEWPORT_NOT_FOUND` when no viewport has this name.
 */
export function usePixelPerfect(viewportId = "main"): void {
  // Names this export when it runs outside an engine: the camera manager lookup would name `useService`.
  const engine = useEngine("usePixelPerfect");
  const cameraManager = rendererCore.useCameraManager();
  if (rendererCore.useViewportManager().get(viewportId) === undefined) {
    throw new CameraViewportNotFoundError(viewportId);
  }

  // A step is rounded here, once, with its shake.
  onAfterUpdate(() => {
    const state = cameraManager.get(viewportId);

    if (!state || !state.active) {
      return;
    }

    // In place: camera-core knows its states by identity, when a picture with no step shows another.
    snap(state.worldTransform.position);
    state.pixelPerfect = true;
  });
  // A picture that pushes a camera with no step (the first one of a level) has no shake and no
  // `onAfterUpdate`. Its pass runs in the render.
  addCameraAdjuster(engine, "@gwenjs/camera2d", (camera) => {
    if (engine.frame.rendering && camera.viewportId === viewportId) snap(camera);
  });
}
