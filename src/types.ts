import type {
  BoundsOpts2D,
  CameraClock,
  CameraWaypoint,
  FollowOffsetSpace,
  PathOpts,
  ShakeOpts,
} from "@gwenjs/camera-core";
import type { EntityId } from "@gwenjs/schema";
import type { Vec2 } from "@gwenjs/math";

/** The bounds of a camera as a box, in world units. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  /**
   * What stays inside, by default `"view"`: all that the camera shows. On an axis where the view is
   * not smaller than the bounds, the camera stays at their middle. `"center"`: the centre of the
   * camera only, so the edges of the picture can show the outside.
   */
  holds?: "view" | "center";
}

/**
 * The bounds of a camera: a box, or the sides `minX`, `maxX`, `minY` and `maxY` of camera-core, where a
 * side left out is open. Never both in one object.
 */
export type Bounds =
  | (Rect & { [Side in Exclude<keyof BoundsOpts2D, "holds">]?: never })
  | (BoundsOpts2D & { [Field in Exclude<keyof Rect, "holds">]?: never });

export interface Use2DCameraOpts {
  viewport?: string;
  priority?: number;
  zoom?: number;
  /**
   * Where the camera starts, the origin included; it then glides to what it follows. Omitted: the
   * camera starts on the first target it follows, and stays at the origin until a follow or a path.
   * Bounds still apply. An axis left out, in JavaScript or a data file, is 0.
   */
  position?: Vec2;
  /** The entity the camera follows from its creation, like `Camera2DHandle.follow`. */
  follow?: EntityId;
  lerp?: number;
  offset?: Vec2;
  offsetSpace?: FollowOffsetSpace;
  /**
   * What the camera stays in: a box, or the sides that stop it. A side left out is open.
   * @throws {GwenError} `CAMERA2D:INVALID_BOUNDS` in dev for a side that is not a number, or infinite on the wrong end; no entity is made.
   */
  bounds?: Bounds;
  /**
   * `"sim"`: follow, path and shake stop while the game is paused and slow down with `timeScale`.
   * `"real"`: they keep running (a menu camera). Default: the clock of the scene that makes the
   * camera, so a camera made by a modal overlay runs on real time.
   * @throws {CameraInvalidClockError} `CAMERA:INVALID_CLOCK` in dev for another value; no entity is made.
   */
  clock?: CameraClock;
}

export interface Camera2DHandle {
  /**
   * Follow the 2D transform of `targetId`; a `Camera` on the target is not read. `lerp` is the share of the
   * distance covered per 1/60 s (0 to 1, default 0.1). `offset` is in world units; `offsetSpace` is `"world"`
   * (default) or `"heading"` (the offset turns with the target `rotation`). A throwing call keeps the previous follow.
   * @throws {CameraFollowTargetDeadError} `CAMERA:FOLLOW_TARGET_DEAD` for a destroyed target.
   * @throws {CameraFollowTargetNoTransformError} `CAMERA:FOLLOW_TARGET_NO_TRANSFORM` for a target with no 2D transform.
   * @throws {CameraFollowTargetDormantError} `CAMERA:FOLLOW_TARGET_DORMANT` for a pooled actor its pool released
   *   (a released target with no 2D transform gets `CAMERA:FOLLOW_TARGET_NO_TRANSFORM` first).
   * @throws {CameraInvalidFollowOptionsError} `CAMERA:INVALID_FOLLOW_OPTIONS` for an option out of range.
   */
  follow(
    targetId: EntityId,
    opts?: { lerp?: number; offset?: Vec2; offsetSpace?: FollowOffsetSpace },
  ): void;
  setPosition(x: number, y: number): void;
  playPath(waypoints: CameraWaypoint[], opts?: PathOpts): void;
  /**
   * @throws {CameraNotACameraError} `CAMERA:NOT_A_CAMERA` when the live entity has no `Camera`. A
   *   destroyed one: the call does nothing.
   */
  setZoom(zoom: number): void;
  /**
   * Replace the bounds, each side and `holds` included: a side left out is open, and with no `holds`
   * the view is held again. `null` removes them.
   * @throws {GwenError} `CAMERA2D:INVALID_BOUNDS` in dev for a side that is not a number, or infinite on the wrong end; the bounds stay.
   */
  setBounds(bounds: Bounds | null): void;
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
  /**
   * @throws {CameraNotACameraError} `CAMERA:NOT_A_CAMERA` when the live entity has no `Camera`. A
   *   destroyed one: the call does nothing.
   */
  activate(): void;
  /**
   * @throws {CameraNotACameraError} `CAMERA:NOT_A_CAMERA` when the live entity has no `Camera`. A
   *   destroyed one: the call does nothing.
   */
  deactivate(): void;
}

export interface ParallaxLayer {
  layer: string;
  factor: { x: number; y: number };
}
