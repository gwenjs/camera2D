import { useEngine } from "@gwenjs/core";
import type { ParallaxLayer } from "./types.js";

/**
 * Records the parallax factor of each named world layer on the `layerManager` service; the
 * renderers apply it. Does nothing when no layer manager is installed.
 * @throws {GwenError} `RENDERER:UNKNOWN_LAYER` when no registered renderer declares a layer.
 */
export function useParallax(layers: readonly ParallaxLayer[]): void {
  const layerManager = useEngine("useParallax").tryInject("layerManager");
  if (layerManager === undefined) {
    return;
  }

  for (const { layer, factor } of layers) {
    layerManager.setParallax(layer, factor);
  }
}
