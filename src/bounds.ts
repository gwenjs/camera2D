import type { Rect } from "./types.js";

/**
 * The `CameraBounds` of `rect`. `holds` is always written: `addComponent` keeps a field that it does
 * not get, and bounds with no `holds` hold the view.
 */
export function cameraBoundsOf(rect: Rect) {
  return {
    minX: rect.x,
    minY: rect.y,
    minZ: 0,
    maxX: rect.x + rect.width,
    maxY: rect.y + rect.height,
    maxZ: 0,
    holds: rect.holds === "center" ? 1 : 0,
  };
}
