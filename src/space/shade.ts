import type { Point3 } from "../geometry.ts"
import type { Lens } from "./camera.ts"
import { contour, type Grain } from "./contour.ts"
import type { Covers } from "./cover.ts"
import { hatch, Rows } from "./hatch.ts"
import type { Pen } from "./pen.ts"
import type { Face, Solid } from "./solid.ts"
import { Dots, stipple } from "./stipple.ts"
import { cross, dot, unit } from "./vector.ts"

/** How shade is drawn: slanted lines, lines crossed in the darkest tone, dots, or lines that follow the form. */
export type Hatch = "line" | "cross" | "dot" | "contour"

// Slanted to every axis, so planar faces and turned ones both catch it.
const slant = unit([1, 0.42, 0.74])
// Two directions square to slant. Each face crosses with whichever meets its lines more squarely.
const crossing = [unit([-0.42, 1, 0]), unit(cross(slant, [-0.42, 1, 0]))] as const
// Every second line stops where light still grazes the surface, which makes three tones.
const tones = [0.62, 0.28] as const
const unlit = [0, 0] as const

/** Of the two directions that cross slant, the one that meets its lines on a face more squarely. */
function across(face: Face): Point3 {
  const first = cross(face.normal, slant)
  const square = (other: Point3) => {
    const second = cross(face.normal, other)
    return Math.hypot(...cross(first, second)) / (Math.hypot(...second) || 1)
  }
  return square(crossing[0]) >= square(crossing[1]) ? crossing[0] : crossing[1]
}

/** Light on a scene, and what stands in its way. */
export type Lamp = { readonly lens: Lens; readonly lit: Covers; readonly toLight: Point3 }

// Working memory for the face being shaded.
const rows = new Rows(),
  dots = new Dots()

/** Hatch where a section opens a solid. */
export function section(
  solid: Solid,
  { face, across: direction, pitch, pen }: { face: Face; across: Point3; pitch: number; pen: Pen },
): void {
  rows.count = 0
  hatch(solid, face, { across: direction, pitch, value: () => 0, rows })
  for (let r = 0; r < rows.count; r++) {
    pen.ends.set(rows.data.subarray(r * Rows.stride, r * Rows.stride + 6))
    pen.model("hatch")
  }
}

/** Shade one face where it turns from the light and wherever a shadow falls on it. */
export function shade(
  solid: Solid,
  {
    face,
    seed,
    flip,
    cast,
    style,
    grain,
    pitch,
    lamp,
    lens,
    eye,
    pen,
  }: {
    face: Face
    seed: number
    /** The side of a sheet the eye sees, 1 or -1. */
    flip: 1 | -1
    /** Draw only the shadow. */
    cast: boolean
    style: Hatch
    grain: Grain | undefined
    pitch: number
    lamp: Lamp
    lens: Lens
    eye: Covers
    pen: Pen
  },
): void {
  const value = (normal: Point3) => dot(normal, lamp.toLight) * flip
  if (style === "dot") {
    dots.count = 0
    stipple(solid, face, { spacing: pitch / 2, seed, value, dots })
    speckle({ cast, lamp, lens, eye, pen })
    return
  }
  rows.count = 0
  if (!grain || !contour(solid, face, { grain, pitch, value, rows }))
    hatch(solid, face, { across: slant, pitch, value, rows })
  line({ pitch, limits: cast ? unlit : tones, lamp, pen })
  if (style !== "cross") return
  rows.count = 0
  hatch(solid, face, { across: across(face), pitch, value, rows })
  line({ pitch, limits: cast ? unlit : [tones[1], tones[1]], lamp, pen })
}

/**
 * Draw each row where its value is under the limit for even or odd rows. Every line shows in
 * shadow, so a cast shadow reads darker than shade.
 */
function line({
  pitch,
  limits,
  lamp: { lens, lit },
  pen,
}: {
  pitch: number
  limits: readonly [even: number, odd: number]
  lamp: Lamp
  pen: Pen
}) {
  const { data, count } = rows,
    { ends } = pen
  for (let r = 0; r < count; r++) {
    const at = r * Rows.stride
    const from = data[at + 6]!,
      to = data[at + 7]!,
      limit = limits[data[at + 8]! % 2 ? 1 : 0]
    if (from < limit && to < limit) {
      for (let i = 0; i < 6; i++) ends[i] = data[at + i]!
      pen.model("hatch")
      continue
    }
    // The dark stretch. It is empty when neither end is dark.
    const turn = from < limit || to < limit ? (limit - from) / (to - from) : 0
    const dark = from < limit ? 0 : turn,
      light = from < limit ? turn : to < limit ? 1 : 0
    lens.see(data, { at, to: lit.line, count: 2 })
    const n = lit.search()
    if (!n && light <= dark) continue
    const { spans } = lit
    const dx = data[at + 3]! - data[at]!,
      dy = data[at + 4]! - data[at + 1]!,
      dz = data[at + 5]! - data[at + 2]!
    // Shadows shorter than a fifth of the spacing read as specks.
    const least = Math.min(0.9, pitch / 5 / Math.sqrt(dx * dx + dy * dy + dz * dz))
    let reach = 0,
      waiting = light > dark
    // Take the dark stretch in turn among the shadows, which are sorted.
    for (let i = 0; i < n || waiting;) {
      let start = dark,
        end = light
      if (i < n && (!waiting || spans[i * 2]! < dark)) {
        start = spans[i * 2]!
        end = spans[i * 2 + 1]!
        i++
        if (end - start <= least) continue
      } else waiting = false
      start = Math.max(reach, start)
      if (end <= start) continue
      for (let k = 0; k < 3; k++) {
        const a = data[at + k]!,
          d = data[at + k + 3]! - a
        ends[k] = a + d * start
        ends[k + 3] = a + d * end
      }
      pen.model("hatch")
      reach = end
    }
  }
}

/** Dots that thicken with shade, and fill in completely under a cast shadow. */
function speckle({
  cast,
  lamp,
  lens,
  eye,
  pen,
}: {
  cast: boolean
  lamp: Lamp
  lens: Lens
  eye: Covers
  pen: Pen
}) {
  const { data, count } = dots
  const { line: spot } = lamp.lit
  for (let i = 0; i < count; i++) {
    const at = i * Dots.stride
    if (lens.clearance(data, at) <= 0) continue
    const value = data[at + 3]!
    const dense = cast ? (value < 0 ? 1 : 0) : Math.max(0, Math.min(1, 1 - value / tones[0])) * 0.75
    if (data[at + 4]! >= dense) {
      lamp.lens.see(data, { at, to: spot })
      if (!lamp.lit.blocks(spot[0]!, spot[1]!, spot[2]!)) continue
    }
    lens.see(data, { at, to: eye.line })
    if (eye.blocks(eye.line[0]!, eye.line[1]!, eye.line[2]!)) continue
    eye.line.copyWithin(3, 0, 3)
    pen.dot()
  }
}
