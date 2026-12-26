import { useEngine } from "#gwen/core";
import { onAfterUpdate } from "#gwen/system";
import * as rendererCore from "@gwenjs/renderer-core";
import type { CameraState } from "@gwenjs/renderer-core";

export function snapCameraToPixels(state: CameraState): CameraState {
  return {
    ...state,
    pixelPerfect: true,
    worldTransform: {
      ...state.worldTransform,
      position: {
        ...state.worldTransform.position,
        x: Math.round(state.worldTransform.position.x),
        y: Math.round(state.worldTransform.position.y),
      },
    },
  };
}

export function usePixelPerfect(viewportId = "main"): void {
  // Names this export when it runs outside an engine: the camera manager lookup would name `useService`.
  useEngine("usePixelPerfect");
  const cameraManager = rendererCore.useCameraManager();

  onAfterUpdate(() => {
    const state = cameraManager.get(viewportId);

    if (!state || !state.active) {
      return;
    }

    cameraManager.set(viewportId, snapCameraToPixels(state));
  });
}
