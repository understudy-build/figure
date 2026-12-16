# Theme a drawing

A theme controls color, typography and line weights across drawings. Open [Compare palettes](http://127.0.0.1:6007/?path=/story/themes--comparison-sheet) in a running Storybook. Move the bearing, switch palettes and select **Save SVG**.

## Pick a palette

Import only the presets you use from `@understudy-build/figure/themes`.

| Preset      | Background    | Ink      | Accent   |
| ----------- | ------------- | -------- | -------- |
| `paper`     | Warm gray     | Charcoal | Violet   |
| `ink`       | Near black    | Ivory    | Lavender |
| `blueprint` | Prussian blue | White    | Yellow   |
| `graphite`  | Off-white     | Gray     | Black    |
| `technical` | White         | Black    | Red      |
| `terminal`  | Dark green    | Green    | Lime     |

## Set a local accent

Wrap an article or section in `Fig.ThemeProvider` to share a theme without adding a DOM element. Each `Fig.Figure` reads the nearest provider. Nested providers inherit any fields they omit. In this example, the figure keeps the Paper background and changes the accent and line weight.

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

Inside a figure, use `tone` to choose a color for a mark. An explicit stroke or fill wins for that property. Apply `tone="ink"` to return to the primary color inside a group. For a solid point or text use `fill` for a one-off color. For a line use `stroke`.

## Inherit site styles

Set custom properties on an ancestor for site-wide defaults. No provider or stylesheet import is required.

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

A theme on a figure takes precedence over a provider, then inherited CSS and finally the defaults. With a portable drawing, the theme supplied to `fig.drawing` sits between the provider and the figure’s local theme.

| Theme field | CSS property      | Default without a preset                                  |
| ----------- | ----------------- | --------------------------------------------------------- |
| `paper`     | `--fig-paper`     | Transparent background, white open points and label halos |
| `ink`       | `--fig-ink`       | Inherited text color                                      |
| `muted`     | `--fig-muted`     | `#767676`                                                 |
| `accent`    | `--fig-accent`    | `#6948bc`                                                 |
| `guide`     | `--fig-guide`     | 0.3 opacity                                               |
| `weight`    | `--fig-weight`    | 1 drawing unit                                            |
| `font`      | `--fig-font`      | `monospace`                                               |
| `fontSize`  | `--fig-font-size` | 13 in a theme, `13px` in CSS                              |
| `halo`      | `--fig-halo`      | 5 drawing units                                           |

## Export an SVG

An SVG file has no access to the page’s CSS or framework context. Pass a preset when exporting to embed its values in the SVG. Fonts still need to be available on the viewing device.

```ts
import * as fig from "@understudy-build/figure"
import { blueprint } from "@understudy-build/figure/themes"

const ruler = fig.drawing({ viewBox: [0, 0, 320, 50], label: "30 intervals" }, [
  fig.path("M10 12H310", { tone: "accent" }),
  fig.scale({ kind: "linear", from: [10, 12], length: 300, steps: 30 }),
])

const svg = fig.toSvg(ruler, { theme: blueprint })
```

The export theme overrides matching fields for this call. The original drawing can still render in another theme.
