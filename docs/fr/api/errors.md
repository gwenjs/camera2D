# Erreurs

Les codes de ce paquet. Ceux de camera-core, `CAMERA:…`, sont dans les [erreurs de GWEN](https://gwenjs.github.io/gwen/fr/api/errors).

`use2DCamera({ viewport })`, `setViewport()` et `usePixelPerfect()` lèvent l'une d'elles, `CAMERA:VIEWPORT_NOT_FOUND`, quand aucun viewport n'a ce nom au moment de l'appel. Vérifiez l'orthographe. Déclarez le viewport dans `gwen.config.ts`, ou ajoutez-le avant l'appel. Sans nom, c'est `main` : un jeu qui déclare ses viewports sans `main` doit donner un nom. Pour `usePixelPerfect()`, la caméra du viewport peut venir plus tard.

Sur une entité vivante qui n'a pas de `Camera`, `activate()`, `deactivate()`, `setZoom()`, `setPosition()`, `follow()`, `playPath()` et `shake()` du handle lèvent [`CAMERA:NOT_A_CAMERA`](https://gwenjs.github.io/gwen/fr/api/errors#camera-not-a-camera), et n'écrivent rien. Sur une caméra détruite, les trois premiers ne font rien : un nettoyage peut appeler `deactivate()`. Les quatre autres lèvent aussi dans ce cas.

Tant qu'une boucle de query est ouverte, le moteur [retient les ajouts, les retraits et les destructions](https://gwenjs.github.io/gwen/fr/api/camera-core#verbs-in-a-query-loop). Ces appels les comptent : une caméra créée là est acceptée, une caméra retirée là lève `CAMERA:NOT_A_CAMERA`, et deux secousses s'additionnent. La cible d'un suivi est l'exception : créée là, elle lève `CAMERA:FOLLOW_TARGET_DEAD` ; détruite là, elle est encore acceptée.

## CAMERA2D:INVALID_BOUNDS {#camera2d-invalid-bounds}

`use2DCamera({ bounds })` ou `setBounds()` a reçu un côté qui n'est pas un nombre, un minimum à `Infinity` ou un maximum à `-Infinity` : la caméra n'a aucune place possible. En dev seulement. `use2DCamera` ne crée aucune entité, et `setBounds()` garde les limites d'avant.

```txt
[use2DCamera()] maxY is NaN: y + height is -Infinity + Infinity.
Fix: Write bounds: { minX: 0, maxX: 3000, maxY: <number> }. A side left out is open.
```

Le plus souvent, une boîte a un champ infini pour laisser un côté ouvert. Donnez plutôt les côtés : voir [Laisser un côté ouvert](../guide/bounds.md#laisser-un-cote-ouvert). Les autres causes sont un champ de boîte absent ou `null` dans un fichier de données (JSON écrit `Infinity` comme `null`), un texte à la place d'un nombre, un minimum au-dessus de 3.4e38 ou un maximum sous -3.4e38, et un calcul faux. Un côté donné à `null` est ouvert, comme un côté absent.

## CAMERA2D:BEHAVIOUR_FAILED {#camera2d-behaviour-failed}

Un comportement du registre `camera2d:extension` a levé une erreur. Elle est signalée sur `engine.errors`, et le comportement est retiré.
