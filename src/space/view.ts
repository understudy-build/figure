import { positive, type Point3 } from "../geometry.ts"
import { stroke as drawn } from "../marks.ts"
import { group, type Attributes, type Mark } from "../svg.ts"
import type { Tone } from "../theme.ts"
import { sun, type Camera } from "./camera.ts"
import { contour, grain } from "./contour.ts"
import { covers, outside, type Interval } from "./cover.ts"
import { visiblePath } from "./expose.ts"
import { fade } from "./fade.ts"
import { hatch, pointed, type Row, type Stroke } from "./hatch.ts"
import type { Face, Solid } from "./solid.ts"
import { stipple } from "./stipple.ts"
import type { Surface } from "./surface.ts"
import { short, trace } from "./trace.ts"
import { add, cross, dot, minus, mix, span, times, unit } from "./vector.ts"

type Style = {
  tone?: Tone
  /** Also draw what other parts cover, as dashed lines. */
  hidden?: boolean
  /** Multiplies the theme's line weight for this part. */
  weight?: number
  attrs?: Attributes
}
/** How shade is drawn: slanted lines, lines crossed in the darkest tone, dots, or lines that follow the form. */
export type Hatch = "line" | "cross" | "dot" | "contour"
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

const lines = {
  hatch: { weight: 0.45, opacity: 0.75 },
  dot: { weight: 1.1, opacity: 0.75 },
  hidden: { weight: 0.7, opacity: 0.6, dash: "3 3" },
  crease: { weight: 0.75 },
  outline: { weight: 1.3 },
  section: { weight: 1.7 },
  wire: { weight: 0.9 },
  phantom: { weight: 0.7, dash: "10 3 2 3 2 3", opacity: 0.8 },
} as const satisfies Record<string, { weight: number; opacity?: number; dash?: string }>
type Line = keyof typeof lines
const order: readonly Line[] = [
  "hatch",
  "dot",
  "hidden",
  "phantom",
  "crease",
  "wire",
  "outline",
  "section",
]

// Slanted to every axis, so planar faces and turned ones both catch it.
const slant = unit([1, 0.42, 0.74])
// Two directions square to slant. Each face crosses with whichever meets its lines more squarely.
const crossing = [unit([-0.42, 1, 0]), unit(cross(slant, [-0.42, 1, 0]))] as const
// Every second line stops where light still grazes the surface, which makes three tones.
const tones = [0.62, 0.28] as const
// Pixels under which a line, or a gap in one, is left out.
const speck = 0.35

const round = (value: number) => Math.round(value * 1000) / 1000

/** Where a curved surface turns away, across the middle of its facets. */
function silhouette(
  { points }: Solid,
  { face, camera, tolerance }: { face: Face; camera: Camera; tolerance: number },
): Stroke[] {
  const strokes: Stroke[] = []
  face.loops.forEach((loop, l) => {
    const normals = face.corners[l]!
    const hits: Point3[] = []
    for (let i = 0; i < loop.length; i++) {
      const before = (i + loop.length - 1) % loop.length
      const a = points[loop[before]!]!,
        b = points[loop[i]!]!
      const m = normals[before]!,
        n = normals[i]!
      const ga = dot(m, camera.toEye(a)),
        gb = dot(n, camera.toEye(b))
      if (ga > 0 === gb > 0) continue
      const t = ga / (ga - gb)
      // Every contour of a cone runs straight to its tip.
      if (pointed(m) || pointed(n)) {
        hits.push(pointed(m) ? a : b)
        continue
      }
      // Facets cut inside the true surface. Step out past them so they do not hide it.
      const bulge = (Math.hypot(...minus(b, a)) * Math.hypot(...minus(n, m))) / 5
      hits.push(add(mix(a, b, t), times(unit(mix(m, n, t)), bulge + tolerance * 2)))
    }
    for (let i = 0; i + 1 < hits.length; i += 2) strokes.push({ a: hits[i]!, b: hits[i + 1]! })
  })
  return strokes
}

/** Where a value running from one end of a stroke to the other stays below a limit. */
function below(from: number, to: number, limit: number): Interval[] {
  if (from < limit && to < limit) return [[0, 1]]
  if (from >= limit && to >= limit) return []
  const t = (limit - from) / (to - from)
  return [from < limit ? [0, t] : [t, 1]]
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
  const bodies = parts.flatMap((part) => ("solid" in part && !part.phantom ? [part.solid] : []))
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  for (const { points } of bodies)
    for (const point of points)
      point.forEach((v, i) => {
        low[i] = Math.min(low[i]!, v)
        high[i] = Math.max(high[i]!, v)
      })
  const tolerance = bodies.length ? Math.hypot(...high.map((v, i) => v - low[i]!)) * 5e-5 : 0
  const eye = covers(bodies, { camera, tolerance })
  const toLight = unit(light)
  const shaded = parts.some((part) => "solid" in part && part.shade)
  const lamp = shaded ? sun(toLight) : undefined
  const lit = lamp && covers(bodies, { camera: lamp, tolerance: tolerance * 4 })
  const depth = amount ? fade(camera, { ...sphere(parts), amount }) : undefined

  function draw(part: Body | Wire, index: number): Mark {
    const scale = part.weight ?? 1
    positive(scale, "weight")
    const strokes = new Map<Line, number[][]>()
    function put(
      line: Line,
      step: number,
      [ax, ay]: Point3,
      [bx, by]: Point3,
      [from, to]: Interval,
    ) {
      let steps = strokes.get(line)
      if (!steps) strokes.set(line, (steps = []))
      const list = (steps[step] ??= [])
      list.push(
        ax + (bx - ax) * from,
        ay + (by - ay) * from,
        ax + (bx - ax) * to,
        ay + (by - ay) * to,
      )
    }
    function ink(line: Line, p: Point3, q: Point3, interval: Interval) {
      if (!depth) put(line, 0, p, q, interval)
      else
        depth.steps([p[2], q[2]], {
          from: interval[0],
          to: interval[1],
          each: (step, from, to) => put(line, step, p, q, [from, to]),
        })
    }
    function emit(line: Line, { a, b }: Stroke, { turned = false } = {}) {
      const ca = camera.clearance(a),
        cb = camera.clearance(b)
      if (ca <= 0 && cb <= 0) return
      const p = camera.see(ca <= 0 ? mix(a, b, (ca / (ca - cb)) * 1.0001) : a),
        q = camera.see(cb <= 0 ? mix(a, b, (ca / (ca - cb)) * 0.9999) : b)
      const length = Math.hypot(q[0] - p[0], q[1] - p[1])
      // A line seen end on is a point, which round caps would turn into a dot.
      if (length < 0.01) return
      if (turned) {
        ink("hidden", p, q, [0, 1])
        return
      }
      const behind = eye.hidden(p, q)
      const gap = speck / length
      const seen = outside(behind, gap)
      for (const interval of seen) ink(line, p, q, interval)
      if (!part.hidden) return
      let at = 0
      for (const [from, to] of seen) {
        if (from > at) ink("hidden", p, q, [at, from])
        at = to
      }
      if (at < 1) ink("hidden", p, q, [at, 1])
    }

    if ("wires" in part)
      for (const wire of part.wires) {
        if (!wire.flat().every(Number.isFinite)) throw new RangeError("Expected finite coordinates")
        for (let i = 1; i < wire.length; i++) emit("wire", { a: wire[i - 1]!, b: wire[i]! })
      }
    else {
      const { solid, shade = false, pitch = 5, edges = true, phantom = false } = part
      positive(pitch, "pitch")
      const { points, faces, closed } = solid
      const front = faces.map(
        ({ normal, loops }) => dot(normal, camera.toEye(points[loops[0]![0]!]!)) > 0,
      )
      if (edges) {
        for (const { ends, faces: sides, crease } of solid.edges) {
          if (!crease) continue
          const stroke = { a: points[ends[0]]!, b: points[ends[1]]! }
          const near = sides.some((f) => front[f]!),
            far = sides.some((f) => !front[f]!)
          if (closed && !near) {
            if (part.hidden) emit("hidden", stroke, { turned: true })
            continue
          }
          emit(
            phantom
              ? "phantom"
              : sides.some((f) => faces[f]!.section && front[f]!)
                ? "section"
                : far || sides.length === 1
                  ? "outline"
                  : "crease",
            stroke,
          )
        }
        for (const face of faces)
          if (face.curved)
            for (const stroke of silhouette(solid, { face, camera, tolerance }))
              emit(phantom ? "phantom" : "outline", stroke)
      }
      const style = part.hatch ?? "line"
      const form = shade && style === "contour" ? grain({ solid, pitch }) : undefined
      faces.forEach((face, f) => {
        if (phantom || (closed && !front[f])) return
        if (face.section) {
          const [u, v] = span(face.normal)
          hatch(solid, face, {
            across: unit(index % 2 ? minus(u, v) : add(u, v)),
            pitch,
            value: () => 0,
            draw: (stroke) => emit("hatch", stroke),
          })
        } else if (shade) {
          const flip = !closed && !front[f] ? -1 : 1
          const value = (normal: Point3) => dot(normal, toLight) * flip
          // Every line shows in shadow, so a cast shadow reads darker than shade.
          const rows =
            (limit: (row: number) => number) =>
            ({ a, b, from, to, row }: Row) => {
              const dark = below(from, to, shade === "cast" ? 0 : limit(row))
              if (dark[0]?.[0] === 0 && dark[0][1] === 1) {
                emit("hatch", { a, b })
                return
              }
              // Shadows shorter than a fifth of the spacing read as specks.
              const least = Math.min(0.9, pitch / 5 / Math.hypot(...minus(b, a)))
              const shadow = lit!
                .hidden(lamp!.see(a), lamp!.see(b))
                .filter(([p, q]) => q - p > least)
              let at = -1
              for (const [p, q] of [...dark, ...shadow].toSorted((m, n) => m[0] - n[0])) {
                const start = Math.max(at, p)
                if (q > start) emit("hatch", { a: mix(a, b, start), b: mix(a, b, q) })
                at = Math.max(at, q)
              }
            }
          // Every second line stops where light still grazes the surface.
          const alternate = rows((row) => tones[row % 2 ? 1 : 0])
          if (style === "dot") speckle(solid, { face, f, flip, pitch, shade })
          else if (!form || !contour(solid, face, { grain: form, pitch, value, draw: alternate }))
            hatch(solid, face, { across: slant, pitch, value, draw: alternate })
          if (style === "cross")
            hatch(solid, face, { across: across(face), pitch, value, draw: rows(() => tones[1]) })
        }
      })
    }

    /** Dots that thicken with shade, and fill in completely under a cast shadow. */
    function speckle(
      solid: Solid,
      {
        face,
        f,
        flip,
        pitch,
        shade,
      }: { face: Face; f: number; flip: number; pitch: number; shade: true | "cast" },
    ) {
      stipple(solid, face, {
        spacing: pitch / 2,
        seed: f,
        value: (normal) => dot(normal, toLight) * flip,
        draw({ at, value, rank }) {
          if (camera.clearance(at) <= 0) return
          const dense =
            shade === "cast"
              ? value < 0
                ? 1
                : 0
              : Math.max(0, Math.min(1, 1 - value / tones[0])) * 0.75
          if (rank >= dense) {
            const [x, y, w] = lamp!.see(at)
            if (!lit!.hidden([x, y, w], [x + 0.01, y, w]).length) return
          }
          const p = camera.see(at)
          if (eye.hidden(p, [p[0] + 0.01, p[1], p[2]]).length) return
          ink("dot", p, p, [0, 0])
        },
      })
    }

    const { tone, attrs } = part
    return group(
      order.flatMap((line) => {
        const steps = strokes.get(line)
        if (!steps) return []
        const { weight, opacity, dash }: { weight: number; opacity?: number; dash?: string } =
          lines[line]
        const dashes = line === "wire" && "wires" in part && part.dashed ? "3 5" : dash
        return steps.flatMap((segments, step) => {
          const d =
            line === "dot"
              ? spots(segments)
              : trace(segments, { least: line === "hatch" ? 2 : speck })
          if (!d) return []
          const lighter = depth ? depth.opacity(step) : 1
          const thinner = depth ? depth.weight(step) : 1
          return [
            drawn(d, {
              // Firefox only accepts a product here when it carries a unit.
              "stroke-width":
                "calc(var(--fig-weight, 1) * " + round(weight * scale * thinner) + "px)",
              ...((opacity !== undefined || lighter < 1) && {
                opacity: round((opacity ?? 1) * lighter),
              }),
              ...(dashes && { "stroke-dasharray": dashes }),
            }),
          ]
        })
      }),
      { ...(tone && { tone }), ...attrs },
    )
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
      return !eye.hidden([x, y, w], [x + 0.01, y, w]).length
    },
  }
}

/** Of the two directions that cross slant, the one that meets its lines on a face more squarely. */
function across(face: Face): Point3 {
  const first = cross(face.normal, slant)
  const square = (other: Point3) => {
    const second = cross(face.normal, other)
    return Math.hypot(...cross(first, second)) / (Math.hypot(...second) || 1)
  }
  return square(crossing[0]) >= square(crossing[1]) ? crossing[0] : crossing[1]
}

/** Round caps turn a path that stays in place into a dot. */
function spots(points: readonly number[]): string {
  let d = ""
  for (let i = 0; i < points.length; i += 4)
    d += "M" + short(points[i]!) + " " + short(points[i + 1]!) + "h0"
  return d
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
