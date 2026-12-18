# Draw solids

`@understudy-build/figure/space` draws 3D parts as vector line work: hidden lines removed or dashed, smooth outlines, sections, hatched shade and cast shadows. It has no dependencies and returns the same `Mark` as the rest of the core, so a solid can sit beside a `Fig.Dimension` and export with `toSvg`.

Covered lines are computed and left out, not painted over. Parts can pass through each other, and the drawing works on any background.

## Draw a part

![A flanged bushing with a quarter cut away, its section hatched](images/bushing.svg)

```tsx
import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

const bushing = space.lathe(
  [
    [14, 0],
    [44, 0],
    [44, 12],
    [26, 12],
    [26, 60],
    [14, 60],
  ],
  { ring: true },
)
const open = space.cut(bushing, [{ normal: [1, 0, 0] }, { normal: [0, 1, 0] }])

export function Bushing({ azimuth = Math.PI / 4 }: { azimuth?: number }) {
  const camera = space.camera({ origin: [130, 144], azimuth, zoom: 2 })
  const { mark, sees } = space.view(camera, [{ solid: open, shade: true }])
  const rim: Fig.Point3 = [-26, 0, 60]

  return (
    <Fig.Figure viewBox={[0, 0, 340, 196]} label="Bushing, quarter cut away">
      <Fig.Mark of={mark} />
      {sees(rim) ? (
        <Fig.Leader at={camera.project(rim)} to={[212, 38]} label="Bearing face" />
      ) : null}
    </Fig.Figure>
  )
}
```

Build solids once, outside the component. Turn the camera or move parts by calling `view` again on each frame.

## Make a solid

Models are right-handed with z up. Lengths are in your own unit, and the camera's `zoom` sets pixels per unit.

| Call                                    | Result                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `box([width, length, height])`          | A box centered on the z axis, resting on z = 0                                                          |
| `extrude(outline, { depth, holes })`    | A flat outline raised from z = 0                                                                        |
| `extrude(outline, { depth, rim })`      | The same with rounded or beveled top and bottom edges: `rim: { round: 4 }` or `rim: { bevel: 2 }`       |
| `lathe(profile, { steps, ring })`       | `[radius, z]` points turned about z in 64 `steps`. `ring` joins the ends of the profile, as in a washer |
| `sphere(radius, { steps })`             | A sphere around the origin, with 64 `steps` around                                                      |
| `tube(path, { radius, closed, steps })` | A round bar along a path of 3D points, with 12 `steps` around                                           |
| `sweep(profile, { path, closed })`      | A flat profile carried along a path without twisting, with mitered corners. Capped unless `closed`      |
| `loft(sections)`                        | A solid blended through 3D loops with the same number of points. The end loops must be flat             |
| `loft(lines, { open: true })`           | A surface with no thickness through 3D lines, such as a thin blade                                      |
| `sheet(outline, holes)`                 | One flat face with two sides, such as a pane or a floor                                                 |
| `mesh(polygons)`                        | Any planar polygons, each `{ loops: [outline, ...holes] }`. A watertight mesh may wind either way       |

`extrude`, `lathe` and `sweep` also take a [curve](curves.md) for the outline, the holes or the profile, so fillets and arcs need no hand-placed points.

These take a solid and return a new one:

| Call                                  | Result                                                                                               |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `place(solid, { rotate, scale, at })` | A moved copy. `rotate` takes radians about `x`, `y` and `z`, applied in that order                   |
| `cut(solid, plane)`                   | The solid without the side `plane.normal` points to, capped by a section face that is always hatched |
| `cut(solid, [plane, plane])`          | The solid without the corner in front of every plane, for a quarter section                          |
| `join(a, b)`                          | One solid with the volume of both                                                                    |
| `carve(solid, tool)`                  | The solid without the tool's volume, as a drill or a mill leaves it                                  |
| `overlap(a, b)`                       | The volume both solids share                                                                         |

A plane is `{ normal, offset }`, and `offset` moves it along its normal from the origin (default `0`). `pose(options)` turns the options of `place` into a function for single points, so a label can follow a moving part.

Edges sharper than `crease` radians (default `0.6`) are drawn, and gentler ones count as a smooth surface with an outline that follows the view. Pass a smaller `crease` to `lathe`, `extrude` or `mesh` to keep a shallow edge. `cut`, `join`, `carve` and `overlap` keep the creases of the parts they are given.

## Join and carve

![A block with two counterbored holes that cross a drilled gallery, cut through their axes](images/manifold.svg)

```ts
import * as space from "@understudy-build/figure/space"

const drill = (depth: number) =>
  space.lathe(
    [
      [0, -2],
      [10, -2],
      [10, 6],
      [5, 6],
      [5, depth],
      [0, depth + 3],
    ],
    { steps: 40 },
  )
const down = { rotate: { x: Math.PI } } as const
const block = space.extrude(
  [
    [-60, -30],
    [60, -30],
    [60, 30],
    [-60, 30],
  ],
  { depth: 50, rim: { round: 4 } },
)
const drilled = [
  space.place(drill(40), { ...down, at: [-25, 0, 50] }),
  space.place(drill(40), { ...down, at: [25, 0, 50] }),
  space.place(drill(90), { rotate: { y: Math.PI / 2 }, at: [-60, 0, 20] }),
].reduce(space.carve, block)
const open = space.cut(drilled, { normal: [0, -1, 0], offset: 0.2 })
```

`join`, `carve` and `overlap` take two closed solids and return one. The result draws like any other solid: smooth surfaces stay smooth, a drilled rod keeps its outline and gains only the edge where the hole breaks through, and flat pieces of one face draw no line between them. Faces that touch or lie in one plane are expected, so a boss can stand on a plate and a hole can end exactly on a face.

Section faces stay hatched, so `cut` and `carve` give the same part in either order. A surface with no thickness, such as `sheet` or an open `loft`, has no inside, and passing one throws a `RangeError`.

Build parts once at module load. A 64-sided rod drilled through another takes about 7 ms on an Apple M1 Max, and each carve costs more as the part gains faces.

## Set up the camera

```ts
import * as space from "@understudy-build/figure/space"

const isometric = space.camera({ origin: [400, 260] })
const lens = space.camera({
  origin: [400, 260],
  target: [0, 0, 30],
  azimuth: -0.6,
  elevation: 0.4,
  distance: 500,
})
```

`origin` is where `target` lands on the page. Without `distance` the projection is parallel and defaults to isometric. With it, the camera stands that many units from the target and draws perspective, and lines that reach behind the lens are clipped.

| Option      | Default       | Sets                                                              |
| ----------- | ------------- | ----------------------------------------------------------------- |
| `origin`    | `[0, 0]`      | The page position of `target`                                     |
| `target`    | `[0, 0, 0]`   | The model point the camera looks at                               |
| `azimuth`   | `Math.PI / 4` | Radians about z. At `0` the camera stands on the positive x axis  |
| `elevation` | About `0.615` | Radians above the ground plane. `Math.PI / 2` looks straight down |
| `roll`      | `0`           | Radians the camera turns about its own line of sight              |
| `zoom`      | `1`           | Pixels per model unit                                             |
| `distance`  | `Infinity`    | Units from the eye to `target`. A finite value adds perspective   |

`camera.project(point)` gives the page position of any 3D point. Pass it to `Fig.Point`, `Fig.Leader`, `Fig.Dimension` or `Fig.Text`.

To skip choosing `origin` and the `viewBox`, leave the origin out and [frame](../README.md#frame-a-drawing) the finished view. `zoom` still sets how large the part is next to line weights and labels.

```ts
import { drawing, frame } from "@understudy-build/figure"
import * as space from "@understudy-build/figure/space"

const { mark } = space.view(space.camera({ zoom: 1.6 }), [{ solid: space.box([80, 60, 40]) }])
const block = drawing({ viewBox: frame([mark]), label: "Block" }, [mark])
// frame([mark]) is [-96, -115, 192, 178]
```

## Style parts

`view(camera, parts, { light, fade })` takes solids, wires and [surfaces](#draw-on-a-part) together. Every solid can cover every other part.

| Solid option | Effect                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------- |
| `tone`       | `"ink"`, `"muted"` or `"accent"`                                                                |
| `fill`       | Paint for the faces in view, laid under every line. `"currentColor"` takes the part's tone      |
| `hidden`     | Draw covered edges as dashed lines                                                              |
| `shade`      | `true` hatches sides that face away from the light and any shadow. `"cast"` hatches only shadow |
| `hatch`      | How shade is drawn: `"line"` (default), `"cross"`, `"dot"` or `"contour"`                       |
| `pitch`      | Distance between hatch lines in model units (default `5`)                                       |
| `weight`     | Multiplies every line weight of the part, so `1.4` brings it forward and `0.7` sets it back     |
| `edges`      | `false` leaves only hatching                                                                    |
| `phantom`    | Dash-dot outline that covers nothing, for a housing or a second position                        |
| `attrs`      | SVG attributes for the part's group                                                             |

A wire part is `{ wires: [[point, point, ...], ...] }` and accepts `dashed`, `tone`, `hidden`, `weight` and `attrs`. Use it for axes, paths and cutting planes.

Two solids that pass through each other hide each other's lines but draw no line where they cross. `seam(one, other)` returns those lines as wires: add `{ wires: space.seam(block, pin) }` to the parts, or `join` the solids into one.

`light` is the direction toward the light. By default it comes from over the viewer's left shoulder and follows the camera. Set it when shadows should stay still.

`view` also returns `sees(point)`, which is `false` once a face covers that point. Use it to fade a callout when its target turns away.

Line weights follow drafting practice (sections heaviest, then outlines, edges and hatching) and scale with the theme's `weight`.

### Tint a part

`fill` paints what the camera sees of a part, and nothing a nearer part covers. The paint is one path per part, cut where other parts stand in front, so a translucent tint never shows the part behind through it and never doubles where two faces meet.

```ts
import * as space from "@understudy-build/figure/space"

const bars = [3, 7, 4].map((height, index) => ({
  solid: space.place(space.box([20, 20, height * 10]), { at: [index * 30, 0, 0] }),
  fill: "var(--fig-accent)",
  attrs: { "fill-opacity": 0.2 },
}))
const { mark } = space.view(space.camera(), bars)
```

Set the opacity in `attrs`, as above, or in the paint itself. A `phantom` part takes no paint. Many large overlapping faces make the visibility calculation expensive. For dense ridges such as the [pulsar drawing](../stories/data/Pulsar.tsx), use a wire along each crest and let unpainted faces hide the lines behind them.

### Shade by hand

![One pawn shaded four ways: slanted lines, crossed lines, dots and rings that follow its form](images/hands.svg)

```ts
import * as space from "@understudy-build/figure/space"

const plinth = space.place(space.box([92, 92, 6]), { at: [0, 0, -6] })
const knob = space.place(space.sphere(26), { at: [0, 0, 26] })

const { mark } = space.view(
  space.camera({ origin: [170, 118], azimuth: -1.2, elevation: 0.4 }),
  [
    { solid: plinth, shade: true, hatch: "dot", pitch: 3.4 },
    { solid: knob, shade: true, hatch: "contour", pitch: 3.4, weight: 1.15 },
  ],
  { fade: 0.6 },
)
```

| `hatch`     | Draws shade as                                                                               |
| ----------- | -------------------------------------------------------------------------------------------- |
| `"line"`    | Slanted lines. Every second line stops early, which gives a half tone before full shade      |
| `"cross"`   | The same lines, crossed by a second set where the surface is darkest and in cast shadows     |
| `"dot"`     | Dots that thicken as the surface turns from the light and fill in under a cast shadow        |
| `"contour"` | Rings around a turned part and lines along a bar. A part with only flat faces takes `"line"` |

Hatch lines and dots are placed on the surface, so they stay on the part while the camera turns. `pitch` sets the spacing of all four, and section faces keep their own hatching whatever `hatch` says.

`fade`, from `0` to `1`, thins and lightens lines from the nearest part of the scene to the farthest. Depth is measured across a sphere around every part, so a line changes only when it moves nearer or farther, and it changes in twelve steps of a few percent each. Surfaces keep the weight their marks ask for.

## Draw on a part

`surface(marks, options)` puts flat marks on a plane in space: a dial engraved on a plate, a label on a lid, a dimension that turns with the part. Any core mark works, including `scale`, `text`, `dimension`, `angle`, `leader` and groups with transforms.

```ts
import { scale, text } from "@understudy-build/figure"
import * as space from "@understudy-build/figure/space"

const plate = space.lathe(
  [
    [0, 0],
    [60, 0],
    [60, 12],
    [0, 12],
  ],
  { steps: 96 },
)
const dial = [
  scale({ kind: "radial", center: [0, 0], radius: 44, steps: 60 }),
  text("12", { at: [0, -32] }),
]

const { mark } = space.view(space.camera({ distance: 400 }), [
  { solid: plate },
  space.surface(dial, { at: [0, 0, 12], rotate: { z: 0.3 }, tone: "accent" }),
])
```

The marks lie on the plane z = 0 of the pose (`at`, `rotate`, `axes`, `scale`, as in `place`), one mark unit to one model unit. `tone` and `attrs` style them together. Their y axis points down the plane's y, so they read the right way round from the side the plane's z axis points to.

- Lines and curves are projected as geometry, so a circle near the lens becomes a true perspective ellipse. Strokes keep the weight the mark asks for on the page, as in drafting.
- Solids hide marks the way they hide wires. A mark on the face of a solid shows from the front and hides from behind. Dashes run on along a curve.
- A fill keeps exactly the part that no solid covers.
- Text stays real `<text>`, selectable and themed. It follows the plane at its anchor, exactly without perspective. A label shows only while all of its box is in view, estimated from its font size and length, so it never shows through a solid. Seen from behind, it turns to keep reading left to right.
- Clip paths, masks and any tag other than `g`, `path`, `line`, `circle` and `text` throw a `TypeError`, since they cannot be placed on a plane.

## Keep it fast

Cost grows with the number of faces and hatch lines. In the [studies](../stories/Studies.stories.tsx), a gear train with 111 teeth takes about 14 ms per frame and a cut-away turbofan about 28 ms in Node on an Apple M1 Max. A frame at 60 per second has 16.7 ms, and the browser spends part of it laying out and painting the SVG. Lower `steps`, widen `pitch`, or leave `shade` off for small parts first.

A shaded frame takes 2.5 to 4.6 times as long as edges alone, depending on the hand. One pawn above on its plinth takes 1.0 ms with edges alone, 2.5 ms with `"line"`, 2.8 ms with `"contour"`, 3.8 ms with `"cross"` and 4.6 ms with `"dot"`. `fade` adds under a tenth to those times, but it splits each line kind into up to twelve paths, and the markup of that scene grows by a third with shade and by two thirds without.

## Errors

- `RangeError`: coordinates that are not finite, outlines without area, sizes that are not positive, a `fade` outside `0` to `1`, a rim that does not fit its outline, lofted sections of different lengths, and open surfaces passed to `join`, `carve` or `overlap`.
- `TypeError`: an open [curve](curves.md) passed as an outline, and marks a [surface](#draw-on-a-part) cannot place on a plane.
