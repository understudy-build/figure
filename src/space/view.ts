import { positive, type Point3 } from "../geometry.ts"
import { stroke as drawn } from "../marks.ts"
import { group, type Attributes, type Mark } from "../svg.ts"
import type { Tone } from "../theme.ts"
import { Lens, sun, type Camera } from "./camera.ts"
import { grain } from "./contour.ts"
import { Covers } from "./cover.ts"
import { visiblePath } from "./expose.ts"
import { fade } from "./fade.ts"
import { pointed } from "./hatch.ts"
import { Pen, type Line } from "./pen.ts"
import { section, shade, type Hatch, type Lamp } from "./shade.ts"
import { creased, look, pack, type Sight } from "./shape.ts"
import type { Solid } from "./solid.ts"
import type { Surface } from "./surface.ts"
import { add, dot, minus, mix, span, times, unit } from "./vector.ts"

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

/** Draw where a curved surface turns away, across the middle of its facets. */
function silhouette(
  { shape: { corners, ends, loops, bends }, points }: Sight,
  {
    face,
    kind,
    lens,
    tolerance,
    pen,
  }: {
    face: number
    kind: Line
    lens: Lens
    tolerance: number
    pen: Pen
  },
) {
  for (let l = loops[face]!; l < loops[face + 1]!; l++) {
    let before = ends[l + 1]! - 1,
      found = 0
    let ga = lens.facing(bends, before * 3, points, corners[before]! * 3)
    for (let i = ends[l]!; i < ends[l + 1]!; i++) {
      const gb = lens.facing(bends, i * 3, points, corners[i]! * 3)
      if (ga > 0 !== gb > 0) {
        turning(ga / (ga - gb), { before, i, at: found ? 3 : 0 })
        // Crossings pair up into the lines between them.
        if (found) pen.model(kind)
        found = 1 - found
      }
      before = i
      ga = gb
    }
  }
  /** Set one end of the line to the point where the surface turns between two corners. */
  function turning(t: number, { before, i, at }: { before: number; i: number; at: 0 | 3 }) {
    const p = corners[before]! * 3,
      q = corners[i]! * 3
    const a: Point3 = [points[p]!, points[p + 1]!, points[p + 2]!],
      b: Point3 = [points[q]!, points[q + 1]!, points[q + 2]!]
    const m: Point3 = [bends[before * 3]!, bends[before * 3 + 1]!, bends[before * 3 + 2]!],
      n: Point3 = [bends[i * 3]!, bends[i * 3 + 1]!, bends[i * 3 + 2]!]
    // Every contour of a cone runs straight to its tip.
    if (pointed(m)) pen.ends.set(a, at)
    else if (pointed(n)) pen.ends.set(b, at)
    else {
      // Facets cut inside the true surface. Step out past them so they do not hide it.
      const bulge = (Math.hypot(...minus(b, a)) * Math.hypot(...minus(n, m))) / 5
      pen.ends.set(add(mix(a, b, t), times(unit(mix(m, n, t)), bulge + tolerance * 2)), at)
    }
  }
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
  const lens = new Lens(camera)
  const packed = parts.map((part) => ("solid" in part ? pack(part.solid) : undefined))
  const looks = (from: Lens) =>
    parts.map((part, i) =>
      "solid" in part ? look(part.solid, { lens: from, points: packed[i]! }) : undefined,
    )
  // Phantoms are drawn but hide nothing.
  const phantom = parts.map((part) => "solid" in part && part.phantom)
  const covering = <T>(each: readonly (T | undefined)[]) =>
    each.filter((one, i): one is T => one !== undefined && !phantom[i])
  const tolerance = extent(covering(packed)) * 5e-5
  const sights = looks(lens)
  const eye = new Covers(covering(sights), { camera, lens, tolerance })
  const toLight = unit(light)
  const lamp = parts.some((part) => "solid" in part && part.shade) ? shine() : undefined
  function shine(): Lamp {
    const from = sun(toLight),
      beam = new Lens(from)
    const lit = new Covers(covering(looks(beam)), {
      camera: from,
      lens: beam,
      tolerance: tolerance * 4,
    })
    return { lens: beam, lit, toLight }
  }
  const depth = amount ? fade(camera, { ...sphere(parts), amount }) : undefined

  function draw(part: Body | Wire, index: number): Mark {
    const { tone, attrs, weight = 1, hidden = false } = part
    positive(weight, "weight")
    const pen = new Pen(lens, { eye, fade: depth, hidden })
    if ("wires" in part) trail(part.wires, pen)
    else outline(part, { index, pen })
    return group(pen.marks({ weight, dash: "wires" in part && part.dashed ? "3 5" : undefined }), {
      ...(tone && { tone }),
      ...attrs,
    })
  }
  function outline(part: Body, { index, pen }: { index: number; pen: Pen }) {
    const { solid, shade: shaded = false, pitch = 5, edges = true, hidden } = part
    positive(pitch, "pitch")
    const { faces, closed } = solid
    const sight = sights[index]!
    const { front } = sight
    if (edges) {
      for (const edge of creased(solid.edges)) {
        let near = false,
          far = false,
          cut = false
        for (const f of edge.faces)
          if (front[f]) {
            near = true
            cut ||= faces[f]!.section
          } else far = true
        const turned = closed && !near
        if (turned && !hidden) continue
        const kind = part.phantom
          ? "phantom"
          : cut
            ? "section"
            : far || edge.faces.length === 1
              ? "outline"
              : "crease"
        join(edge.ends, { sight, kind, turned, pen })
      }
      const kind = part.phantom ? "phantom" : "outline"
      faces.forEach(({ curved }, face) => {
        if (curved) silhouette(sight, { face, kind, lens, tolerance, pen })
      })
    }
    if (part.phantom) return
    const style = part.hatch ?? "line"
    const form = shaded && style === "contour" ? grain({ solid, pitch }) : undefined
    faces.forEach((face, f) => {
      if (closed && !front[f]) return
      if (face.section) {
        const [u, v] = span(face.normal)
        section(solid, { face, across: unit(index % 2 ? minus(u, v) : add(u, v)), pitch, pen })
      } else if (shaded)
        shade(solid, {
          face,
          seed: f,
          flip: !closed && !front[f] ? -1 : 1,
          cast: shaded === "cast",
          style,
          grain: form,
          pitch,
          lamp: lamp!,
          lens,
          eye,
          pen,
        })
    })
  }
  /** Draw the line between two points of a solid. */
  function join(
    [a, b]: readonly [number, number],
    { sight, kind, turned, pen }: { sight: Sight; kind: Line; turned: boolean; pen: Pen },
  ) {
    const { behind } = sight
    // Nearly every point is already on the page.
    const placed = !behind || (!behind[a] && !behind[b])
    const from = placed ? sight.page : sight.points,
      to = placed ? eye.line : pen.ends
    for (let i = 0; i < 3; i++) {
      to[i] = from[a * 3 + i]!
      to[i + 3] = from[b * 3 + i]!
    }
    if (placed) pen.page(kind, turned)
    else pen.model(kind, { turned })
  }
  /** The faces of a part that nothing covers, as one path, so neighbors leave no seam. */
  function paint({ solid, tone, attrs }: Body, fill: string): Mark {
    const { points, faces, closed } = solid
    let d = ""
    for (const { normal, loops } of faces) {
      if (closed && dot(normal, camera.toEye(points[loops[0]![0]!]!)) <= 0) continue
      d += visiblePath(
        loops.map((loop) => loop.map((index) => points[index]!)),
        { camera, eye, tolerance, evenodd: true },
      )
    }
    // The part’s ID belongs to its line group. SVG IDs must be unique.
    const { id: _id, ...paintAttrs } = attrs ?? {}
    return group(d ? [drawn(d, { fill, stroke: "none", "fill-rule": "evenodd" })] : [], {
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
        "draw" in part ? part.draw({ camera, eye, tolerance }) : draw(part, index),
      ),
    ]),
    sees(point) {
      if (camera.clearance(point) <= 0) return false
      const [x, y, w] = camera.see(point)
      return !eye.blocks(x, y, w)
    },
  }
}

function trail(wires: Wire["wires"], pen: Pen) {
  for (const wire of wires) {
    for (const [x, y, z] of wire)
      if (!Number.isFinite(x + y + z)) throw new RangeError("Expected finite coordinates")
    for (let i = 1; i < wire.length; i++) {
      pen.ends.set(wire[i - 1]!)
      pen.ends.set(wire[i]!, 3)
      pen.model("wire")
    }
  }
}

/** The diagonal of a box around every point. */
function extent(solids: readonly Float64Array[]): number {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  for (const points of solids)
    for (let i = 0; i < points.length; i++) {
      const axis = i % 3,
        value = points[i]!
      if (value < low[axis]!) low[axis] = value
      if (value > high[axis]!) high[axis] = value
    }
  return low[0]! < Infinity ? Math.hypot(...high.map((v, i) => v - low[i]!)) : 0
}

/** A sphere around everything drawn, which fixes what near and far mean while the camera turns. */
function sphere(parts: readonly Part[]): { center: Point3; radius: number } {
  const all = parts.flatMap((part) =>
    "solid" in part ? part.solid.points : "wires" in part ? part.wires.flat() : [],
  )
  if (!all.length) return { center: [0, 0, 0], radius: 1 }
  let x0 = Infinity,
    y0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    z1 = -Infinity
  for (const [x, y, z] of all) {
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    z0 = Math.min(z0, z)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
    z1 = Math.max(z1, z)
  }
  return {
    center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    radius: Math.max(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2, 1e-9),
  }
}
