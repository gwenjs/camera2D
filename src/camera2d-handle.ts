import {
  Camera,
  CameraBounds,
  CameraEmptyPathError,
  CameraNotACameraError,
  CameraPath,
  CameraViewportNotFoundError,
  addCameraShake,
  clearCameraFollow,
  clearCameraPath,
  setCameraFollow,
  setCameraPath,
  setCameraViewport,
} from "@gwenjs/camera-core";
import type { CameraWaypoint, PathOpts } from "@gwenjs/camera-core";
import type { EntityId, GwenPluginEngine, IGwenLogger } from "@gwenjs/schema";
import { getComponentAfterPendingOps, isAliveAfterPendingOps } from "#gwen/core";
import { cameraBoundsOf } from "./bounds.js";
import type { Bounds, Camera2DHandle } from "./types.js";

type Camera2DHandleLog = Pick<IGwenLogger, "error">;

function clearCameraMotion(engine: GwenPluginEngine, id: EntityId) {
  clearCameraFollow(engine, id);
  engine.removeComponent(id, CameraPath);
  clearCameraPath(engine, id);
}

function logAndThrow(
  log: Camera2DHandleLog,
  error: Error & { code?: string; hint?: string; docsUrl?: string },
): never {
  log.error(error.message, {
    code: error.code,
    hint: error.hint,
    docsUrl: error.docsUrl,
  });
  throw error;
}

export function createCamera2DHandle(
  id: EntityId,
  engine: GwenPluginEngine,
  log: Camera2DHandleLog,
): Camera2DHandle {
  /**
   * Refuses `call` on a live entity with no `Camera`: the write would make a camera full of `NaN`.
   * A destroyed entity passes, and nothing is written: a cleanup can call `deactivate()`. Both reads
   * count what an open query loop holds back, so a call answers the same in a loop and out of it.
   */
  function refuseNoCamera(call: string): void {
    if (getComponentAfterPendingOps(engine, id, Camera) !== undefined) return;
    if (isAliveAfterPendingOps(engine, id)) throw new CameraNotACameraError(id, call);
  }

  return {
    follow(targetId, opts) {
      setCameraFollow(engine, id, targetId, opts);
    },

    setPosition(x, y) {
      clearCameraMotion(engine, id);
      engine.addComponent(id, Camera, { x, y, noPlace: 0 });
    },

    playPath(waypoints: CameraWaypoint[], opts?: PathOpts) {
      if (waypoints.length === 0) {
        logAndThrow(log, new CameraEmptyPathError());
      }

      clearCameraFollow(engine, id);
      setCameraPath(engine, id, {
        waypoints,
        opts: opts ?? {},
        elapsed: 0,
      });
      engine.addComponent(id, CameraPath, { index: 0, progress: 0 });
    },

    setZoom(zoom) {
      refuseNoCamera("setZoom");
      engine.addComponent(id, Camera, { zoom });
    },

    setBounds(bounds: Bounds | null) {
      if (bounds === null) {
        engine.removeComponent(id, CameraBounds);
        return;
      }

      engine.addComponent(id, CameraBounds, cameraBoundsOf(bounds, "setBounds"));
    },

    setViewport(viewportId: string) {
      const viewportManager = engine.inject("viewportManager");

      if (viewportManager.get(viewportId) === undefined) {
        logAndThrow(log, new CameraViewportNotFoundError(viewportId));
      }

      setCameraViewport(engine, id, viewportId);
    },

    shake(intensity, opts) {
      addCameraShake(engine, id, intensity, opts);
    },

    activate() {
      refuseNoCamera("activate");
      engine.addComponent(id, Camera, { active: 1 });
    },

    deactivate() {
      refuseNoCamera("deactivate");
      engine.addComponent(id, Camera, { active: 0 });
    },
  };
}
