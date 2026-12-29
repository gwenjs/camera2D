import {
  Camera,
  CameraBounds,
  CameraInvalidClockError,
  CameraViewportNotFoundError,
  setCameraClock,
  setCameraFollow,
  setCameraViewport,
} from "@gwenjs/camera-core";
import { onCleanup, useEngine } from "#gwen/core";
import { featureDisabled, getCurrentScope } from "@gwenjs/kit";
import type { IGwenLogger } from "@gwenjs/schema";
import * as rendererCore from "@gwenjs/renderer-core";
import { createCamera2DHandle } from "./camera2d-handle.js";
import { trackCamera, untrackCamera } from "./cameras.js";
import { requireCameraCore, requireCameraCoreAtStart } from "./require-camera-core.js";
import type { Camera2DHandle, Use2DCameraOpts } from "./types.js";

type Camera2DLog = Pick<IGwenLogger, "error">;
type ViewportManagerLike = {
  has?: (viewportId: string) => boolean;
  get?: (viewportId: string) => unknown;
};
type RendererCoreWithViewportManager = typeof rendererCore & {
  useViewportManager: () => ViewportManagerLike;
};

const DEFAULT_VIEWPORT = "main";

/** World units drawn in front of the plane and behind it: a 3D object under a flat camera is not cut. */
const DEPTH = 1000;

/** The build feature `cameraRealClock` of camera-core. Undefined when no build defines it: on. */
declare const __GWEN_CAMERA_REAL_CLOCK__: boolean | undefined;

function hasViewport(viewportManager: ViewportManagerLike, viewportId: string) {
  if (typeof viewportManager.has === "function") {
    return viewportManager.has(viewportId);
  }

  if (typeof viewportManager.get === "function") {
    return viewportManager.get(viewportId) !== undefined;
  }

  return false;
}

function logAndThrow(
  log: Camera2DLog,
  error: Error & { code?: string; hint?: string; docsUrl?: string },
): never {
  log.error(error.message, {
    code: error.code,
    hint: error.hint,
    docsUrl: error.docsUrl,
  });
  throw error;
}

export function use2DCamera(opts: Use2DCameraOpts = {}): Camera2DHandle {
  const engine = useEngine();
  const viewportManager = (rendererCore as RendererCoreWithViewportManager).useViewportManager();
  const log = engine.logger.child("camera2d:handle");
  const viewportId = opts.viewport ?? DEFAULT_VIEWPORT;

  if (!hasViewport(viewportManager, viewportId)) {
    logAndThrow(log, new CameraViewportNotFoundError(viewportId));
  }

  // Dev: a refused `clock`, or no camera-core, throws before any entity exists.
  if (typeof __GWEN_DEV__ !== "undefined" ? __GWEN_DEV__ : true) {
    const clock: unknown = opts.clock;
    if (clock !== undefined && clock !== "sim" && clock !== "real") {
      throw new CameraInvalidClockError(clock, "use2DCamera");
    }
    if (
      clock === "real" &&
      !(typeof __GWEN_CAMERA_REAL_CLOCK__ !== "undefined" ? __GWEN_CAMERA_REAL_CLOCK__ : true)
    ) {
      throw featureDisabled("CAMERA", "cameraRealClock", 'clock: "real"');
    }
    requireCameraCore(engine);
  }

  const id = engine.createEntity();
  // Registered before anything is written: whatever fails below, the calling scope owns the entity.
  onCleanup(() => {
    if (untrackCamera(engine, id)) {
      void engine.hooks.callHook("camera2d:camera-removed", id);
    }
    engine.destroyEntity(id);
  });

  engine.addComponent(id, Camera, {
    active: 1,
    priority: opts.priority ?? 0,
    projectionType: 0,
    x: opts.position?.x ?? 0,
    y: opts.position?.y ?? 0,
    noPlace: opts.position ? 0 : 1, // 1: camera-core puts it on the first pose it follows
    z: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    zoom: opts.zoom ?? 1,
    fov: 1,
    near: -DEPTH,
    far: DEPTH,
  });
  setCameraViewport(engine, id, viewportId);
  // No `clock`: the clock of the scope that makes the camera (real under a modal overlay).
  if (typeof __GWEN_CAMERA_REAL_CLOCK__ !== "undefined" ? __GWEN_CAMERA_REAL_CLOCK__ : true) {
    if ((opts.clock ?? (getCurrentScope()?.realTime === true ? "real" : "sim")) === "real") {
      setCameraClock(engine, id, "real");
    }
  }

  if (opts.follow !== undefined) {
    // A throwing follow leaves no camera entity behind, even where the scope outlives the throw
    // (a system setup); the error is camera-core's, unchanged.
    try {
      setCameraFollow(engine, id, opts.follow, {
        lerp: opts.lerp,
        offset: opts.offset,
        offsetSpace: opts.offsetSpace,
      });
    } catch (error) {
      engine.destroyEntity(id);
      throw error;
    }
  }

  if (opts.bounds) {
    engine.addComponent(id, CameraBounds, {
      minX: opts.bounds.x,
      minY: opts.bounds.y,
      minZ: 0,
      maxX: opts.bounds.x + opts.bounds.width,
      maxY: opts.bounds.y + opts.bounds.height,
      maxZ: 0,
    });
  }

  const handle = createCamera2DHandle(id, engine, log);
  trackCamera(engine, id, handle);
  void engine.hooks.callHook("camera2d:camera-added", id);
  if (typeof __GWEN_DEV__ !== "undefined" ? __GWEN_DEV__ : true) requireCameraCoreAtStart(engine);

  return handle;
}
