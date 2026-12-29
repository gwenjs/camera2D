import { GwenError } from "@gwenjs/schema";
import type { Bounds, Rect } from "./types.js";

/** An error of this package: its page is in the docs of camera2D. */
class Camera2DError extends GwenError {
  static readonly docsBase = "https://gwenjs.github.io/camera2D";
}

/** A box has at least one of its fields: from a data file, one can be missing. */
function isBox(bounds: Bounds): bounds is Rect {
  return (
    bounds.x !== undefined ||
    bounds.y !== undefined ||
    bounds.width !== undefined ||
    bounds.height !== undefined
  );
}

/** The four sides of `bounds`. A side left out is open. */
function sidesOf(bounds: Bounds) {
  if (isBox(bounds)) {
    const { x, y, width, height } = bounds;
    return { minX: x, maxX: x + width, minY: y, maxY: y + height };
  }
  return {
    minX: bounds.minX ?? -Infinity,
    maxX: bounds.maxX ?? Infinity,
    minY: bounds.minY ?? -Infinity,
    maxY: bounds.maxY ?? Infinity,
  };
}

type Call = "use2DCamera" | "setBounds";

/** NaN, a minimum of Infinity or a maximum of -Infinity: the camera has no place to be. */
function isNoPlace(side: string, value: number): boolean {
  return side.startsWith("min") ? !(value < Infinity) : !(value > -Infinity);
}

/** Dev: refuses such a side. It puts the camera on NaN, and removing the bounds does not help. */
function refuseNoPlace(bounds: Bounds, sides: ReturnType<typeof sidesOf>, call: Call): void {
  const entries = Object.entries(sides);
  const wrong = entries.find(([side, value]) => isNoPlace(side, value));
  if (wrong === undefined) return;
  const [side, value] = wrong;
  let what = `${side} is ${value}`;
  if (isBox(bounds)) {
    if (side === "maxX") what += `: x + width is ${bounds.x} + ${bounds.width}`;
    if (side === "maxY") what += `: y + height is ${bounds.y} + ${bounds.height}`;
  }
  // The line to write: no open side, and a mark where a number is missing.
  const fields: string[] = [];
  for (const [name, at] of entries) {
    if (isNoPlace(name, at)) fields.push(`${name}: <number>`);
    else if (Number.isFinite(at)) fields.push(`${name}: ${at}`);
  }
  if (bounds.holds !== undefined) fields.push(`holds: "${bounds.holds}"`);
  const line = `{ ${fields.join(", ")} }`;
  const code = call === "setBounds" ? `setBounds(${line})` : `bounds: ${line}`;
  throw new Camera2DError("CAMERA2D:INVALID_BOUNDS", `${what}.`, {
    composable: call,
    hint: `Write ${code}. A side left out is open.`,
  });
}

/**
 * The `CameraBounds` of `bounds`. Each side and `holds` are always written: `addComponent` keeps a
 * field that it does not get, and bounds with no `holds` hold the view.
 *
 * @throws {GwenError} `CAMERA2D:INVALID_BOUNDS` in dev for a side that is NaN, or infinite on the wrong end.
 */
export function cameraBoundsOf(bounds: Bounds, call: Call) {
  const sides = sidesOf(bounds);
  if (typeof __GWEN_DEV__ !== "undefined" ? __GWEN_DEV__ : true) refuseNoPlace(bounds, sides, call);
  return { ...sides, minZ: 0, maxZ: 0, holds: bounds.holds === "center" ? 1 : 0 };
}
