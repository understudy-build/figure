# Framework adapters and core rendering

Figure exposes the same component API for React, Solid, Svelte, and Vue, alongside a dependency-free core for SVG strings and vanilla DOM nodes.

| Entry point                       | Required peers                   | Target                                                |
| --------------------------------- | -------------------------------- | ----------------------------------------------------- |
| `@understudy-build/figure/react`  | `react` 18+                      | [React](#react)                                       |
| `@understudy-build/figure/solid`  | `solid-js` 2+, `@solidjs/web` 2+ | [Solid](#solid)                                       |
| `@understudy-build/figure/svelte` | `svelte` 5.7+                    | [Svelte](#svelte)                                     |
| `@understudy-build/figure/vue`    | `vue` 3.3+                       | [Vue](#vue)                                           |
| `@understudy-build/figure/space`  | None                             | [3D solids as line work](space.md)                    |
| `@understudy-build/figure/dom`    | None                             | [Vanilla DOM](#vanilla-dom)                           |
| `@understudy-build/figure`        | None                             | [Server and core SVG](#share-a-drawing-with-a-server) |
| `@understudy-build/figure/themes` | None                             | [Six theme presets](themes.md)                        |

All framework peers are optional. Each adapter provides `Fig.ThemeProvider` to set a [theme](themes.md) for every `Fig.Figure` in its subtree; pass `theme` directly to `Fig.Figure` to style a single drawing.

## React

The tuple type and the component share the name `Fig.Point`.

```tsx
import * as Fig from "@understudy-build/figure/react"
import { blueprint } from "@understudy-build/figure/themes"
import { useState } from "react"

export function Signal() {
  const [ms, setMs] = useState(48)
  const start: Fig.Point = [32, 90]
  const end: Fig.Point = [32 + ms * 5, 90]

  return (
    <>
      <Fig.ThemeProvider theme={blueprint}>
        <Fig.Figure viewBox={[0, 0, 544, 120]} label={`Delay of ${ms} ms`}>
          <Fig.Scale kind="linear" from={start} length={480} steps={96} major={8} />
          <Fig.Point at={end} tone="accent" />
          <Fig.Dimension from={start} to={end} offset={-50} label={`${ms} ms`} />
        </Fig.Figure>
      </Fig.ThemeProvider>
      <label>
        Delay
        <input
          type="range"
          min="16"
          max="96"
          value={ms}
          onChange={(event) => setMs(event.currentTarget.valueAsNumber)}
        />
      </label>
    </>
  )
}
```

[Full React waveform and close-up](../examples/React.tsx)

## Solid

Compile with the Solid JSX transform and read `end()` inside JSX so Solid tracks signal updates.

```tsx
/** @jsxImportSource @solidjs/web */
import * as Fig from "@understudy-build/figure/solid"
import { blueprint } from "@understudy-build/figure/themes"
import { createSignal } from "solid-js"

export function Signal() {
  const [ms, setMs] = createSignal(48)
  const start: Fig.Point = [32, 90]
  const end = (): Fig.Point => [32 + ms() * 5, 90]

  return (
    <>
      <Fig.ThemeProvider theme={blueprint}>
        <Fig.Figure viewBox={[0, 0, 544, 120]} label={`Delay of ${ms()} ms`}>
          <Fig.Scale kind="linear" from={start} length={480} steps={96} major={8} />
          <Fig.Point at={end()} tone="accent" />
          <Fig.Dimension from={start} to={end()} offset={-50} label={`${ms()} ms`} />
        </Fig.Figure>
      </Fig.ThemeProvider>
      <label>
        Delay
        <input
          type="range"
          min="16"
          max="96"
          value={ms()}
          onInput={(event) => setMs(event.currentTarget.valueAsNumber)}
        />
      </label>
    </>
  )
}
```

[Full Solid waveform and close-up](../examples/Signal.solid.tsx)

## Svelte

The `svelte` export condition ships `.svelte` components compiled by your app. Reuse a snippet inside `Fig.Detail` to magnify part of a drawing.

```svelte
<script lang="ts">
  import * as Fig from "@understudy-build/figure/svelte"
  import { blueprint } from "@understudy-build/figure/themes"

  let ms = $state(48)
  const start: Fig.Point = [32, 90]
  const end: Fig.Point = $derived([32 + ms * 5, 90])
</script>

<Fig.ThemeProvider theme={blueprint}>
  <Fig.Figure viewBox={[0, 0, 544, 120]} label="Delay of {ms} ms">
    <Fig.Scale kind="linear" from={start} length={480} steps={96} major={8} />
    <Fig.Point at={end} tone="accent" />
    <Fig.Dimension from={start} to={end} offset={-50} label="{ms} ms" />
  </Fig.Figure>
</Fig.ThemeProvider>
<label>Delay <input type="range" min="16" max="96" bind:value={ms} /></label>
```

[Full Svelte waveform and close-up](../examples/Signal.svelte)

## Vue

Bind array and numeric props with `:` and use `v-model.number` so inputs stay numeric. Boolean flags such as `open` and `dashed` also accept bare attributes (for example, `<Fig.Point :at="start" open />`).

```vue
<script setup lang="ts">
import { blueprint } from "@understudy-build/figure/themes"
import * as Fig from "@understudy-build/figure/vue"
import { computed, ref } from "vue"

const ms = ref(48)
const start: Fig.Point = [32, 90]
const end = computed<Fig.Point>(() => [32 + ms.value * 5, 90])
</script>

<template>
  <Fig.ThemeProvider :theme="blueprint">
    <Fig.Figure :viewBox="[0, 0, 544, 120]" :label="`Delay of ${ms} ms`">
      <Fig.Scale kind="linear" :from="start" :length="480" :steps="96" :major="8" />
      <Fig.Point :at="end" tone="accent" />
      <Fig.Dimension :from="start" :to="end" :offset="-50" :label="`${ms} ms`" />
    </Fig.Figure>
  </Fig.ThemeProvider>
  <label>Delay <input v-model.number="ms" type="range" min="16" max="96" /></label>
</template>
```

[Full Vue waveform and close-up](../examples/Signal.vue)

## Vanilla DOM

Build a `Mark` with `@understudy-build/figure` and `draw` it into an `<svg>` of the page, such as `<svg id="diagram"></svg>`. The first draw and every update are the same call.

```ts
import * as fig from "@understudy-build/figure"
import { draw } from "@understudy-build/figure/dom"
import { paper } from "@understudy-build/figure/themes"

const ruler = (ms: number) =>
  fig.drawing({ viewBox: [0, 0, 544, 120], label: `Delay of ${ms} ms`, theme: paper }, [
    fig.scale({ kind: "linear", from: [32, 90], length: 480, steps: 96, major: 8 }),
    fig.point([32 + ms * 5, 90], { tone: "accent" }),
    fig.dimension([32, 90], { to: [32 + ms * 5, 90], offset: -50, label: `${ms} ms` }),
  ])

const svg = document.querySelector<SVGSVGElement>("#diagram")
if (svg) {
  draw(ruler(48), svg)
  draw(ruler(64), svg)
}
```

- A tag drawn again in the same place keeps its DOM node, and with it any listener, focus or pointer capture. Places are counted, not named: adding a mark in the middle of a list hands each later node to the mark before it. Add optional marks at the end, or leave `group([])` where one is missing.
- The drawing owns everything inside the `<svg>`: a class or a child added there by hand is gone after the next draw. On the `<svg>` itself, `draw` removes only attributes it wrote, so an `id` or a `class` from the page stays. It does write `style`; put your own in a stylesheet or in `attrs`.
- A mark that throws leaves the `<svg>` as it was. A mark whose root is not an `<svg>`, such as a bare `arrow`, throws a `TypeError`: wrap it in `drawing`.

`toElement(ruler(48))` returns a new `<svg>` to append yourself, which `draw` can then update. Pass a second `Document` argument when building for an iframe or another realm.

To drag, press or focus parts of a drawing, see the [interaction guide](interaction.md).

## Share a drawing with a server

When the same illustration must render both in an app and in a downloaded SVG file, build it once with the core and pass the `Mark` to `<Fig.Figure drawing={drawing} />`.

```tsx
import * as fig from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"
import { blueprint } from "@understudy-build/figure/themes"

const drawing = fig.drawing({ viewBox: [0, 0, 544, 120], label: "Delay of 48 ms" }, [
  fig.scale({ kind: "linear", from: [32, 90], length: 480, steps: 96, major: 8 }),
  fig.point([272, 90], { tone: "accent" }),
  fig.dimension([32, 90], { to: [272, 90], offset: -50, label: "48 ms" }),
])

export function Preview() {
  return <Fig.Figure drawing={drawing} theme={blueprint} />
}

export const svg = fig.toSvg(drawing, { theme: blueprint })
```

To place a core mark inside a composed figure, such as one from [`space.view`](space.md), pass it to `<Fig.Mark of={mark} />`.

`drawing` already carries its `viewBox`, `label`, `attrs`, and children; passing any of those props alongside `drawing` throws a `TypeError`. A `ThemeProvider` supplies defaults to the preview; [pass a theme to `toSvg`](themes.md#export-an-svg) so exported files embed those values.
