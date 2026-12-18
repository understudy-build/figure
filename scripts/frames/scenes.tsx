import { toSvg } from "@understudy-build/figure"
import { Figure } from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"
import { renderToStaticMarkup } from "react-dom/server"

import type { Film } from "../../stories/animation/player"

export function study({
  Scene,
  size,
  title,
}: Required<Pick<Extract<Film, { orbit: true }>, "size" | "Scene" | "title">>) {
  return (progress: number) =>
    renderToStaticMarkup(
      <Figure viewBox={[0, 0, ...size]} label={title}>
        <Scene progress={progress} turn={{ azimuth: 0, elevation: 0 }} />
      </Figure>,
    )
}

const styles = {
  edges: {},
  shade: { shade: true },
  dots: { shade: true, hatch: "dot" },
} as const

export function grid({
  shape,
  width,
  mode,
}: {
  shape: "boxes" | "pins"
  width: number
  mode: keyof typeof styles
}) {
  const solid =
    shape === "boxes"
      ? space.box([18, 18, 30])
      : space.lathe(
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
  const parts = Array.from({ length: width ** 2 }, (_, i) => ({
    solid: space.place(solid, { at: [(i % width) * 24, Math.floor(i / width) * 24, 0] }),
    ...styles[mode],
  }))
  return (progress: number) => {
    const camera = space.camera({ azimuth: 0.4 + progress })
    return toSvg(space.view(camera, parts).mark)
  }
}
