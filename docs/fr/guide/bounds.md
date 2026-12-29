# Garder la caméra dans le niveau

Donnez à la caméra ses limites, `bounds` : elle s'arrête au bord du niveau, et le héros continue.

```typescript
const camera = use2DCamera({ follow: heroId, bounds: { x: 0, y: 0, width: 3000, height: 600 } })
```

`setBounds()` les change ensuite, et `setBounds(null)` les enlève. Chaque appel remplace tout.

## Laisser un côté ouvert

Un sol, deux murs et un ciel ouvert : donnez les côtés qui arrêtent la caméra, et ne donnez pas l'autre. `y` va vers le bas, donc `maxY` est le sol.

```typescript
use2DCamera({ follow: heroId, bounds: { minX: 0, maxX: 3000, maxY: 600 } })
```

Les côtés sont `minX`, `maxX`, `minY` et `maxY`. Un côté absent d'un second `setBounds()` est de nouveau ouvert. Écrivez une boîte ou des côtés, pas les deux : TypeScript refuse les deux dans un même objet.

Une boîte ne peut pas le faire : avec `y: -Infinity`, le sol `y + height` vaut `NaN` ou `-Infinity`, jamais 600. En dev, elle lève [`CAMERA2D:INVALID_BOUNDS`](../api/errors.md#camera2d-invalid-bounds), et le message donne la ligne à écrire.

## Ce qui reste à l'intérieur

| `holds` | Ce qui reste à l'intérieur |
|---|---|
| `'view'` (défaut) | Tout ce que montre la caméra : l'image s'arrête à chaque côté fermé. La taille de la vue est celle de son viewport divisée par le zoom, lue à chaque pas. Entre deux côtés fermés qui ne sont pas plus éloignés que la vue, la caméra reste au milieu. |
| `'center'` | Le centre de la caméra seulement : au bout d'un niveau, la moitié de l'image montre l'extérieur. |

```typescript
camera.setBounds({ minX: 0, maxX: 3000, maxY: 600, holds: 'center' })
```

Un `setBounds()` sans `holds` garde de nouveau la vue. Quand la taille de la vue n'est pas connue (pas de `ScreenPlugin`, un conteneur de taille 0), le centre est gardé et camera-core avertit une fois en dev, `CAMERA:BOUNDS_NO_VIEW_SIZE`. Le shake et l'arrondi de [`usePixelPerfect`](/api/#usepixelperfect-viewportid) viennent après les limites : ils peuvent montrer un peu de l'extérieur.
