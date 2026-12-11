import {
  Camera,
  CameraBounds,
  CameraViewportNotFoundError,
  setCameraFollow,
  setCameraViewport,
} from "@gwenjs/camera-core";
import { onCleanup, useEngine } from "#gwen/core";
import type { IGwenLogger } from "@gwenjs/schema";
import * as rendererCore from "@gwenjs/renderer-core";
import { createCamera2DHandle } from "./camera2d-handle.js";
import { trackCamera, untrackCamera } from "./cameras.js";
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

  const id = engine.createEntity();

  engine.addComponent(id, Camera, {
    active: 1,
    priority: opts.priority ?? 0,
    projectionType: 0,
    x: opts.position?.x ?? 0,
    y: opts.position?.y ?? 0,
    z: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    zoom: opts.zoom ?? 1,
    fov: 1,
    near: -1,
    far: 1,
  });
  setCameraViewport(engine, id, viewportId);

  if (opts.follow !== undefined) {
    // A throwing follow leaves no camera entity behind; the error is camera-core's, unchanged.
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

  onCleanup(() => {
    if (untrackCamera(engine, id)) {
      void engine.hooks.callHook("camera2d:camera-removed", id);
    }
    engine.destroyEntity(id);
  });

  return handle;
}
