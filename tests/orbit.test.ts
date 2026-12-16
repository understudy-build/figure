import { expect, it } from "vitest"

import { axes, basis, drag, home } from "../stories/animation/orbit/pose"

const tilted = drag(home, { axis: "Free", tool: "Rotate", delta: [63, -90] })
it.each(axes)("locking %s keeps the local axis fixed while the other axes turn", (axis) => {
  const before = basis(tilted.rotation)
  const after = basis(drag(tilted, { tool: "Rotate", axis, delta: [160, 0] }).rotation)
  for (const key of axes) {
    const dot = before[key].reduce((sum, v, i) => sum + v * after[key][i]!, 0)
    expect(dot).toBeCloseTo(key === axis ? 1 : 0)
  }
})
it.each(axes)("a large move along %s stops at the boundary without drifting off axis", (axis) => {
  const [x, y] = basis(tilted.rotation)[axis]
  const { center } = drag(tilted, { tool: "Move", axis, delta: [x * 10000, y * 10000] })
  const dx = center[0] - tilted.center[0]
  const dy = center[1] - tilted.center[1]
  expect(dx * y - dy * x).toBeCloseTo(0)
  expect(Math.max(Math.abs(dx) / 228, Math.abs(dy) / 68)).toBeCloseTo(1)
})
