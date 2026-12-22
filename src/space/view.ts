import { positive, type Point3 } from "../geometry.ts"
import { stroke as path } from "../marks.ts"
import { group, type Attributes, type Mark } from "../svg.ts"
import type { Tone } from "../theme.ts"
import { sun as sunlight, type Camera } from "./camera.ts"
import { covers, look, type Sight } from "./cover.ts"
import { visiblePath } from "./expose.ts"
import { fade } from "./fade.ts"
import { hatch, pointed } from "./hatch.ts"
import { pen as pens, type Pen } from "./pen.ts"
import { shader, type Hatch } from "./shade.ts"
import type { Solid } from "./solid.ts"
import type { Surface } from "./surface.ts"
import { add, bounds, dot, minus, mix, norm, span, times, unit } from "./vector.ts"

export type { Hatch }
type Style = {
  tone?: Tone
  /** Also draw what other parts cover, as dashed lines. */
  hidden?: boolean
  /** Multiplies the theme's line weight for this part. */
  weight?: number
  attrs?: Attributes
}
export type Body = Style & {
  solid: Solid
  /** Shade the side away from the light and any shadow that falls here, or only the shadow. */
  shade?: boolean | "cast"
  /** How shade is drawn. Slanted lines unless set. */
  hatch?: Hatch
  /** Distance between hatch lines, in model units. */
  pitch?: number
  /** Set to false to keep only hatching. */
  edges?: boolean
  /** Draw dash-dot outlines that cover nothing, for context such as a housing. */
  phantom?: boolean
  /** Paint for the faces in view, under every line. `currentColor` takes the tone. */
  fill?: string
}
export type Wire = Style & {
  wires: readonly (readonly Point3[])[]
  dashed?: boolean
}
export type Part = Body | Wire | Surface

export type View = {
  readonly mark: Mark
  /** Whether a point is in front of every face, for callouts that follow a part. */
  readonly sees: (point: Point3) => boolean
}

/**
 * Draw parts as one camera sees them. Lines behind a face are removed or dashed, never painted
 * over, so the drawing works on any background.
 */
export function view(
  camera: Camera,
  parts: readonly Part[],
  {
    // Over the left shoulder, as drafting convention has it.
    light = add(camera.out, add(times(camera.up, 0.9), times(camera.right, -0.8))),
    fade: amount = 0,
  }: {
    light?: Point3
    /** From 0 to 1, how much lines thin and lighten from the nearest part of the scene to the farthest. */
    fade?: number
  } = {},
): View {
  if (!(amount >= 0 && amount <= 1)) throw new RangeError("fade must be between 0 and 1")
  // Phantoms are drawn but hide nothing.
  const solids = parts.flatMap((part) => ("solid" in part && !part.phantom ? [part.solid] : []))
  const tolerance = extent(solids.map(({ points }) => points)).size * 5e-5
  const sights = new Map<Solid, Sight>()
  for (const part of parts) if ("solid" in part) sights.set(part.solid, look(part.solid, camera))
  const eye = covers(
    solids.map((solid) => sights.get(solid)!),
    { camera, tolerance },
  )
  const toLight = unit(light),
    sun = sunlight(toLight)
  const lamp = parts.some((part) => "solid" in part && part.shade)
    ? {
        sun,
        light: toLight,
        lit: covers(
          solids.map((solid) => look(solid, sun)),
          { camera: sun, tolerance: tolerance * 4 },
        ),
      }
    : undefined
  const drawn = parts.flatMap((part) =>
    "solid" in part ? [part.solid.points] : "wires" in part ? part.wires : [],
  )
  const depth = amount ? fade(camera, { ...extent(drawn), amount }) : undefined

  function draw(part: Body | Wire, index: number): Mark {
    const { tone, attrs, weight = 1, hidden = false } = part
    positive(weight, "weight")
    const pen = pens(camera, { eye, fade: depth, hidden })
    if ("wires" in part) trail(part.wires, pen)
    else outline(part, { index, pen })
    return group(pen.marks(weight, "wires" in part && part.dashed ? "3 5" : undefined), {
      ...(tone && { tone }),
      ...attrs,
    })
  }
  function outline(
    { solid, shade, hatch: style, pitch = 5, edges = true, phantom, hidden }: Body,
    { index, pen }: { index: number; pen: Pen },
  ) {
    positive(pitch, "pitch")
    const { points, faces, closed } = solid
    const { front, page, behind } = sights.get(solid)!
    if (edges) {
      for (const edge of solid.edges) {
        if (!edge.crease) continue
        const { ends, faces: sides } = edge
        let near = false,
          far = sides.length === 1,
          cut = false
        for (const f of sides)
          if (front[f]) {
            near = true
            cut ||= faces[f]!.section
          } else far = true
        const turned = closed && !near
        if (turned && !hidden) continue
        const kind = turned
          ? "hidden"
          : phantom
            ? "phantom"
            : cut
              ? "section"
              : far
                ? "outline"
                : "crease"
        if (behind) pen.draw(kind, [points[ends[0]]!, points[ends[1]]!])
        else {
          for (let i = 0; i < 3; i++) {
            eye.line[i] = page[ends[0] * 3 + i]!
            eye.line[i + 3] = page[ends[1] * 3 + i]!
          }
          pen.page(kind)
        }
      }
      // Where a curved surface turns away, across the middle of its facets.
      for (const { loops, corners, curved } of faces)
        if (curved)
          for (let l = 0; l < loops.length; l++) {
            const loop = loops[l]!,
              normals = corners[l]!
            let a = points[loop.at(-1)!]!,
              m = normals.at(-1)!,
              ga = dot(m, camera.toEye(a)),
              start: Point3 | undefined
            for (let i = 0; i < loop.length; i++) {
              const b = points[loop[i]!]!,
                n = normals[i]!
              const gb = dot(n, camera.toEye(b))
              if (ga > 0 !== gb > 0) {
                // Every contour of a cone runs straight to its tip.
                let at = pointed(m) ? a : b
                if (!pointed(m) && !pointed(n)) {
                  const t = ga / (ga - gb)
                  // Facets cut inside the true surface. Step out past them so they do not hide it.
                  const bulge = (norm(minus(b, a)) * norm(minus(n, m))) / 5
                  at = add(mix(a, b, t), times(unit(mix(m, n, t)), bulge + tolerance * 2))
                }
                // Crossings pair up into the lines between them.
                if (start) pen.draw(phantom ? "phantom" : "outline", [start, at])
                start = start ? undefined : at
              }
              a = b
              m = n
              ga = gb
            }
          }
    }
    if (phantom) return
    const darken = shade
      ? shader(solid, { cast: shade === "cast", style, pitch, lamp: lamp!, camera, eye, pen })
      : undefined
    faces.forEach((face, seed) => {
      if (closed && !front[seed]) return
      if (face.section) {
        const [u, v] = span(face.normal)
        const across = unit(index % 2 ? minus(u, v) : add(u, v))
        for (const { a, b } of hatch(solid, face, { across, pitch, value: () => 0 }))
          pen.draw("hatch", [a, b])
      } else darken?.(face, { seed, flip: closed || front[seed] ? 1 : -1 })
    })
  }
  /** The faces of a part that nothing covers, as one path, so neighbors leave no seam. */
  function paint({ solid, tone, attrs }: Body, fill: string): Mark {
    const { front } = sights.get(solid)!
    let d = ""
    solid.faces.forEach(({ loops }, f) => {
      if (solid.closed && !front[f]) return
      d += visiblePath(
        loops.map((loop) => loop.map((index) => solid.points[index]!)),
        { camera, eye, evenodd: true },
      )
    })
    // The part’s ID belongs to its line group. SVG IDs must be unique.
    const { id: _id, ...paintAttrs } = attrs ?? {}
    return group(d ? [path(d, { fill, stroke: "none", "fill-rule": "evenodd" })] : [], {
      ...(tone && { tone }),
      ...paintAttrs,
    })
  }
  return {
    mark: group([
      // Paint goes down before any line, so it never thins the outline of a part drawn earlier.
      ...parts.flatMap((part) =>
        "solid" in part && part.fill !== undefined && !part.phantom ? [paint(part, part.fill)] : [],
      ),
      ...parts.map((part, index) =>
        "draw" in part ? part.draw({ camera, eye }) : draw(part, index),
      ),
    ]),
    sees(point) {
      if (camera.clearance(point) <= 0) return false
      camera.write(eye.line)(point, 0)
      return !eye.blocks()
    },
  }
}

function trail(wires: Wire["wires"], pen: Pen) {
  for (const wire of wires) {
    if (!wire.every(([x, y, z]) => Number.isFinite(x + y + z)))
      throw new RangeError("Expected finite coordinates")
    for (let i = 1; i < wire.length; i++) pen.draw("wire", [wire[i - 1]!, wire[i]!])
  }
}

/** The middle of a box around points, and its diagonal. */
function extent(lists: readonly (readonly Point3[])[]): { center: Point3; size: number } {
  if (!lists.some((list) => list.length)) return { center: [0, 0, 0], size: 0 }
  const [low, high] = bounds(lists.flatMap(bounds))
  return { center: times(add(low, high), 0.5), size: Math.hypot(...minus(high, low)) }
}
