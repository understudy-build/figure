import * as Fig from "@understudy-build/figure/react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"

import * as fig from "../src/index.ts"

it("scopes nested overrides to their own figures without adding a DOM wrapper", () => {
  const drawing = fig.drawing(
    { label: "Sample", viewBox: [0, 0, 48, 48], theme: { weight: 2, accent: "green" } },
    [fig.point([12, 12])],
  )
  const html = renderToStaticMarkup(
    <Fig.ThemeProvider theme={{ paper: "white", accent: "red", weight: 1 }}>
      <Fig.ThemeProvider theme={{ accent: "blue", ink: "black" }}>
        <Fig.Figure label="Nested" viewBox={[0, 0, 48, 48]}>
          <Fig.Point at={[24, 24]} tone="accent" fill="gold" />
        </Fig.Figure>
        <Fig.Figure drawing={drawing} theme={{ weight: 3 }} />
      </Fig.ThemeProvider>
      <Fig.Figure drawing={drawing} />
    </Fig.ThemeProvider>,
  )
  const [nested, local, sibling, tail] = html.split("</svg>")
  expect(nested).toMatch(/^<svg /)
  expect(nested).toContain("--fig-paper:white")
  expect(nested).toContain("--fig-accent:blue")
  expect(nested).toContain('fill="gold"')
  expect(local).toContain("--fig-ink:black")
  expect(local).toContain("--fig-accent:green")
  expect(local).toContain("--fig-weight:3")
  expect(sibling).toContain("--fig-weight:2")
  expect(sibling).not.toContain("--fig-ink:black")
  expect(tail).toBe("")
})

it("lets a composed figure with parts to press replace the image role", () => {
  const html = renderToStaticMarkup(
    <Fig.Figure label="Valve" viewBox={[0, 0, 48, 48]} attrs={{ role: "group" }}>
      <g role="button" tabIndex={0} aria-label="Open" />
    </Fig.Figure>,
  )
  expect(html).toContain('role="group"')
  expect(html).not.toContain('role="img"')
  expect(html).toContain('aria-label="Valve"')
})
