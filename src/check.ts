import { measure } from "./frame.ts"
import type { Point } from "./geometry.ts"
import type { Mark, ViewBox } from "./svg.ts"

/** A label a reader cannot read whole. `at` is the middle of its box. */
export type Problem =
  /** The label reaches past the viewBox. */
  | { kind: "outside"; label: string; at: Point }
  /** A line runs through the label. */
  | { kind: "crossed"; label: string; at: Point }
  /** The label and a later one share space. */
  | { kind: "overlap"; label: string; at: Point; other: string }

// Units a label's box gives up on each side, so a line or another label may touch it.
const slack = 1

function unit(from: Point, to: Point): Point {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1
  return [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
}

/** Move each corner of a box in along both of its edges. */
function inset(corners: readonly Point[]): Point[] {
  return corners.map((corner, i) => {
    const next = unit(corner, corners[(i + 1) % corners.length]!)
    const last = unit(corner, corners[(i + corners.length - 1) % corners.length]!)
    return [corner[0] + slack * (next[0] + last[0]), corner[1] + slack * (next[1] + last[1])]
  })
}

/** The span a shape covers along a direction. */
function span(points: readonly Point[], [x, y]: Point): [low: number, high: number] {
  let low = Infinity
  let high = -Infinity
  for (const point of points) {
    const along = point[0] * x + point[1] * y
    low = Math.min(low, along)
    high = Math.max(high, along)
  }
  return [low, high]
}

type Extent = [left: number, top: number, right: number, bottom: number]
function extent(points: readonly Point[]): Extent {
  const [left, right] = span(points, [1, 0])
  const [top, bottom] = span(points, [0, 1])
  return [left, top, right, bottom]
}

/** The direction of each side of a box, or of a line. */
function sides(shape: readonly Point[]): Point[] {
  return shape.length === 2
    ? [unit(shape[0]!, shape[1]!)]
    : shape.map((corner, i) => unit(corner, shape[(i + 1) % shape.length]!))
}

/** Whether a box and a line or another box share space: no side of either keeps them apart. */
function meets(box: readonly Point[], other: readonly Point[]): boolean {
  return [...sides(box), ...sides(other)].every(([x, y]) => {
    if (!x && !y) return true
    const across: Point = [-y, x]
    const [low, high] = span(box, across)
    const [least, most] = span(other, across)
    return low < most && least < high
  })
}

/**
 * List the labels of a drawing that cannot be read whole: one that reaches past the viewBox, one a
 * line runs through, and two that share space. A label is a box judged from its font size and
 * length, inset one unit on each side. Tests use stroke centerlines, including guides and hatching,
 * regardless of opacity. Marks under a clip path or with display="none" are left out.
 */
export function check(marks: readonly Mark[], { viewBox }: { viewBox?: ViewBox } = {}): Problem[] {
  const labels: { text: string; box: Point[]; at: Point; extent: Extent }[] = []
  const lines: { points: readonly Point[]; extent: Extent }[] = []
  measure(marks, (found) => {
    if (found.kind === "line") lines.push({ points: found.points, extent: extent(found.points) })
    if (found.kind !== "label") return
    const box = inset(found.points)
    const [left, top, right, bottom] = extent(found.points)
    const at: Point = [Math.round((left + right) * 50) / 100, Math.round((top + bottom) * 50) / 100]
    labels.push({ text: found.text, box, at, extent: extent(box) })
  })
  const problems: Problem[] = []
  labels.forEach(({ text: label, box, at, extent: [left, top, right, bottom] }, index) => {
    if (viewBox) {
      const [x, y, width, height] = viewBox
      if (left < x || top < y || right > x + width || bottom > y + height)
        problems.push({ kind: "outside", label, at })
    }
    const near = (other: Extent) =>
      other[0] < right && other[2] > left && other[1] < bottom && other[3] > top
    const crossed = lines.some(
      (line) =>
        near(line.extent) &&
        line.points.some((point, i) => i > 0 && meets(box, [line.points[i - 1]!, point])),
    )
    if (crossed) problems.push({ kind: "crossed", label, at })
    for (const other of labels.slice(index + 1))
      if (near(other.extent) && meets(box, other.box))
        problems.push({ kind: "overlap", label, at, other: other.text })
  })
  return problems
}
