import type { Meta } from "@storybook/html-vite"

import { Calibration as Dial } from "./animation/Calibration"
import { Construction as Rosette } from "./animation/Construction"
import { Exploded } from "./animation/Exploded"
import { Inspection as Lens } from "./animation/Inspection"
import { Orbit as Instrument } from "./animation/orbit/Orbit"
import { film, scene } from "./animation/player"
import { Projection as Knot } from "./animation/Projection"
import { Sequence as Harmonics } from "./animation/Sequence"
import { Signal } from "./animation/Signal"

export default { title: "Animation" } satisfies Meta

export const Construction = film({
  number: "08",
  title: "Compass construction",
  seconds: 8,
  chapters: [
    ["Radius", 0],
    ["Six circles", 0.26],
    ["Petals", 0.69],
  ],
  caption:
    "Keep the compass at one radius. Each intersection gives the next center, and six pairs of arcs enclose the petals.",
  Scene: Rosette,
})

export const Calibration = film({
  number: "09",
  title: "Dial calibration",
  seconds: 6,
  chapters: [
    ["Setpoint", 0],
    ["Response", 0.27],
    ["Settling", 0.55],
  ],
  caption:
    "The needle overshoots its 72° target, then settles. The trace records the same angle over six seconds.",
  Scene: Dial,
})
export const SignalDelay = film({
  number: "10",
  title: "Signal delay",
  seconds: 7,
  chapters: [
    ["Input", 0],
    ["Separation", 0.37],
    ["Return", 0.68],
  ],
  caption:
    "The dashed input stays fixed. The output moves in time, taking its samples, peak and measurement with it.",
  Scene: Signal,
})

export const ExplodedView = film({
  number: "11",
  title: "Optical assembly",
  seconds: 7,
  chapters: [
    ["Assembled", 0],
    ["Separate", 0.35],
    ["Open iris", 0.68],
  ],
  caption:
    "Four plates share one optical axis. Pull them apart to see the iris open above the filter and sensor.",
  Scene: Exploded,
})
export const Inspection = film({
  number: "12",
  title: "Curve inspection",
  seconds: 8,
  chapters: [
    ["Approach", 0],
    ["Inflection", 0.43],
    ["Exit", 0.72],
  ],
  caption:
    "The lens follows a cubic Bézier curve. Compare the tangent in violet with the eight straight segments that approximate the curve.",
  Scene: Lens,
})

export const Projection = film({
  number: "13",
  title: "Trefoil projection",
  seconds: 10,
  chapters: [
    ["Plan", 0],
    ["Tilt", 0.31],
    ["Return", 0.64],
  ],
  caption:
    "Orbit a tubular trefoil. The fixed views on the right show the same strand in plan and elevation. Follow the violet band through the crossings.",
  Scene: Knot,
})
export const Sequence = film({
  number: "14",
  title: "Fourier synthesis",
  seconds: 12,
  chapters: [
    ["Fundamental", 0],
    ["Third", 0.25],
    ["Fifth + seventh", 0.51],
  ],
  caption:
    "Add odd harmonics to a sine wave. Each new circle rotates faster at a smaller radius, bringing the sum closer to the dashed square wave.",
  Scene: Harmonics,
})

export const Orbit = scene(Instrument)
