import type { Point } from "./geometry.ts"
import { fontSize, width } from "./marks.ts"
import type { Attributes } from "./svg.ts"

export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number]

/** One piece of a path, from t = 0 to t = 1. */
export type Piece = { at: (t: number) => Point; straight: boolean }

export const identity: Matrix = [1, 0, 0, 1, 0, 0]
export const compose = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix => [
  a * g + c * h,
  b * g + d * h,
  a * i + c * j,
  b * i + d * j,
  a * k + c * l + e,
  b * k + d * l + f,
]
export const apply = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [
  a * x + c * y + e,
  b * x + d * y + f,
]

export function finite(values: readonly number[], what: string): readonly number[] {
  if (!values.every(Number.isFinite)) throw new RangeError("Expected finite numbers in " + what)
  return values
}

const radians = (degrees: number) => (degrees * Math.PI) / 180
/** Each SVG transform function, from its numbers. */
const transforms: Record<string, (n: readonly number[]) => Matrix> = {
  matrix(n) {
    const [a, b, c, d, e, f] = n
    if (n.length !== 6) throw new TypeError("Expected six numbers in matrix()")
    return [a!, b!, c!, d!, e!, f!]
  },
  translate: ([x = 0, y = 0]) => [1, 0, 0, 1, x, y],
  scale: ([x = 1, y = x]) => [x, 0, 0, y, 0, 0],
  rotate([angle = 0, x = 0, y = 0]) {
    const c = Math.cos(radians(angle)),
      s = Math.sin(radians(angle))
    return [c, s, -s, c, x - c * x + s * y, y - s * x - c * y]
  },
  skewX: ([angle = 0]) => [1, 0, Math.tan(radians(angle)), 1, 0, 0],
  skewY: ([angle = 0]) => [1, Math.tan(radians(angle)), 0, 1, 0, 0],
}

export function transform(value: string): Matrix {
  const calls = /\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)\s*,?/gy
  if (value.replace(calls, "").trim())
    throw new TypeError("Cannot read the transform " + JSON.stringify(value))
  let matrix = identity
  for (const [, name, list] of value.matchAll(calls))
    matrix = compose(
      matrix,
      transforms[name!]!(
        finite(
          list!
            .split(/[\s,]+/)
            .filter(Boolean)
            .map(Number),
          "a transform",
        ),
      ),
    )
  return matrix
}

export const straight = (a: Point, b: Point): Piece => ({
  straight: true,
  at: (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
})
const cubic = ([x0, y0]: Point, [x1, y1]: Point, [x2, y2]: Point, [x3, y3]: Point): Piece => ({
  straight: false,
  at(t) {
    const s = 1 - t
    const a = s * s * s,
      b = 3 * s * s * t,
      c = 3 * s * t * t,
      d = t * t * t
    return [a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3]
  },
})
const quadratic = (p: Point, q: Point, r: Point): Piece =>
  cubic(
    p,
    [p[0] + ((q[0] - p[0]) * 2) / 3, p[1] + ((q[1] - p[1]) * 2) / 3],
    [r[0] + ((q[0] - r[0]) * 2) / 3, r[1] + ((q[1] - r[1]) * 2) / 3],
    r,
  )
export const ellipse = (
  [cx, cy]: Point,
  {
    rx,
    ry,
    tilt,
    from,
    sweep,
  }: { rx: number; ry: number; tilt: number; from: number; sweep: number },
): Piece => {
  const c = Math.cos(tilt),
    s = Math.sin(tilt)
  return {
    straight: false,
    at(t) {
      const angle = from + sweep * t
      const x = rx * Math.cos(angle),
        y = ry * Math.sin(angle)
      return [cx + c * x - s * y, cy + s * x + c * y]
    },
  }
}

const angle = (ax: number, ay: number, bx: number, by: number) =>
  Math.atan2(ax * by - ay * bx, ax * bx + ay * by)

/** The endpoint form of an SVG arc, as the SVG specification converts it to a center. */
function arc(
  from: Point,
  to: Point,
  {
    rx,
    ry,
    tilt,
    large,
    sweep,
  }: { rx: number; ry: number; tilt: number; large: boolean; sweep: boolean },
): Piece | undefined {
  if (from[0] === to[0] && from[1] === to[1]) return undefined
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  if (!rx || !ry) return straight(from, to)
  const c = Math.cos(radians(tilt)),
    s = Math.sin(radians(tilt))
  const hx = (from[0] - to[0]) / 2,
    hy = (from[1] - to[1]) / 2
  const x = c * hx + s * hy,
    y = -s * hx + c * hy
  const excess = (x * x) / (rx * rx) + (y * y) / (ry * ry)
  if (excess > 1) {
    rx *= Math.sqrt(excess)
    ry *= Math.sqrt(excess)
  }
  const num = rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x
  const den = rx * rx * y * y + ry * ry * x * x
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den))
  const ux = (k * rx * y) / ry,
    uy = (-k * ry * x) / rx
  const center: Point = [
    c * ux - s * uy + (from[0] + to[0]) / 2,
    s * ux + c * uy + (from[1] + to[1]) / 2,
  ]
  const start = angle(1, 0, (x - ux) / rx, (y - uy) / ry)
  let turn = angle((x - ux) / rx, (y - uy) / ry, (-x - ux) / rx, (-y - uy) / ry)
  if (!sweep && turn > 0) turn -= 2 * Math.PI
  if (sweep && turn < 0) turn += 2 * Math.PI
  return ellipse(center, { rx, ry, tilt: radians(tilt), from: start, sweep: turn })
}

/** Read SVG path data into subpaths: M L H V C S Q T A Z, absolute and relative. */
export function outlines(d: string): Piece[][] {
  const list: Piece[][] = []
  let i = 0
  const read = (pattern: RegExp) => {
    pattern.lastIndex = i
    const found = pattern.exec(d)
    if (found) i = pattern.lastIndex
    return found?.[1]
  }
  const fail = () => new TypeError("Cannot read path data at " + JSON.stringify(d.slice(i, i + 16)))
  const number = () => {
    const found = read(/[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/y)
    if (found === undefined) throw fail()
    return finite([Number(found)], "path data")[0]!
  }
  const flag = () => {
    const found = read(/[\s,]*([01])/y)
    if (found === undefined) throw fail()
    return found === "1"
  }
  let command = "",
    current: Point = [0, 0],
    start: Point = [0, 0]
  // The control point a smooth curve reflects, kept only right after a curve of its kind.
  let cubicControl: Point | undefined, quadraticControl: Point | undefined
  let outline: Piece[] | undefined
  const draw = (piece: Piece | undefined, end: Point) => {
    if (piece) {
      if (!outline) list.push((outline = []))
      outline.push(piece)
    }
    current = end
  }
  for (;;) {
    const letter = read(/[\s,]*([MmLlHhVvCcSsQqTtAaZz])/y)
    if (letter) command = letter
    else if (/^[\s,]*$/.test(d.slice(i))) break
    else if (!command || command === "Z" || command === "z") throw fail()
    else if (command === "M") command = "L"
    else if (command === "m") command = "l"
    const [bx, by] = command === command.toLowerCase() ? current : [0, 0]
    const point = (): Point => [bx + number(), by + number()]
    const was = { cubicControl, quadraticControl }
    cubicControl = quadraticControl = undefined
    switch (command.toUpperCase()) {
      case "M":
        start = current = point()
        outline = undefined
        break
      case "L": {
        const end = point()
        draw(straight(current, end), end)
        break
      }
      case "H": {
        const end: Point = [bx + number(), current[1]]
        draw(straight(current, end), end)
        break
      }
      case "V": {
        const end: Point = [current[0], by + number()]
        draw(straight(current, end), end)
        break
      }
      case "C":
      case "S": {
        const first: Point =
          command.toUpperCase() === "C"
            ? point()
            : was.cubicControl
              ? [2 * current[0] - was.cubicControl[0], 2 * current[1] - was.cubicControl[1]]
              : current
        const second = point(),
          end = point()
        draw(cubic(current, first, second, end), end)
        cubicControl = second
        break
      }
      case "Q":
      case "T": {
        const control: Point =
          command.toUpperCase() === "Q"
            ? point()
            : was.quadraticControl
              ? [2 * current[0] - was.quadraticControl[0], 2 * current[1] - was.quadraticControl[1]]
              : current
        const end = point()
        draw(quadratic(current, control, end), end)
        quadraticControl = control
        break
      }
      case "A": {
        const rx = number(),
          ry = number(),
          tilt = number(),
          large = flag(),
          sweep = flag()
        const end = point()
        draw(arc(current, end, { rx, ry, tilt, large, sweep }), end)
        break
      }
      default:
        if (current[0] !== start[0] || current[1] !== start[1])
          draw(straight(current, start), start)
        outline = undefined
    }
  }
  return list
}

/** Font size in units, from a number or the last length in a CSS value. */
export function size(value: string | number): number {
  if (typeof value === "number") return value
  const found = /(\d*\.?\d+)(?:px)?[\s)]*$/.exec(value)
  return found ? Number(found[1]) : 13
}

/** What a mark inherits from the groups around it. */
export type Scope = {
  matrix: Matrix
  fill: boolean
  stroke: boolean
  /** Stroke width, in the units of the mark. */
  weight: number
  size: number
  anchor: string
  baseline: string
}

/** What a mark inherits with nothing around it but a drawing. */
export const root: Scope = {
  matrix: identity,
  fill: false,
  stroke: true,
  weight: 1,
  size: fontSize,
  anchor: "start",
  baseline: "auto",
}

export function enter(scope: Scope, attrs: Attributes): Scope {
  const paint = (name: string, inherited: boolean) =>
    attrs[name] === undefined ? inherited : String(attrs[name]).trim() !== "none"
  return {
    matrix:
      attrs["transform"] === undefined
        ? scope.matrix
        : compose(scope.matrix, transform(String(attrs["transform"]))),
    fill: paint("fill", scope.fill),
    stroke: paint("stroke", scope.stroke),
    weight: attrs["stroke-width"] === undefined ? scope.weight : size(attrs["stroke-width"]),
    size: attrs["font-size"] === undefined ? scope.size : size(attrs["font-size"]),
    anchor: String(attrs["text-anchor"] ?? scope.anchor),
    baseline: String(attrs["dominant-baseline"] ?? scope.baseline),
  }
}

/** The corners of a label's box before its transform, judged from its font size and length. */
export function corners(value: string, attrs: Attributes, scope: Scope): Point[] {
  const [x, y] = finite([Number(attrs["x"] ?? 0), Number(attrs["y"] ?? 0)], "a label")
  const across = width(value, scope.size)
  const x0 = x! - (scope.anchor === "middle" ? across / 2 : scope.anchor === "end" ? across : 0)
  const y0 = y! - scope.size * (scope.baseline === "central" ? 0.5 : 0.8)
  return [
    [x0, y0],
    [x0 + across, y0],
    [x0 + across, y0 + scope.size],
    [x0, y0 + scope.size],
  ]
}
