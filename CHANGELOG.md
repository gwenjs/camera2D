# Changelog

## [0.2.0](https://github.com/gwenjs/camera2D/compare/camera2d-v0.1.1...camera2d-v0.2.0) (2026-12-03)


### ⚠ BREAKING CHANGES

* run the gwen plugin conformance workflow
* **camera2d:** ParallaxLayer drops rendererName and layerName, useParallax drops its viewportId
* **camera2d:** usePixelPerfect and useParallax run only inside a system or actor factory.

### Features

* **camera2d:** add the camera2d:extension service, behaviours and camera hooks ([2d0bd6d](https://github.com/gwenjs/camera2D/commit/2d0bd6daeae3ce923c72a19bddbd25338189fd12))
* **camera2d:** declare the extension entry types, constants and hook names only ([6dbd8d2](https://github.com/gwenjs/camera2D/commit/6dbd8d2fc9fa07da1d6e86a4ba028188ca2557b4))
* **camera2d:** set parallax through the layer manager and name the composables ([feb2d56](https://github.com/gwenjs/camera2D/commit/feb2d56fbfef29ff7be8a49941321ff161ae20f9))


### Bug Fixes

* **camera2d:** store the follow target as an entity reference ([bda8636](https://github.com/gwenjs/camera2D/commit/bda8636aa46910bad69ad3814115439b76336a75))
* **camera2d:** use the system composables and the camera-core engine verbs ([7e84eff](https://github.com/gwenjs/camera2D/commit/7e84eff89d7fef3096f6ba032b2291dd7946cc75))


### Continuous Integration

* run the gwen plugin conformance workflow ([48de583](https://github.com/gwenjs/camera2D/commit/48de583baad3feb9a0ae486cd609fc6698733826))

## [0.1.1](https://github.com/gwenjs/camera2D/compare/camera2d-v0.1.0...camera2d-v0.1.1) (2026-04-11)


### Bug Fixes

* **build:** support ESM vite config ([880e91d](https://github.com/gwenjs/camera2D/commit/880e91d52094fb8d6092568bc78445ce7d49ff9c))
* update gwen dependencies ([6ac3fc3](https://github.com/gwenjs/camera2D/commit/6ac3fc376af4bff78df2f6a867c792fe219ae9e7))
