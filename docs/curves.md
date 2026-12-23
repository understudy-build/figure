# Draw curves

A curve is an outline made of straight lines and circular arcs. Build one from points, round its corners, offset it, and repeat it around a center. `Fig.Path` draws it with exact SVG arcs, and `space.extrude` and `space.lathe` turn it into a solid.

![A ratchet wheel with an offset outline, and a plate with smooth corners, two holes and an inset outline](images/curves.svg)

```tsx
import { circle, curve, offset, polar, repeat, turn } from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"

// One tooth: out along the x axis, then an arc back to where the next tooth starts.
const tooth = curve(
  [
    [48, 0],
    [62, 0],
    {
      to: polar([0, 0], { angle: turn / 10, radius: 48 }),
      through: polar([0, 0], { angle: 0.25, radius: 58 }),
    },
  ],
  { open: true },
)
const wheel = repeat(tooth, { count: 10, around: [0, 0] })
const plate = curve(
  [
    [-60, -40],
    [60, -40],
    [60, 40],
    [-60, 40],
  ],
  { fillet: 14, smooth: true },
)

export function Parts() {
  return (
    <Fig.Figure viewBox={[-80, -80, 320, 160]} label="A ratchet wheel and a plate">
      <Fig.Path d={offset(wheel, 6)} tone="muted" attrs={{ "stroke-dasharray": "3 4" }} />
      <Fig.Path d={wheel} />
      <Fig.Path d={circle(12)} />
      <g transform="translate(162 0)">
        <Fig.Path d={plate} />
        <Fig.Path d={offset(plate, -8)} tone="muted" attrs={{ "stroke-dasharray": "3 4" }} />
        <Fig.Path d={circle(9, { at: [-34, 0] })} />
        <Fig.Path d={circle(9, { at: [34, 0] })} />
      </g>
    </Fig.Figure>
  )
}
```

Curves are plain immutable data. Build them once, outside the component, unless their numbers change with state.

## Lay out the steps

`curve(steps, { fillet, smooth, fit, open })` starts at the first step and draws to each step after it. A curve closes back to its first step unless `open` is set.

| Step              | Draws                                                                       |
| ----------------- | --------------------------------------------------------------------------- |
| `[x, y]`          | A line to the point                                                         |
| `{ to, through }` | The arc that passes through `through` on its way to `to`                    |
| `{ to, around }`  | The shorter arc about the center `around`. Both ends must be as far from it |
| `{ to, fillet }`  | A line to `to`, with that one corner rounded to `fillet`                    |

On a closed curve the first step describes the closing line or arc, so `{ to, through }` as the first step closes the curve with an arc. An open curve starts at a plain point.

A half turn about a center can go either way, so `around` rejects it. Give a point the arc passes through instead.

`circle(radius, { at })` is a closed curve of two half circles.

## Round the corners

`fillet` rounds every corner with a circular arc of that radius, between two lines, two arcs, or a line and an arc. The arc is tangent to both neighbors. A `{ to, fillet }` step overrides it for one corner, and `fillet: 0` keeps that corner sharp.

`smooth: true` eases each fillet into its sides the way a squircle does. The corner leaves each side 1.528 radii before the corner, so its curvature has no sudden jump, and its middle passes where a circular fillet of the same radius would. Smooth fillets join two lines only. They are drawn as short tangent arcs that stay within a thousandth of the radius of the ideal curve.

A fillet that needs more of a side than the side has throws a `RangeError`, because on a part a fillet is a dimension. Two fillets on one side share it.

Set `fit: true` for a drawing whose sides follow state, such as a routed edge whose ends are dragged. A fillet that needs too much then shrinks instead of throwing:

```ts
import { curve, type Point } from "@understudy-build/figure"

const route = ([x, y]: Point) =>
  curve(
    [
      [0, 0],
      [x / 2, 0],
      [x / 2, y],
      [x, y],
    ],
    { fillet: 12, fit: true, open: true },
  )

route([200, 60]) // both corners keep their radius of 12
route([200, 16]) // the middle side is 16 long, so both corners take 8
route([200, 0]) // a straight line
```

- Each corner uses at most the whole of its two sides. Two corners that still overrun the side between them divide it in proportion to what each would take. This holds for `{ to, fillet }` steps, arcs and `smooth` fillets too.
- Radii follow the sides without a jump, so the drawing does not flicker while a side shrinks.
- When every fillet fits, the curve is the same as without `fit`.
- A side of no length is left out, and its neighbors meet in a sharp corner. A corner that turns straight back stays sharp too.

## Offset an outline

`offset(curve, distance)` moves every point of the curve sideways by `distance`.

- A positive distance grows a closed curve, and a negative one shrinks it, whichever way the curve runs.
- An open curve moves to the right of its travel, in the frame where `polar` angles grow from x toward y: along x, a positive distance moves toward negative y.
- Outer corners become arcs about the original corner, so every point of the result stays at exactly `distance` from the original. Inner corners are trimmed where the two sides meet.
- An arc offset toward its center loses radius. A fillet or short side that the distance uses up disappears, and its neighbors meet in a corner.
- A result that would cross itself or turn inside out throws a `RangeError` instead.

## Move, mirror and repeat

| Call                                 | Result                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------- |
| `move(curve, { at, rotate, scale })` | Turned by `rotate` radians about the origin, scaled, then moved so the origin lands at `at` |
| `mirror(curve, { at, angle })`       | Reflected across the line through `at` at `angle` radians. The default is the x axis        |
| `repeat(curve, { count, around })`   | `count` copies of an open curve turned around `around` and joined into one closed curve     |

`repeat` joins copies whose ends meet. Ends that do not meet are joined by a line, so a gear tooth can leave its root as a straight gap.

## Put an arrowhead on a curve

```tsx
const torque = curve([[40, 0], { to: [0, 40], through: [-28, -28] }], { open: true })

export const Torque = () => (
  <Fig.Figure viewBox={[-60, -60, 120, 120]} label="Torque">
    <Fig.Arrow along={torque} tone="accent" />
  </Fig.Figure>
)
```

`Fig.Arrow along={curve}` draws an open curve with a head at its end. The core mark is `arrowAlong(curve, style)`, apart from `arrow(from, { to })` so that a drawing with only straight arrows leaves the curve code out of its bundle.

The head is as long as on a straight arrow: 8 units, or a third of the curve when that is shorter. It points the way the curve ends. On an arc it leans into the turn, as the heads of `Fig.Angle` do, so its wings straddle the line.

## Use a curve

| Consumer                                        | Takes                                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------------------ |
| `path(d)` and `Fig.Path d={...}`                | SVG path data or a curve, drawn with exact `A` commands, full circles included |
| `arrowAlong(curve)` and `Fig.Arrow along={...}` | An open curve, drawn with a head at its end                                    |
| `space.extrude(outline, { depth, holes })`      | A closed curve or a point list for the outline and each hole                   |
| `space.lathe(profile, { steps })`               | An open curve from axis to axis, or a closed curve, which turns into a ring    |
| `points(curve, { tolerance })`                  | Points along the curve, for any other consumer                                 |

`points` places points within `tolerance` of each arc (default `0.1`), and never more than 1/24 of a turn apart, so an extruded arc stays one smooth surface with an outline that follows the view. Lower the tolerance for large parts. A closed curve does not repeat its first point.

A curve stores each arc by its end point and its bulge: the tangent of a quarter of its sweep. A bulge of `0` is a line, `1` is a half circle, and a positive bulge turns the way `polar` angles grow. There is no center or radius to disagree with the ends.

## Errors

- `RangeError`: coordinates or sizes that are not finite, a fillet larger than its corner allows (unless `fit` is set), a curve whose steps all lie on one point, an offset that collapses, an arc `through` three points in a line, an arc `around` a center its ends are not equally far from, and a `repeat` with a `count` below 2.
- `TypeError`: an open curve passed as an outline to `extrude`, a fillet at either end of an open curve, a smooth fillet next to an arc, `smooth` on a curve without a fillet, a curve passed to `repeat` that is already closed, and an arrow along a closed curve.
