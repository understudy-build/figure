import * as Fig from "@understudy-build/figure/react"
import { animate } from "motion"
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"

import { line } from "../drawing"
import { Cube, Triad } from "./Cube"
import { axes, basis, drag, home, spin, type Tool, type Constraint, type Pose } from "./pose"

type Grab = { pointer: number; start: Fig.Point; pose: Pose; tool: Tool; axis: Constraint }

function point(event: PointerEvent<HTMLDivElement>): Fig.Point {
  const rect = event.currentTarget.getBoundingClientRect()
  return [
    ((event.clientX - rect.left) * 800) / rect.width,
    ((event.clientY - rect.top) * 480) / rect.height,
  ]
}

const arrows: Record<string, Fig.Point> = {
  ArrowLeft: [-10, 0],
  ArrowRight: [10, 0],
  ArrowUp: [0, -10],
  ArrowDown: [0, 10],
}
const constraints = ["Free", ...axes] as const
const tools = ["Rotate", "Move"] as const

function useOrbit() {
  const [pose, setPose] = useState(home)
  const [axis, setAxis] = useState<Constraint>("Free")
  const [tool, setTool] = useState<Tool>("Rotate")
  const [spinning, setSpinning] = useState(false)
  const grab = useRef<Grab | null>(null)
  useLayoutEffect(() => {
    if (!spinning) return
    let active = true
    let last = 0
    const playback = animate(0, Fig.turn, {
      duration: 12,
      repeat: Infinity,
      ease: "linear",
      onUpdate(value) {
        if (!active) return
        const radians = value - last
        last = value
        setPose((current) => spin(current, { axis: axis === "Free" ? "Y" : axis, radians }))
      },
    })
    return () => {
      active = false
      playback.stop()
    }
  }, [spinning, axis])

  function reset() {
    grab.current = null
    setSpinning(false)
    setPose(home)
    setAxis("Free")
    setTool("Rotate")
  }
  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setSpinning(false)
    grab.current = {
      pointer: event.pointerId,
      start: point(event),
      pose,
      tool: event.shiftKey ? "Move" : tool,
      axis,
    }
  }
  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const held = grab.current
    if (!held || held.pointer !== event.pointerId) return
    const [x, y] = point(event)
    setPose(
      drag(held.pose, {
        axis: held.axis,
        tool: held.tool,
        delta: [x - held.start[0], y - held.start[1]],
      }),
    )
  }
  function release(event: PointerEvent<HTMLDivElement>) {
    if (grab.current?.pointer === event.pointerId) grab.current = null
  }
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Home") {
      event.preventDefault()
      reset()
      return
    }
    const delta = arrows[event.key]
    if (!delta) return
    event.preventDefault()
    setSpinning(false)
    setPose(drag(pose, { axis, tool: event.shiftKey ? "Move" : tool, delta }))
  }
  return {
    pose,
    axis,
    setAxis,
    tool,
    setTool,
    spinning,
    setSpinning,
    reset,
    events: {
      onPointerDown: pointerDown,
      onPointerMove: pointerMove,
      onLostPointerCapture: release,
      onPointerUp: release,
      onPointerCancel: release,
      onKeyDown: keyDown,
    },
  }
}

const grid = (
  <>
    <Fig.Guide from={[0, 240]} to={[800, 240]} dashed />
    <Fig.Guide from={[400, 0]} to={[400, 480]} dashed />
    <Fig.Scale kind="linear" from={[40, 0]} length={720} steps={72} major={4} opacity={0.45} />
    <g transform="translate(800 480) rotate(180)">
      <Fig.Scale kind="linear" from={[40, 0]} length={720} steps={72} major={4} opacity={0.45} />
    </g>
    <Fig.Path
      d="M17 22h10m-5 -5v10M773 22h10m-5 -5v10M17 458h10m-5 -5v10M773 458h10m-5 -5v10"
      opacity={0.5}
    />
  </>
)

function AxisLine({ pose, axis }: { pose: Pose; axis: Constraint }) {
  if (axis === "Free") return null
  const [x, y] = basis(pose.rotation)[axis]
  const scale = 900 / Math.max(0.001, Math.hypot(x, y))
  return (
    <Fig.Path
      d={line([
        [-scale * x, -scale * y],
        [scale * x, scale * y],
      ])}
      tone="accent"
      attrs={{ "stroke-dasharray": "7 4 1 4" }}
    />
  )
}

export function Orbit() {
  const { pose, axis, setAxis, tool, setTool, spinning, setSpinning, reset, events } = useOrbit()
  const [x, y] = pose.center
  return (
    <article className="orbit">
      <header>
        <h1>Orientation cube</h1>
        <small>Motion / 15</small>
      </header>
      <figure>
        <div
          className="stage"
          data-tool={tool}
          tabIndex={0}
          role="group"
          aria-label="Cube controls"
          aria-describedby="orbit-help"
          {...events}
        >
          <Fig.Figure
            viewBox={[0, 0, 800, 480]}
            label="3D instrument cube"
            theme={{ accent: "var(--accent)" }}
            attrs={{ style: "background:transparent" }}
          >
            {grid}
            <g transform={`translate(${x} ${y})`}>
              <AxisLine pose={pose} axis={axis} />
              <Cube rotation={pose.rotation} />
            </g>
            <Triad pose={pose} axis={axis} />
          </Fig.Figure>
          <span className="coordinates" style={x > 400 ? { left: "4%" } : { right: "4%" }}>
            Δx {Math.round(x - 400)}　Δy {Math.round(y - 240)}
          </span>
        </div>
        <div className="orbit-bar">
          <div role="group" aria-label="Drag mode">
            {tools.map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={tool === value}
                onClick={() => setTool(value)}
              >
                {value}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Local axis">
            {constraints.map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={axis === value}
                onClick={() => setAxis(value)}
              >
                {value}
              </button>
            ))}
          </div>
          <div>
            <button type="button" aria-pressed={spinning} onClick={() => setSpinning(!spinning)}>
              {spinning ? "Stop" : "Spin"}
            </button>
            <button type="button" onClick={reset}>
              Reset
            </button>
          </div>
        </div>
      </figure>
      <footer>
        <span>fig. 15</span>
        <p id="orbit-help">
          Drag or use the arrow keys. Choose Move or hold Shift to slide the cube. X, Y and Z lock
          the motion to a local axis. Home resets the view.
        </p>
      </footer>
    </article>
  )
}
