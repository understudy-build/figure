import type { Point, Point3 } from "../geometry.ts"
import { stroke as drawn } from "../marks.ts"
import {
  apply,
  corners,
  ellipse,
  enter,
  outlines,
  root,
  straight,
  type Matrix,
  type Piece,
  type Scope,
} from "../outline.ts"
import { element, group, type Attributes, type Mark, type Renderer } from "../svg.ts"
import type { Tone } from "../theme.ts"
import { expose, visiblePath, over, type Scene } from "./expose.ts"
import { pose, type Pose } from "./solid.ts"
import { short } from "./trace.ts"
import { mix } from "./vector.ts"

/** A part that draws itself, so a view without one leaves this module out of the bundle. */
export type Surface = { readonly draw: (scene: Scene) => Mark }

type Draw = (scope: Scope) => Mark[]
type Spot = { at: Point3; seen: Point3 | undefined }

// Pixels a drawn chord may stray from the true curve.
const flatness = 0.05
// Pixels under which a line, or a gap in one, is left out.
const speck = 0.35
// Part of a label's box that has to be in view, so rounding never hides a whole label.
const whole = 0.999

const fine = (value: number) => Math.round(value * 1e5) / 1e5

function rest(attrs: Attributes, keep: readonly string[] = []): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  for (const [key, value] of Object.entries(attrs))
    if (keep.includes(key) || !/^(d|x|y|x1|y1|x2|y2|cx|cy|r|transform)$/.test(key)) out[key] = value
  return out
}

/**
 * Put flat marks on the plane z = 0 of a pose, as a part for `view`. A unit of the marks is a unit
 * of the model, and their y axis points down the plane's y, so they read the right way round from
 * the side z points to. Lines and curves are projected as geometry with strokes at the weight the
 * marks ask for. Fills keep exactly the part no solid covers. A label shows only while all of its
 * box is in view, judged from its font size and length, and reads left to right from either side.
 */
export function surface(
  marks: readonly Mark[],
  { tone, attrs, ...where }: Pose & { tone?: Tone; attrs?: Attributes } = {},
): Surface {
  return {
    draw: (scene) =>
      group(project(marks, { ...scene, placed: pose(where) }), { ...(tone && { tone }), ...attrs }),
  }
}

function project(
  marks: readonly Mark[],
  { placed, ...scene }: Scene & { placed: (point: Point3) => Point3 },
): Mark[] {
  const { camera, eye } = scene
  const lift = ([x, y]: Point): Point3 => placed([x, -y, 0])
  const sample = (local: Point): Spot => {
    const at = lift(local)
    return { at, seen: camera.clearance(at) > 0 ? camera.see(at) : undefined }
  }

  /** Points along a piece, close enough on the page that chords read as the curve. */
  function refine(piece: Piece, matrix: Matrix, out: Spot[]) {
    const step = (t0: number, a: Spot, t1: number, b: Spot, depth: number) => {
      if (!piece.straight) {
        const t = (t0 + t1) / 2
        const m = sample(apply(matrix, piece.at(t)))
        const split =
          depth < 3 ||
          (depth < 12 &&
            (a.seen && m.seen && b.seen
              ? Math.hypot(
                  m.seen[0] - (a.seen[0] + b.seen[0]) / 2,
                  m.seen[1] - (a.seen[1] + b.seen[1]) / 2,
                ) > flatness
              : Boolean(a.seen || m.seen || b.seen)))
        if (split) {
          step(t0, a, t, m, depth + 1)
          step(t, m, t1, b, depth + 1)
          return
        }
      }
      out.push(b)
    }
    step(0, out.at(-1)!, 1, sample(apply(matrix, piece.at(1))), 0)
  }
  function spots(outline: readonly Piece[], matrix: Matrix): Spot[] {
    const out = [sample(apply(matrix, outline[0]!.at(0)))]
    for (const piece of outline) refine(piece, matrix, out)
    return out
  }

  function stroke(lines: readonly Spot[][]): string {
    let d = ""
    let run: number[] = []
    const flush = () => {
      let length = 0
      for (let i = 2; i < run.length; i += 2)
        length += Math.hypot(run[i]! - run[i - 2]!, run[i + 1]! - run[i - 1]!)
      if (length >= 0.01) {
        d += "M" + short(run[0]!) + " " + short(run[1]!)
        for (let i = 2; i < run.length; i += 2) d += "L" + short(run[i]!) + " " + short(run[i + 1]!)
      }
      run = []
    }
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1]!,
          b = line[i]!
        if (!a.seen && !b.seen) {
          flush()
          continue
        }
        const ca = camera.clearance(a.at),
          cb = camera.clearance(b.at)
        const p = a.seen ?? camera.see(mix(a.at, b.at, (ca / (ca - cb)) * 1.0001)),
          q = b.seen ?? camera.see(mix(a.at, b.at, (ca / (ca - cb)) * 0.9999))
        const length = Math.hypot(q[0] - p[0], q[1] - p[1])
        if (length < 1e-9) continue
        eye.line.set(p)
        eye.line.set(q, 3)
        const parts = eye.show(speck / length),
          { spans } = eye
        if (!parts) flush()
        for (let k = 0; k < parts; k++) {
          const from = spans[k * 2]!,
            to = spans[k * 2 + 1]!
          if (from > 0 || !a.seen || !run.length) {
            flush()
            run.push(p[0] + (q[0] - p[0]) * from, p[1] + (q[1] - p[1]) * from)
          }
          run.push(p[0] + (q[0] - p[0]) * to, p[1] + (q[1] - p[1]) * to)
          if (to < 1 || !b.seen) flush()
        }
      }
      flush()
    }
    return d
  }

  function shape(pieces: readonly Piece[][], scope: Scope, attrs: Attributes): Mark[] {
    const lines = pieces.map((outline) => spots(outline, scope.matrix))
    const own = rest(attrs)
    const out: Mark[] = []
    if (scope.fill) {
      const d = visiblePath(
        lines.map((line) => line.map(({ at }) => at)),
        { ...scene, evenodd: attrs["fill-rule"] === "evenodd" },
      )
      if (d) out.push(drawn(d, scope.stroke ? { ...own, stroke: "none" } : own))
    }
    if (scope.stroke) {
      const d = stroke(lines)
      if (d) out.push(drawn(d, scope.fill ? { ...own, fill: "none" } : own))
    }
    return out
  }

  function label(value: string, scope: Scope, attrs: Attributes): Mark[] {
    const anchor: Point = [Number(attrs["x"] ?? 0), Number(attrs["y"] ?? 0)]
    const map = (local: Point) => apply(scope.matrix, local)
    const lifted = corners(value, attrs, scope).map((corner) => lift(map(corner)))
    if (lifted.some((corner) => camera.clearance(corner) <= 0)) return []
    const box = lifted.map(camera.see)
    const covers = over([box], scene)
    if (!covers) return []
    if (covers.length) {
      const { area, seen } = expose([box], { evenodd: false, covers })
      if (seen < area * whole) return []
    }
    // The projection near the anchor, as an affine map. Exact without perspective.
    const h = scope.size / 8
    const page = (dx: number, dy: number) => {
      const [x, y] = camera.see(lift(map([anchor[0] + dx, anchor[1] + dy])))
      return [x, y] as const
    }
    const [px, py] = page(0, 0)
    const [rx, ry] = page(h, 0),
      [lx, ly] = page(-h, 0),
      [dx, dy] = page(0, h),
      [ux, uy] = page(0, -h)
    // Seen from behind, a label turns about its anchor and keeps reading left to right. Its
    // anchor swaps ends, so it covers the same box on the page.
    const side = (rx - lx) * (dy - uy) - (ry - ly) * (dx - ux) < 0 ? -1 : 1
    const a = fine((side * (rx - lx)) / 2 / h),
      b = fine((side * (ry - ly)) / 2 / h),
      c = fine((dx - ux) / 2 / h),
      d = fine((dy - uy) / 2 / h)
    const e = px - a * anchor[0] - c * anchor[1],
      f = py - b * anchor[0] - d * anchor[1]
    const swap = { start: "end", end: "start" }[scope.anchor]
    return [
      element("text", {
        attrs: {
          ...rest(attrs, ["x", "y"]),
          ...(side < 0 && swap && { "text-anchor": swap }),
          transform: "matrix(" + [a, b, c, d, short(e), short(f)].join(" ") + ")",
        },
        children: value,
      }),
    ]
  }

  const read: Renderer<Draw> = (tag, { attrs, children }) => {
    for (const name of ["clip-path", "mask"])
      if (attrs[name] !== undefined)
        throw new TypeError("Cannot draw " + name + " on a surface, found on <" + tag + ">")
    const number = (name: string) => Number(attrs[name] ?? 0)
    if (tag === "g") {
      if (typeof children === "string") throw new TypeError("Expected marks in a group")
      return (scope) => {
        const inner = enter(scope, attrs)
        return [
          group(
            children.flatMap((child) => child(inner)),
            rest(attrs),
          ),
        ]
      }
    }
    if (tag === "text") {
      if (typeof children !== "string")
        throw new TypeError("A label on a surface takes plain text, not other tags")
      return (scope) => label(children, enter(scope, attrs), attrs)
    }
    const outline =
      tag === "path"
        ? () => outlines(String(attrs["d"] ?? ""))
        : tag === "line"
          ? () => [[straight([number("x1"), number("y1")], [number("x2"), number("y2")])]]
          : tag === "circle"
            ? () => {
                const r = number("r")
                if (!(r > 0)) return []
                const [cx, cy] = [number("cx"), number("cy")]
                return [[ellipse([cx, cy], { rx: r, ry: r, tilt: 0, from: 0, sweep: 2 * Math.PI })]]
              }
            : undefined
    if (!outline) throw new TypeError("Cannot draw <" + tag + "> on a surface")
    const shapes = outline()
    return (scope) => shape(shapes, enter(scope, attrs), attrs)
  }

  return marks.flatMap((mark) => mark(read)(root))
}
