import * as Fig from "@understudy-build/figure/react"
import { useId, useState } from "react"

import { line } from "../animation/drawing"
import { Caption, scrub, useWidth } from "./experiment"
import { clamp, each } from "./parts"
import { cast, offset, remaining, removable, side, total } from "./voxels"

const project = Fig.projection({
  origin: [360, 190],
  x: [10.25, 4.1],
  y: [-10.25, 4.1],
  z: [0, -11.2],
})
const face = (...points: Fig.Point3[]) => line(points.map(project)) + "Z"
const guides = each(33)
  .map(
    (i) =>
      line([project([i, 0, 0]), project([i, 32, 0])]) +
      line([project([0, i, 0]), project([32, i, 0])]),
  )
  .join("")
const edge = offset + side
function wall(axis: 0 | 1, projection: Set<number>) {
  const q = (s: number, z: number) => (axis ? project([0, s, z]) : project([s, 0, z]))
  const cells = Array.from(projection, (cell) => [Math.floor(cell / side), cell % side] as const)
  return (
    <g key={axis}>
      <path
        d={line([q(0, 0), q(32, 0), q(32, 16), q(0, 16)]) + "Z"}
        fill={axis ? "#dedacb" : "#e9e5d8"}
        stroke="#a9a798"
      />
      <path
        d={
          each(33)
            .map((i) => "M" + q(i, 0) + "L" + q(i, 16))
            .join("") +
          each(17)
            .map((i) => "M" + q(0, i) + "L" + q(32, i))
            .join("")
        }
        stroke="#8f8b80"
        strokeWidth=".55"
        opacity=".54"
      />
      <path
        d={cells
          .map(([s, z]) => line([q(s, z), q(s + 1, z), q(s + 1, z + 1), q(s, z + 1)]) + "Z")
          .join("")}
        fill={axis ? "#344951" : "#475e62"}
        stroke="#d7d1b9"
        strokeWidth=".5"
      />
      <path
        d={line([q(offset, 0), q(offset, side), q(edge, side), q(edge, 0)]) + "Z"}
        stroke="#334343"
        strokeWidth=".9"
        fill="none"
        strokeDasharray="3 3"
      />
    </g>
  )
}
const floor = (
  <g>
    <path
      d={face([0, 0, 0], [32, 0, 0], [32, 32, 0], [0, 32, 0])}
      fill="#e7e2d4"
      stroke="#ada599"
    />
    <path d={guides} stroke="#bdb6a4" strokeWidth=".52" />
    <path
      d={face([offset, offset, 0], [edge, offset, 0], [edge, edge, 0], [offset, edge, 0])}
      fill="#423c52"
      opacity=".16"
    />
  </g>
)

function faces([x, y, z]: Fig.Point3, seen: Set<string>) {
  // Only draw the exposed faces. The three bits select a reusable SVG tile.
  return (
    (seen.has([x, y + 1, z].join()) ? 0 : 1) |
    (seen.has([x + 1, y, z].join()) ? 0 : 2) |
    (seen.has([x, y, z + 1].join()) ? 0 : 4)
  )
}

const order = ([x, y, z]: Fig.Point3) => x + y + z
const solid = remaining(0)
const cells = cast(solid, 0).size + cast(solid, 1).size

function Report({ removed }: { removed: number }) {
  return (
    <output>
      {removed ? (
        <>
          <strong>
            {removed} of {total}
          </strong>{" "}
          cubes removed.{" "}
        </>
      ) : (
        "Every possible position is filled. "
      )}
      {removed === removable
        ? `Each layer needs one cube for every cell in its wider shadow. These ${total - removed} cubes reach that minimum.`
        : "Drag across the solid to remove cubes. Each remaining shadow cell needs at least one cube behind it."}
    </output>
  )
}

export function Silhouettes({ poster }: { poster: boolean }) {
  const id = useId()
  const [removed, set] = useState(poster ? Math.round(removable * 0.58) : 0)
  const { ref, narrow } = useWidth()
  const size = narrow ? 20 : 13
  const blocks = remaining(removed).toSorted((a, b) => order(a) - order(b))
  const seen = new Set(blocks.map((c) => c.join()))
  const disk = cast(blocks, 0),
    triangle = cast(blocks, 1)
  const changed = cells - disk.size - triangle.size
  return (
    <figure ref={ref} className="experiment silhouettes">
      <div
        {...scrub((fraction) => set(Math.round(removable * clamp((fraction - 0.125) / 0.75))), {
          disabled: poster,
        })}
      >
        <Fig.Figure
          viewBox={[0, 0, 720, 476]}
          label={
            blocks.length + " cubes. Triangle and disk shadows. " + changed + " changed cells."
          }
        >
          {floor}
          {wall(0, disk)}
          {wall(1, triangle)}
          {(
            [
              [16, 23, 0],
              [30, 23, 0],
              [23, 16, 0],
              [23, 30, 0],
              [23, 23, 15],
            ] as const
          ).map(([x, y, z], i) => (
            <path
              key={i}
              d={"M" + project([x, 0, z]) + "L" + project([x, y, z]) + "L" + project([0, y, z])}
              stroke="#9e6843"
              strokeWidth="1.1"
              opacity=".65"
              fill="none"
              strokeDasharray="4 4"
            />
          ))}
          <g stroke="#3b2b70" strokeWidth=".69" strokeLinejoin="round">
            {blocks.map(([x, y, z]) => {
              const mask = faces([x, y, z], seen)
              if (!mask) return null
              const [left, top] = project([x, y, z])
              return <use key={[x, y, z].join()} href={"#" + id + mask} x={left} y={top} />
            })}
          </g>
          <defs>
            {each(7).map((i) => (
              <g id={id + (i + 1)} key={i}>
                {(i + 1) & 1 ? <path d="M-10.25 4.1L0 8.2V-3L-10.25 -7.1Z" fill="#8061d2" /> : null}
                {(i + 1) & 2 ? <path d="M10.25 4.1L0 8.2V-3L10.25 -7.1Z" fill="#503797" /> : null}
                {(i + 1) & 4 ? (
                  <path d="M0 -11.2L10.25 -7.1L0 -3L-10.25 -7.1Z" fill="#b9a2ff" />
                ) : null}
              </g>
            ))}
          </defs>
          <path
            d={
              face(
                [offset, offset, side],
                [offset, edge, side],
                [edge, edge, side],
                [edge, offset, side],
              ) + line([project([edge, edge, side]), project([edge, edge, 0])])
            }
            stroke="#543696"
            strokeOpacity=".52"
            strokeDasharray="2 4"
            fill="none"
          />
          <Caption at={[26, 38]} size={size} anchor="start" fill="#334950">
            Triangle / {triangle.size} cells
          </Caption>
          <Caption at={[692, 38]} size={size} anchor="end" fill="#334950">
            Disk / {disk.size} cells
          </Caption>
          <path d="M28 56H118L128 100M694 56H602L591 100" fill="none" stroke="#566767" />
          <Caption at={[27, 398]} anchor="start" size={size} fill="#504965">
            Cubes left
          </Caption>
          <Caption at={[27, 433]} anchor="start" size={34} fill="#563ba5" weight={600}>
            {blocks.length}
          </Caption>
          <Caption at={[693, 398]} anchor="end" size={size} fill="#504965">
            Changed cells
          </Caption>
          <Caption at={[693, 433]} anchor="end" size={34} fill="#344951" weight={600}>
            {changed}
          </Caption>
        </Fig.Figure>
      </div>
      {!poster && (
        <>
          <div className="adjust">
            <span>Solid</span>
            <input
              type="range"
              min="0"
              max={removable}
              aria-label="Carve away cubes"
              aria-valuetext={blocks.length + " cubes left"}
              value={removed}
              onChange={(event) => set(event.currentTarget.valueAsNumber)}
            />
            <span>Fewest cubes</span>
          </div>
          <Report removed={removed} />
        </>
      )}
    </figure>
  )
}
