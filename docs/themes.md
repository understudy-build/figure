# Themes and SVG export

Themes control color, typography, line weight, and label halos through `--fig-*` CSS custom properties on `<svg>`.

## Apply a preset

Import presets individually from `@understudy-build/figure/themes`.

```tsx
import * as Fig from "@understudy-build/figure/react"
import { paper } from "@understudy-build/figure/themes"

const signal = { accent: "#ba3b18", weight: 1.5 } satisfies Fig.Theme

export function Echo() {
  return (
    <Fig.ThemeProvider theme={paper}>
      <Fig.Figure theme={signal} viewBox={[0, 0, 360, 120]} label="Echo after 32 ms">
        <Fig.Guide from={[24, 90]} to={[336, 90]} />
        <Fig.Path d="M24 90H70L82 26L94 90H336" tone="muted" />
        <Fig.Path d="M170 90H230L242 58L254 90H336" tone="accent" />
        <Fig.Leader at={[242, 58]} to={[282, 28]} label="32 ms" />
      </Fig.Figure>
    </Fig.ThemeProvider>
  )
}
```

`Fig.ThemeProvider` adds no wrapper DOM element; nested providers inherit omitted fields from their parent. Inside a figure, `tone` (`"ink"`, `"muted"`, or `"accent"`) sets `currentColor`. An explicit `stroke` (for lines) or `fill` (for solid points and text) overrides the tone for that property, and `tone="ink"` resets back to the primary color inside a colored group. For any color beyond the three tones, pass `attrs: { color: "#b3261e" }`: marks paint with `currentColor`, so it recolors an arrow's line and head, or a leader's line, dot and label, together, whereas `stroke` on a leader reaches only its line and `fill` neither its dot nor its label.

| Preset      | Background    | Ink      | Accent   | Also changes                         |
| ----------- | ------------- | -------- | -------- | ------------------------------------ |
| `paper`     | Warm gray     | Charcoal | Violet   |                                      |
| `ink`       | Near black    | Ivory    | Lavender |                                      |
| `blueprint` | Prussian blue | White    | Yellow   | Line weight `1.2`                    |
| `graphite`  | Off-white     | Gray     | Black    | Line weight `0.85`, Georgia at 14 px |
| `technical` | White         | Black    | Red      | Arial, halo `4`                      |
| `terminal`  | Dark green    | Green    | Lime     | Line weight `1.25`                   |

Every preset sets all nine fields, with the system monospace font at 13 px, line weight `1` and halo `5` unless the last column says otherwise.

## Inherit site styles

Set `--fig-*` custom properties on any ancestor for site-wide defaults without a provider or stylesheet import.

```css
article {
  --fig-paper: #faf8f3;
  --fig-ink: #23201e;
  --fig-accent: #6441bc;
  --fig-font: "JetBrains Mono", monospace;
}

@media (prefers-color-scheme: dark) {
  article {
    --fig-paper: #181817;
    --fig-ink: #f2f1e9;
    --fig-accent: #b8a2ff;
  }
}
```

Theme values resolve from lowest to highest precedence:

1. Built-in fallbacks (table below)
2. Ancestor `--fig-*` CSS custom properties
3. Nearest `ThemeProvider` (nested providers merge parent to child)
4. `theme` passed to `fig.drawing` (when rendering a portable `Mark`)
5. Local `theme` prop on `Fig.Figure` or `fig.toSvg`

| Theme field | CSS property      | Default without a preset                                  |
| ----------- | ----------------- | --------------------------------------------------------- |
| `paper`     | `--fig-paper`     | Transparent background; white open points and label halos |
| `ink`       | `--fig-ink`       | Inherited `currentColor`                                  |
| `muted`     | `--fig-muted`     | `#767676`                                                 |
| `accent`    | `--fig-accent`    | `#6948bc`                                                 |
| `guide`     | `--fig-guide`     | `0.3` opacity                                             |
| `weight`    | `--fig-weight`    | `1` drawing unit                                          |
| `font`      | `--fig-font`      | `monospace`                                               |
| `fontSize`  | `--fig-font-size` | `13` (number) in `Theme`, `13px` in CSS                   |
| `halo`      | `--fig-halo`      | `5` drawing units                                         |

## Export an SVG

A file on its own has no page CSS, and only browsers read custom properties. `fig.toSvg` writes every theme value it knows in place of its `var(--fig-*)`, so a full preset leaves plain colors, widths and fonts that resvg, librsvg (`sharp`, `rsvg-convert`), Inkscape and Quick Look draw as a browser does.

```ts
import * as fig from "@understudy-build/figure"
import { blueprint } from "@understudy-build/figure/themes"

const ruler = fig.drawing({ viewBox: [0, 0, 320, 50], label: "30 intervals" }, [
  fig.path("M10 12H310", { tone: "accent" }),
  fig.scale({ kind: "linear", from: [10, 12], length: 300, steps: 30 }),
])

const svg = fig.toSvg(ruler, { theme: blueprint })
// <svg fill="none" color="#f0f5ff" stroke-width="1.2" … viewBox="0 0 320 50" …>
//   <rect x="0" y="0" width="100%" height="100%" fill="#123468" stroke="none"></rect>
//   <path color="#ffda79" d="M10 12H310" stroke="currentColor"></path>…
```

| A page gets                                               | The file gets                                                                                             |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `color="var(--fig-accent, #6948bc)"`                      | `color="#ffda79"`                                                                                         |
| `stroke-width="calc(var(--fig-weight, 1) * 0.6px)"` in 3D | `stroke-width="0.72"`                                                                                     |
| `style="background:var(--fig-paper, transparent)"`        | `style="background:#123468"` and a `<rect>` in the same color, since only browsers paint a CSS background |

`toSvg` knows a value when its own `theme`, the `theme` of `fig.drawing`, or a `--fig-*` declaration in a `style` attribute sets it. Any other value stays `var(--fig-*, fallback)` for a page to set: call `toSvg` without a theme to render markup that follows the page's CSS, and pass a full preset for a file. Without a paper color the file has no background.

With or without a theme, `toSvg` repeats `stroke="currentColor"` on a toned line. resvg fixes `currentColor` where a paint is set, so the `color` a tone adds further down would not reach the line.

Fonts still depend on what the reading device has installed. `fig.toSvg` applies the export theme only for that call; the same `Mark` can be exported or rendered again under a different theme.
