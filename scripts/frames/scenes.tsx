import { toSvg } from "@understudy-build/figure"
import { Figure } from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"
import { renderToStaticMarkup } from "react-dom/server"

import { studies } from "../../stories/studies/catalog"

export const scenes = new Map<string, (progress: number) => string>()

for (const [name, study] of Object.entries(studies)) {
  if (!("orbit" in study && study.orbit)) continue
  const { Scene, size, title } = study
  scenes.set(name, (progress) =>
    renderToStaticMarkup(
      <Figure viewBox={[0, 0, ...size]} label={title}>
        <Scene progress={progress} turn={{ azimuth: 0, elevation: 0 }} />
      </Figure>,
    ),
  )
}

const styles = {
  edges: {},
  shade: { shade: true },
  dots: { shade: true, hatch: "dot" },
} as const

function grid(shape: space.Solid, { name, width }: { name: string; width: number }) {
  const solids = Array.from({ length: width ** 2 }, (_, i) =>
    space.place(shape, { at: [(i % width) * 24, Math.floor(i / width) * 24, 0] }),
  )
  for (const [mode, style] of Object.entries(styles)) {
    const parts = solids.map((solid) => ({ solid, ...style }))
    scenes.set(`${solids.length} ${name} ${mode}`, (progress) => {
      const camera = space.camera({ azimuth: 0.4 + progress })
      return toSvg(space.view(camera, parts).mark)
    })
  }
}

const box = space.box([18, 18, 30])
const pin = space.lathe(
  [
    [0, 0],
    [10, 0],
    [10, 5],
    [6, 8],
    [6, 25],
    [0, 25],
  ],
  { steps: 16 },
)
for (const width of [8, 16]) grid(box, { name: "boxes", width })
for (const width of [3, 6]) grid(pin, { name: "pins", width })
