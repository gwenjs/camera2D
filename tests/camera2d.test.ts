import { CameraCorePlugin } from '@gwenjs/camera-core'
import { GwenPluginDependencyError } from '@gwenjs/core'
import { createEngine } from '@gwenjs/core/node'
import { defineSystem } from '@gwenjs/core/system'
import { RenderHostPlugin } from '@gwenjs/renderer-core'
import type { CameraWaypoint, PathOpts } from '@gwenjs/camera-core'
import { afterEach, describe, expect, it } from 'vitest'
import * as camera2d from '../src/index.js'
import type { Camera2DHandle, ParallaxLayer, Rect, Use2DCameraOpts } from '../src/index.js'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B
  ? 1
  : 2)
  ? true
  : false
type Expect<T extends true> = T

type _PlayPathArgs = Expect<
  Equal<Parameters<Camera2DHandle['playPath']>, [CameraWaypoint[], PathOpts?]>
>
type _SetBoundsArgs = Expect<Equal<Parameters<Camera2DHandle['setBounds']>, [Rect | null]>>
type _Use2DCameraOpts = Expect<Equal<keyof Use2DCameraOpts, 'viewport' | 'priority' | 'zoom' | 'position' | 'follow' | 'lerp' | 'offset' | 'bounds'>>
type _ParallaxLayer = Expect<Equal<keyof ParallaxLayer, 'rendererName' | 'layerName' | 'factor'>>

describe('public API', () => {
  it('exports the expected root API surface', () => {
    expect(Object.keys(camera2d).sort()).toEqual([
      'Camera2DPlugin',
      'createCamera2DHandle',
      'use2DCamera',
      'useParallax',
      'usePixelPerfect',
    ])
  })

  it('exposes the runtime exports', () => {
    expect(camera2d.Camera2DPlugin).toBeTypeOf('function')
    expect(Reflect.get(camera2d, 'createCamera2DHandle')).toBeTypeOf('function')
    expect(Reflect.get(camera2d, 'use2DCamera')).toBeTypeOf('function')
    expect(Reflect.get(camera2d, 'usePixelPerfect')).toBeTypeOf('function')
    expect(Reflect.get(camera2d, 'useParallax')).toBeTypeOf('function')
  })
})

const engines: Array<{ stop(): Promise<void> }> = []

afterEach(async () => {
  while (engines.length > 0) {
    await engines.pop()?.stop()
  }
})

async function makeEngine() {
  const engine = await createEngine({ maxEntities: 32 })
  engines.push(engine)
  await engine.use(RenderHostPlugin())
  return engine
}

describe('Camera2DPlugin', () => {
  it('Camera2DPlugin alone rejects with a GwenPluginDependencyError naming camera-core', async () => {
    const engine = await makeEngine()

    const error = await engine.use(camera2d.Camera2DPlugin()).then(
      () => undefined,
      (reason: unknown) => reason,
    )

    expect(error).toBeInstanceOf(GwenPluginDependencyError)
    expect(error).toMatchObject({
      missing: [{ kind: 'plugin', name: 'camera-core' }],
    })
  })

  it('with CameraCorePlugin installed first it installs and CameraSystem runs', async () => {
    const engine = await makeEngine()
    engine.inject('viewportManager').set('main', { x: 0, y: 0, width: 1, height: 1 })
    await engine.use(CameraCorePlugin())
    const CameraSystem2D = defineSystem('CameraSystem2D', () => {
      camera2d.use2DCamera({ position: { x: 12, y: 34 } })
    })

    const error = await engine.use(camera2d.Camera2DPlugin()).then(
      () => undefined,
      (reason: unknown) => reason,
    )
    expect(error).toBeUndefined()
    await engine.use(CameraSystem2D())
    await engine.advance(1 / 60)

    expect(engine.inject('cameraManager').get('main')?.worldTransform.position).toMatchObject({
      x: 12,
      y: 34,
    })
  })
})
