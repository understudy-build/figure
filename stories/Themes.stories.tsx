import type { Meta, StoryObj } from "@storybook/html-vite"
import * as fig from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"
import {
  paper,
  ink,
  blueprint,
  graphite,
  technical,
  terminal,
} from "@understudy-build/figure/themes"
import { useState } from "react"
import { createRoot } from "react-dom/client"
import { useEffect, useGlobals, useMemo } from "storybook/preview-api"

export default { title: "Themes" } satisfies Meta

const themes = { paper, ink, blueprint, graphite, technical, terminal }
const palettes = ["paper", "ink", "blueprint", "graphite", "technical", "terminal"] as const
const center: fig.Point = [213, 182]
const rim = (degrees: number, radius: number) =>
  fig.polar(center, { angle: (degrees * fig.turn) / 360 - fig.turn / 4, radius })

function instrument(angle: number) {
  const tip = rim(angle, 122)
  const reading = String(angle).padStart(3, "0") + "°"
  return fig.drawing({ viewBox: [0, 0, 760, 364], label: "Bearing " + reading }, [
    fig.guide([0, 182], { to: [760, 182], dashed: true }),
    fig.guide([213, 0], { to: [213, 364], dashed: true }),
    ...[82, 105, 144, 148].map((r) =>
      fig.element("circle", {
        attrs: { cx: center[0], cy: center[1], r, tone: r === 148 ? "ink" : "muted" },
      }),
    ),
    fig.scale({ kind: "radial", center, radius: 124, steps: 180, major: 5 }),
    ...Array.from({ length: 12 }, (_, i) => fig.text(String(i * 30), { at: rim(i * 30, 94) })),
    ...Array.from({ length: 8 }, (_, i) => fig.guide(rim(i * 45, 15), { to: rim(i * 45, 80) })),
    fig.group(
      [
        fig.path(
          "M" +
            rim(angle - 90, 6) +
            "L" +
            tip +
            "L" +
            rim(angle + 90, 6) +
            "L" +
            rim(angle + 180, 41) +
            "Z",
          { fill: "currentColor" },
        ),
        fig.point(center, { open: true, radius: 11 }),
        fig.point(center, { radius: 4 }),
      ],
      { tone: "accent" },
    ),
    fig.leader(rim(52, 147), { to: [437, 51], label: "Bearing" }),
    fig.text(reading, {
      at: [547, 123],
      attrs: { "font-size": 72, "letter-spacing": -3, tone: "accent" },
    }),
    fig.path("M446 247H692"),
    fig.scale({ kind: "linear", from: [446, 247], length: 246, steps: 60, major: 5 }),
    fig.dimension([446, 247], { to: [692, 247], offset: 61, label: "360°" }),
    fig.point([446 + (angle / 360) * 246, 247], { radius: 5, attrs: { tone: "accent" } }),
    fig.text("0°", { at: [446, 223], attrs: { tone: "muted" } }),
    fig.text("180°", { at: [569, 223], attrs: { tone: "muted" } }),
    fig.text("360°", { at: [692, 223], attrs: { tone: "muted" } }),
  ])
}

function Comparison() {
  const [name, choose] = useState<(typeof palettes)[number]>("paper")
  const [angle, turn] = useState(54)
  const selected = themes[name]
  const drawing = instrument(angle)
  return (
    <article className="comparison">
      <header>
        <h1>Drawing themes</h1>
        <a
          href={
            "data:image/svg+xml;charset=utf-8," +
            encodeURIComponent(fig.toSvg(drawing, { theme: selected }))
          }
          download={"bearing-" + name + ".svg"}
        >
          Save SVG ↓
        </a>
      </header>
      <div className="palettes" role="group" aria-label="Palette">
        {palettes.map((key) => {
          const theme = themes[key]
          return (
            <button
              key={key}
              aria-pressed={key === name}
              onClick={() => choose(key)}
              style={{ color: theme.ink, background: theme.paper, fontFamily: theme.font }}
            >
              <span style={{ background: theme.accent }} />
              {key}
            </button>
          )
        })}
      </div>
      <Fig.ThemeProvider theme={selected}>
        <figure>
          <Fig.Figure drawing={drawing} />
          <label className="adjust">
            Bearing
            <input
              type="range"
              min="0"
              max="359"
              value={angle}
              onChange={(event) => turn(event.currentTarget.valueAsNumber)}
            />
            <output>{angle}°</output>
          </label>
        </figure>
      </Fig.ThemeProvider>
      <footer>
        <span>fig. 07</span>
        <p>
          Change the palette while keeping the bearing fixed. The SVG file includes the selected
          colors, type and line weights.
        </p>
      </footer>
    </article>
  )
}

export const ComparisonSheet: StoryObj = {
  name: "Compare palettes",
  render: () => {
    const [globals] = useGlobals()
    const main = useMemo(() => document.createElement("main"), [])
    main.dataset["material"] = globals["material"]
    useEffect(() => {
      const root = createRoot(main)
      root.render(<Comparison />)
      return () => root.unmount()
    }, [main])
    return main
  },
}
