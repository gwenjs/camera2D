import type { CameraWaypoint, PathOpts, ShakeOpts } from "@gwenjs/camera-core";
import type { EntityId } from "@gwenjs/core";
import type { Vec2 } from "@gwenjs/math";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Use2DCameraOpts {
  viewport?: string;
  priority?: number;
  zoom?: number;
  position?: Vec2;
  follow?: EntityId;
  lerp?: number;
  offset?: Vec2;
  bounds?: Rect;
}

export interface Camera2DHandle {
  follow(targetId: EntityId, opts?: { lerp?: number; offset?: Vec2 }): void;
  setPosition(x: number, y: number): void;
  playPath(waypoints: CameraWaypoint[], opts?: PathOpts): void;
  setZoom(zoom: number): void;
  setBounds(rect: Rect | null): void;
  setViewport(viewportId: string): void;
  /**
   * Add `intensity` trauma (0 or more, the total is capped at 1). `maxOffset` is in screen pixels (default 20),
   * `maxAngle` is the peak roll in radians (default 0); the other angles do not apply to a 2D camera.
   * An omitted option keeps the value the camera already stores.
   * Caveat: inside a system update, on a camera with no `CameraShake` yet, a second call in the same frame
   * replaces the trauma and options of the first instead of adding to them.
   * @throws {CameraInvalidShakeOptionsError} `CAMERA:INVALID_SHAKE_OPTIONS` for an option out of range; nothing is stored.
   */
  shake(intensity: number, opts?: ShakeOpts): void;
  activate(): void;
  deactivate(): void;
}

export interface ParallaxLayer {
  layer: string;
  factor: { x: number; y: number };
}
