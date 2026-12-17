import { positive, type Point3 } from "../geometry.ts"
import { path } from "../marks.ts"
import { group, type Attributes, type Mark } from "../svg.ts"
import type { Tone } from "../theme.ts"
import { sun, type Camera } from "./camera.ts"
import { covers, type Interval } from "./cover.ts"
import type { Face, Solid } from "./solid.ts"
import { trace } from "./trace.ts"
import { add, cross, dot, minus, mix, span, times, unit } from "./vector.ts"

type Style = {
  tone?: Tone
  /** Also draw what other parts cover, as dashed lines. */
  hidden?: boolean
  attrs?: Attributes
}
export type Body = Style & {
  solid: Solid
  /** Hatch the side away from the light and any shadow that falls here, or only the shadow. */
  shade?: boolean | "cast"
  /** Distance between hatch lines, in model units. */
  pitch?: number
  /** Set to false to keep only hatching. */
  edges?: boolean
  /** Draw dash-dot outlines that cover nothing, for context such as a housing. */
  phantom?: boolean
}
export type Wire = Style & {
  wires: readonly (readonly Point3[])[]
  dashed?: boolean
}
export type Part = Body | Wire

export type View = {
  readonly mark: Mark
  /** Whether a point is in front of every face, for callouts that follow a part. */
  readonly sees: (point: Point3) => boolean
}

const lines = {
  hatch: { weight: 0.45, opacity: 0.75 },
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
  "hidden",
  "phantom",
  "crease",
  "wire",
  "outline",
  "section",
]

// Slanted to every axis, so planar faces and turned ones both catch it.
const slant = unit([1, 0.42, 0.74])
// Every second line stops where light still grazes the surface, which makes three tones.
const tones = [0.62, 0.28] as const

// Pixels under which a line, or a gap in one, is left out.
const speck = 0.35

type Stroke = { a: Point3; b: Point3 }

const pointed = (normal: Point3) => dot(normal, normal) < 0.5

/** Slice a face by evenly spaced planes. Value is interpolated to the ends of every slice. */
function hatch(
  { points }: Solid,
  face: Face,
  {
    across,
    pitch,
    value,
    draw,
  }: {
    across: Point3
    pitch: number
    value: (normal: Point3) => number
    draw: (stroke: Stroke & { from: number; to: number; row: number }) => void
  },
) {
  const along = cross(face.normal, across)
  if (Math.hypot(...along) < 1e-6) return
  type Corner = { at: Point3; height: number; value: number }
  const loops = face.loops.map((loop, l) =>
    loop.map((index, i): Corner => {
      const at = points[index]!
      return {
        at,
        height: dot(at, across) / pitch,
        value: value(pointed(face.corners[l]![i]!) ? face.normal : face.corners[l]![i]!),
      }
    }),
  )
  let low = Infinity,
    high = -Infinity
  for (const loop of loops)
    for (const { height } of loop) {
      low = Math.min(low, height)
      high = Math.max(high, height)
    }
  for (let row = Math.ceil(low); row < high; row++) {
    const hits: { at: Point3; value: number; order: number }[] = []
    for (const loop of loops) {
      let a = loop.at(-1)!
      for (const b of loop) {
        if (a.height > row !== b.height > row) {
          const t = (row - a.height) / (b.height - a.height)
          const at = mix(a.at, b.at, t)
          hits.push({ at, value: a.value + (b.value - a.value) * t, order: dot(at, along) })
        }
        a = b
      }
    }
    hits.sort((p, q) => p.order - q.order)
    for (let i = 0; i + 1 < hits.length; i += 2) {
      const a = hits[i]!,
        b = hits[i + 1]!
      draw({ a: a.at, b: b.at, from: a.value, to: b.value, row })
    }
  }
}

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

/** The parts of 0 to 1 outside sorted intervals, ignoring slivers too small to see. */
function outside(intervals: readonly Interval[], gap: number): Interval[] {
  if (!intervals.length) return [[0, 1]]
  const out: Interval[] = []
  let at = 0
  const keep = (from: number, to: number) => {
    // Drop short lines before closing short gaps, or a short hidden line would reappear.
    if (to - from <= gap) return
    const last = out.at(-1)
    if (last && from - last[1] < gap) last[1] = to
    else out.push([from, to])
  }
  for (const [from, to] of intervals) {
    keep(at, from)
    at = Math.max(at, to)
  }
  keep(at, 1)
  return out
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
  }: { light?: Point3 } = {},
): View {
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

  function draw(part: Part, index: number): Mark {
    const strokes = new Map<Line, number[]>()
    function ink(line: Line, [ax, ay]: Point3, [bx, by]: Point3, [from, to]: Interval) {
      let list = strokes.get(line)
      if (!list) strokes.set(line, (list = []))
      list.push(
        ax + (bx - ax) * from,
        ay + (by - ay) * from,
        ax + (bx - ax) * to,
        ay + (by - ay) * to,
      )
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
          hatch(solid, face, {
            across: slant,
            pitch,
            value: (normal) => dot(normal, toLight) * flip,
            draw({ a, b, from, to, row }) {
              const dark =
                shade === "cast" ? below(from, to, 0) : below(from, to, tones[row % 2 ? 1 : 0])
              // Every line shows in shadow, so a cast shadow reads darker than shade.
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
            },
          })
        }
      })
    }

    const { tone, attrs } = part
    return group(
      order.flatMap((line) => {
        const segments = strokes.get(line)
        if (!segments) return []
        const { weight, opacity, dash }: { weight: number; opacity?: number; dash?: string } =
          lines[line]
        const dashes = line === "wire" && "wires" in part && part.dashed ? "3 5" : dash
        const d = trace(segments, { least: line === "hatch" ? 2 : speck })
        if (!d) return []
        return [
          path(d, {
            // Firefox only accepts a product here when it carries a unit.
            "stroke-width": "calc(var(--fig-weight, 1) * " + weight + "px)",
            ...(opacity !== undefined && { opacity }),
            ...(dashes && { "stroke-dasharray": dashes }),
          }),
        ]
      }),
      { ...(tone && { tone }), ...attrs },
    )
  }
  return {
    mark: group(parts.map(draw)),
    sees(point) {
      if (camera.clearance(point) <= 0) return false
      const [x, y, w] = camera.see(point)
      return !eye.hidden([x, y, w], [x + 0.01, y, w]).length
    },
  }
}
