import type { GwenEngine } from "#gwen/core";
import { createEngine } from "@gwenjs/core/node";
import { RenderHostPlugin } from "@gwenjs/renderer-core";

const engines: GwenEngine[] = [];

/** Boots a real engine from `@gwenjs/core/node` with the render host, which registers the default `main` viewport. */
export async function makeEngine(physicsHz?: number): Promise<GwenEngine> {
  const engine = await createEngine({
    maxEntities: 100,
    ...(physicsHz === undefined ? {} : { physicsHz }),
  });
  engines.push(engine);
  await engine.use(RenderHostPlugin());
  return engine;
}

/** Stops every engine `makeEngine` booted. Call it from `afterEach`. */
export async function stopEngines(): Promise<void> {
  while (engines.length > 0) {
    await engines.pop()?.stop();
  }
}

/** The one entity of `ids`. Throws when there are more, or none. */
export function theOnly<Id>(ids: readonly Id[]): Id {
  const [id, ...others] = ids;
  if (id === undefined || others.length > 0) throw new Error(`one entity, not ${ids.length}`);
  return id;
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
