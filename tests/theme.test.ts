import { expect, it } from "vitest"

import * as fig from "../src/index.ts"
import * as themes from "../src/themes.ts"

const drawing = fig.drawing({ viewBox: [0, 0, 180, 120], label: "Reading" }, [
  fig.path("M0 10 H70", { tone: "accent", "stroke-width": 3 }),
  fig.text("Hi", { at: [40, 45], attrs: { tone: "muted" } }),
])
it.each(Object.entries(themes))("includes the %s palette in standalone SVG", (_, theme) => {
  const output = fig.toSvg(drawing, { theme })
  expect(output).toContain("--fig-paper:" + theme.paper)
  expect(output).toContain("--fig-accent:" + theme.accent)
  expect(output).toContain('color="var(--fig-muted, #767676)"')
  expect(output).not.toContain(" tone=")
  expect(fig.toSvg(drawing)).not.toContain("--fig-ink:")
})

it("keeps the paper background when callers add inline styles", () => {
  const panel = fig.drawing(
    {
      viewBox: [0, 0, 180, 120],
      label: "Reading",
      attrs: { style: "display:block" },
      theme: { paper: "ivory" },
    },
    [],
  )
  expect(fig.toSvg(panel)).toContain(
    'style="background:var(--fig-paper, transparent);display:block;--fig-paper:ivory"',
  )
})
