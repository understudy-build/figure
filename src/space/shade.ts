import type { Point3 } from "../geometry.ts"
import type { Camera } from "./camera.ts"
import { contour } from "./contour.ts"
import type { Covers } from "./cover.ts"
import { hatch, type Row } from "./hatch.ts"
import type { Pen } from "./pen.ts"
import type { Face, Solid } from "./solid.ts"
import { stipple } from "./stipple.ts"
import { cross, dot, minus, mix, norm, unit } from "./vector.ts"

/** How shade is drawn: slanted lines, lines crossed in the darkest tone, dots, or lines that follow the form. */
export type Hatch = "line" | "cross" | "dot" | "contour"

// Slanted to every axis, so planar faces and turned ones both catch it.
const slant = unit([1, 0.42, 0.74])
// Two directions square to slant. Each face crosses with whichever meets its lines more squarely.
const crossing = [unit([-0.42, 1, 0]), unit(cross(slant, [-0.42, 1, 0]))] as const
// Every second line stops where light still grazes the surface, which makes three tones.
const tones = [0.62, 0.28] as const

/** Of the two directions that cross slant, the one that meets its lines on a face more squarely. */
function across(face: Face): Point3 {
  const first = cross(face.normal, slant)
  const square = (other: Point3) => {
    const second = cross(face.normal, other)
    return norm(cross(first, second)) / (norm(second) || 1)
  }
  return square(crossing[0]) >= square(crossing[1]) ? crossing[0] : crossing[1]
}

/** Light on a scene, and what stands in its way. */
export type Lamp = { readonly sun: Camera; readonly lit: Covers; readonly light: Point3 }

/** Shade the faces of a solid where they turn from the light and wherever a shadow falls on them. */
export function shader(
  solid: Solid,
  {
    cast,
    style = "line",
    pitch,
    lamp: { sun, lit, light },
    camera,
    eye,
    pen,
  }: {
    /** Draw only the shadow. */
    cast: boolean
    style: Hatch | undefined
    pitch: number
    lamp: Lamp
    camera: Camera
    eye: Covers
    pen: Pen
  },
): (face: Face, options: { seed: number; flip: 1 | -1 }) => void {
  const form = style === "contour" ? contour(solid, { pitch }) : undefined
  const ray = sun.write(lit.line),
    look = camera.write(eye.line)

  /**
   * Draw each row where its value is under the limit for even or odd rows. Every line shows in
   * shadow, so a cast shadow reads darker than shade.
   */
  function line(rows: readonly Row[], [even, odd]: readonly [number, number]) {
    const { spans } = lit
    for (const { a, b, from, to, row } of rows) {
      const limit = cast ? 0 : row % 2 ? odd : even
      if (from < limit && to < limit) {
        pen.draw("hatch", [a, b])
        continue
      }
      // The dark stretch. It is empty when neither end is dark.
      const turn = from < limit || to < limit ? (limit - from) / (to - from) : 0
      const dark = from < limit ? 0 : turn,
        clear = from < limit ? turn : to < limit ? 1 : 0
      ray(a, 0)
      ray(b, 3)
      const n = lit.search()
      // Shadows shorter than a fifth of the spacing read as specks.
      const least = Math.min(0.9, pitch / 5 / norm(minus(b, a)))
      let reach = 0,
        waiting = clear > dark
      // Take the dark stretch in turn among the shadows, which are sorted.
      for (let i = 0; i < n || waiting;) {
        let start = dark,
          end = clear
        if (i < n && (!waiting || spans[i * 2]! < dark)) {
          start = spans[i * 2]!
          end = spans[i * 2 + 1]!
          i++
          if (end - start <= least) continue
        } else waiting = false
        start = Math.max(reach, start)
        if (end <= start) continue
        pen.draw("hatch", [mix(a, b, start), mix(a, b, end)])
        reach = end
      }
    }
  }

  return (face, { seed, flip }) => {
    const value = (normal: Point3) => dot(normal, light) * flip
    if (style !== "dot") {
      line(form?.(face, value) ?? hatch(solid, face, { across: slant, pitch, value }), tones)
      if (style === "cross")
        line(hatch(solid, face, { across: across(face), pitch, value }), [tones[1], tones[1]])
      return
    }
    // Dots thicken with shade, and fill in completely under a cast shadow.
    for (const [at, tone, rank] of stipple(solid, face, {
      pitch: pitch / 2,
      seed,
      value,
    })) {
      if (camera.clearance(at) <= 0) continue
      const dense = cast ? (tone < 0 ? 1 : 0) : Math.max(0, Math.min(1, 1 - tone / tones[0])) * 0.75
      if (rank >= dense) {
        ray(at, 0)
        if (!lit.blocks()) continue
      }
      look(at, 0)
      if (eye.blocks()) continue
      pen.dot()
    }
  }
}
