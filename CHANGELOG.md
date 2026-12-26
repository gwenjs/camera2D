# Changelog

## [0.2.0](https://github.com/gwenjs/camera2D/compare/camera2d-v0.1.1...camera2d-v0.2.0) (2026-12-20)


### ⚠ BREAKING CHANGES

* **camera2d:** gwen.config.ts lists camera2d() from @gwenjs/camera2d/module.
* **camera2d:** follow and use2DCamera({ follow }) read the 2D transform of the target, not its Camera; a destroyed target or a target with no 2D transform throws instead of failing silently; lerp is time based and above 1 throws; use2DCamera({ follow }) of such a target throws and leaves no camera entity.
* **camera2d:** shake(intensity) without options now moves the camera up to 20 px (was under 1 px); shake throws CAMERA:INVALID_SHAKE_OPTIONS for options out of range; a second shake keeps the previous amplitude unless options are given.
* run the gwen plugin conformance workflow
* **camera2d:** ParallaxLayer drops rendererName and layerName, useParallax drops its viewportId
* **camera2d:** usePixelPerfect and useParallax run only inside a system or actor factory.

### Features

* **camera2d:** add shake options and a visible default through camera-core ([75d901b](https://github.com/gwenjs/camera2D/commit/75d901b82e4eb3dff64e10eaf5d5c1b4083c5627))
* **camera2d:** add the camera2d:extension service, behaviours and camera hooks ([2d0bd6d](https://github.com/gwenjs/camera2D/commit/2d0bd6daeae3ce923c72a19bddbd25338189fd12))
* **camera2d:** declare the extension entry types, constants and hook names only ([6dbd8d2](https://github.com/gwenjs/camera2D/commit/6dbd8d2fc9fa07da1d6e86a4ba028188ca2557b4))
* **camera2d:** list the module as an imported value in modules ([0d98526](https://github.com/gwenjs/camera2D/commit/0d98526ae09b1328469d7923dc387595098871d5))
* **camera2d:** read follow targets through setCameraFollow ([f5de079](https://github.com/gwenjs/camera2D/commit/f5de0790b55fc2dfdaf3178930d1b59cd4141dca))
* **camera2d:** set parallax through the layer manager and name the composables ([feb2d56](https://github.com/gwenjs/camera2D/commit/feb2d56fbfef29ff7be8a49941321ff161ae20f9))
* **camera2d:** the module adds the use2DCamera clock real rule to cameraRealClock ([330eaa5](https://github.com/gwenjs/camera2D/commit/330eaa51598bfd85d6af6952913a246fe83962da))
* **camera2d:** use2DCamera registers its cleanup first, takes a clock, and no behaviour runs on a sleeping scene's camera ([977ebea](https://github.com/gwenjs/camera2D/commit/977ebeab4aa42995ef513e0ea47641f5a9170644))


### Bug Fixes

* **camera2d:** store the follow target as an entity reference ([bda8636](https://github.com/gwenjs/camera2D/commit/bda8636aa46910bad69ad3814115439b76336a75))
* **camera2d:** use the system composables and the camera-core engine verbs ([7e84eff](https://github.com/gwenjs/camera2D/commit/7e84eff89d7fef3096f6ba032b2291dd7946cc75))


### Continuous Integration

* run the gwen plugin conformance workflow ([48de583](https://github.com/gwenjs/camera2D/commit/48de583baad3feb9a0ae486cd609fc6698733826))

## [0.1.1](https://github.com/gwenjs/camera2D/compare/camera2d-v0.1.0...camera2d-v0.1.1) (2026-04-11)


### Bug Fixes

* **build:** support ESM vite config ([880e91d](https://github.com/gwenjs/camera2D/commit/880e91d52094fb8d6092568bc78445ce7d49ff9c))
* update gwen dependencies ([6ac3fc3](https://github.com/gwenjs/camera2D/commit/6ac3fc376af4bff78df2f6a867c792fe219ae9e7))
