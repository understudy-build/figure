import * as Fig from "@understudy-build/figure/react"
import type { ComponentType } from "react"

/** How far the viewer has turned the camera from where the drawing puts it, in radians. */
export type Turn = { azimuth: number; elevation: number }
export type Film = {
  title: string
  number: string
  caption: string
  seconds: number
  chapters: readonly [name: string, start: number][]
  size?: readonly [width: number, height: number]
  /** The last frame meets the first, so the film repeats until told otherwise. */
  cycle?: boolean
} & (
  | { orbit?: false; Scene: ComponentType<{ progress: number }> }
  | { orbit: true; Scene: ComponentType<{ progress: number; turn: Turn }> }
)

export const still: Turn = { azimuth: 0, elevation: 0 }

/** One moment of a film on its sheet. The player and the film exporter draw the same markup. */
export function Sheet({
  film: { title, size = [800, 440], ...film },
  progress,
  turn = still,
}: {
  film: Film
  progress: number
  turn?: Turn
}) {
  const [width, height] = size
  return (
    <Fig.Figure
      viewBox={[0, 0, width, height]}
      label={title}
      attrs={{ style: "background:transparent" }}
      theme={{ accent: "var(--accent)" }}
    >
      <Fig.Path
        d={[22, width - 22]
          .flatMap((x) => [22, height - 22].map((y) => `M${x - 5} ${y}h10m-5 -5v10`))
          .join("")}
        opacity={0.45}
      />
      {film.orbit ? (
        <film.Scene progress={progress} turn={turn} />
      ) : (
        <film.Scene progress={progress} />
      )}
    </Fig.Figure>
  )
}
