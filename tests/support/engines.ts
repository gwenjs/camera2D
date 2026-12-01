import type { GwenEngine } from "@gwenjs/core";
import { createEngine } from "@gwenjs/core/node";
import { RenderHostPlugin } from "@gwenjs/renderer-core";

const engines: GwenEngine[] = [];

/** Boots a real engine from `@gwenjs/core/node` with the render host and a `main` viewport. */
export async function makeEngine(): Promise<GwenEngine> {
  const engine = await createEngine({ maxEntities: 100 });
  engines.push(engine);
  await engine.use(RenderHostPlugin());
  engine.inject("viewportManager").set("main", { x: 0, y: 0, width: 1, height: 1 });
  return engine;
}

/** Stops every engine `makeEngine` booted. Call it from `afterEach`. */
export async function stopEngines(): Promise<void> {
  while (engines.length > 0) {
    await engines.pop()?.stop();
  }
}

/** Resolves to the rejection of `promise`, or `undefined` when it resolves. */
export function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => undefined,
    (error: unknown) => error,
  );
}

/** Returns what `fn` throws, or `undefined` when it does not throw. */
export function thrown(fn: () => unknown): unknown {
  try {
    fn();
    return undefined;
  } catch (error) {
    return error;
  }
}
