import type { Point } from "./geometry.ts"
import {
  apply,
  corners,
  ellipse,
  enter,
  outlines,
  root,
  type Piece,
  type Scope,
} from "./outline.ts"
import type { Attributes, Mark, Renderer, ViewBox } from "./svg.ts"

type Box = [left: number, top: number, right: number, bottom: number]
/** What a tag draws, as points on the page. */
export type Found =
  /** A stroked run of points. The stroke reaches `pad` past them. */
  | { kind: "line"; points: readonly Point[]; pad: number }
  /** A filled shape, or what a clip path leaves in view of anything. */
  | { kind: "area"; points: readonly Point[] }
  /** The four corners of a label's box. A halo reaches `pad` past them. */
  | { kind: "label"; points: readonly Point[]; pad: number; text: string }
type Reach = (found: Found) => void
/** A tag waits for its scope: a renderer reaches the children before the group around them. */
type Measure = (scope: Scope, reach: Reach) => void

// Points along a curved piece. A circle strays a thousandth of its radius from them.
const steps = 64
const nothing: Measure = () => {}

function along(piece: Piece): Point[] {
  if (piece.straight) return [piece.at(1)]
  return Array.from({ length: steps }, (_, i) => piece.at((i + 1) / steps))
}

const rectangle = ([x, y]: Point, [across, down]: Point): Point[] => [
  [x, y],
  [x + across, y],
  [x + across, y + down],
  [x, y + down],
]

const closed = (line: Point[]): Point[] => (line.length ? line.concat([line[0]!]) : line)

/** The lines a tag draws, before its transform. Undefined for a tag that draws no shape. */
function lines(tag: string, attrs: Attributes): Point[][] | undefined {
  const number = (name: string) => Number(attrs[name] ?? 0)
  switch (tag) {
    case "path":
      return outlines(String(attrs["d"] ?? "")).map((outline) =>
        [outline[0]!.at(0)].concat(outline.flatMap(along)),
      )
    case "line":
      return [
        [
          [number("x1"), number("y1")],
          [number("x2"), number("y2")],
        ],
      ]
    case "circle":
    case "ellipse": {
      const rx = number(tag === "circle" ? "r" : "rx")
      const ry = number(tag === "circle" ? "r" : "ry")
      if (!(rx > 0 && ry > 0)) return []
      const center: Point = [number("cx"), number("cy")]
      return [along(ellipse(center, { rx, ry, tilt: 0, from: 0, sweep: 2 * Math.PI }))]
    }
    case "rect": {
      const [x, y, across, down] = [number("x"), number("y"), number("width"), number("height")]
      return across > 0 && down > 0 ? [closed(rectangle([x, y], [across, down]))] : []
    }
    case "polyline":
    case "polygon": {
      const values = String(attrs["points"] ?? "")
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number)
      const line: Point[] = []
      for (let i = 1; i < values.length; i += 2) line.push([values[i - 1]!, values[i]!])
      return [tag === "polygon" ? closed(line) : line]
    }
    default:
      return undefined
  }
}

function grow(box: Box): Reach {
  return (found) => {
    const pad = found.kind === "area" ? 0 : found.pad
    for (const [x, y] of found.points) {
      box[0] = Math.min(box[0], x - pad)
      box[1] = Math.min(box[1], y - pad)
      box[2] = Math.max(box[2], x + pad)
      box[3] = Math.max(box[3], y + pad)
    }
  }
}

const empty = (): Box => [Infinity, Infinity, -Infinity, -Infinity]

/** Report what marks draw, tag by tag in document order. */
export function measure(marks: readonly Mark[], into: Reach): void {
  const clips = new Map<string, readonly Measure[]>()
  const read: Renderer<Measure> = (tag, { attrs, children }) => {
    if (tag === "clipPath") {
      if (typeof children !== "string") clips.set(String(attrs["id"]), children)
      return nothing
    }
    if (attrs["display"] === "none") return nothing
    const clip = /^url\(#(.+)\)$/.exec(String(attrs["clip-path"] ?? ""))?.[1]
    /** Keep what a tag reaches to the part its clip path leaves in view. */
    const within = (scope: Scope, reach: Reach): Reach => {
      const shapes = clip === undefined ? undefined : clips.get(clip)
      if (!shapes) return reach
      const shown = empty()
      for (const shape of shapes) shape({ ...scope, fill: true, stroke: false }, grow(shown))
      return (found) => {
        const box = empty()
        grow(box)(found)
        const [left, top] = [Math.max(box[0], shown[0]), Math.max(box[1], shown[1])]
        const [right, bottom] = [Math.min(box[2], shown[2]), Math.min(box[3], shown[3])]
        if (left <= right && top <= bottom)
          reach({ kind: "area", points: rectangle([left, top], [right - left, bottom - top]) })
      }
    }
    if (tag === "g" || tag === "a") {
      if (typeof children === "string") return nothing
      return (scope, reach) => {
        const inner = enter(scope, attrs)
        const kept = within(inner, reach)
        for (const child of children) child(inner, kept)
      }
    }
    if (tag === "svg")
      return (scope, reach) => {
        const [x, y] = [Number(attrs["x"] ?? 0), Number(attrs["y"] ?? 0)]
        const [across, down] = [Number(attrs["width"]), Number(attrs["height"])]
        if (!(across > 0 && down > 0))
          throw new TypeError("Cannot frame an <svg> without a width and a height: pass its marks")
        const { matrix } = enter(scope, attrs)
        reach({
          kind: "area",
          points: rectangle([x, y], [across, down]).map((corner) => apply(matrix, corner)),
        })
      }
    if (tag === "text") {
      if (typeof children !== "string" || !children) return nothing
      return (scope, reach) => {
        const own = enter(scope, attrs)
        within(
          own,
          reach,
        )({
          kind: "label",
          points: corners(children, attrs, own).map((corner) => apply(own.matrix, corner)),
          pad: own.stroke ? spread(own) : 0,
          text: children,
        })
      }
    }
    const drawn = lines(tag, attrs)
    if (!drawn) return nothing
    return (scope, reach) => {
      const own = enter(scope, attrs)
      if (!own.fill && !own.stroke) return
      const kept = within(own, reach)
      for (const line of drawn) {
        const points = line.map((point) => apply(own.matrix, point))
        kept(own.stroke ? { kind: "line", points, pad: spread(own) } : { kind: "area", points })
      }
    }
  }
  for (const draw of marks.map((mark) => mark(read))) draw(root, into)
}

/** Half a stroke's width on the page, under the scale of the groups around it. */
function spread({ weight, matrix: [a, b, c, d] }: Scope): number {
  return (weight / 2) * Math.sqrt(Math.abs(a * d - b * c))
}

/**
 * The viewBox that holds marks with a margin around them, on whole units. Lines count with their
 * stroke, and a label with a box judged from its font size and length, exact for a monospace font.
 * To keep one frame through an animation, pass the marks of several of its moments together.
 */
export function frame(marks: readonly Mark[], { margin = 16 }: { margin?: number } = {}): ViewBox {
  if (!(margin >= 0) || margin === Infinity)
    throw new RangeError("margin must be finite and not negative")
  const box = empty()
  measure(marks, grow(box))
  if (box[0] > box[2]) throw new RangeError("Nothing to frame: the marks draw no shape or label")
  if (!box.every(Number.isFinite)) throw new RangeError("Expected finite coordinates in the marks")
  const x = Math.floor(box[0] - margin)
  const y = Math.floor(box[1] - margin)
  return [x, y, Math.ceil(box[2] + margin) - x, Math.ceil(box[3] + margin) - y]
}
