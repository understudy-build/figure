# Draw a signal delay

[Install Figure](../README.md#draw-a-measurement) in your app and import the adapter for your framework. Each example below draws the same ruler. Move the slider to change the delay. The point and measurement share an endpoint, so they move together.

| Adapter           | Required peers                           |
| ----------------- | ---------------------------------------- |
| [React](#react)   | `react` 18 or newer                      |
| [Solid](#solid)   | `solid-js` and `@solidjs/web` 2 or newer |
| [Svelte](#svelte) | `svelte` 5.7 or newer                    |
| [Vue](#vue)       | `vue` 3.3 or newer                       |

`Fig.ThemeProvider` sets the [theme](themes.md) for every `Fig.Figure` in its subtree. You can move the provider to your app layout. For one drawing, pass the same `theme` directly to `Fig.Figure`.

## React

Compute the endpoint during render. The point type and the component share the name `Fig.Point`.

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

[React waveform and close-up](../examples/React.tsx)

## Solid

Use the Solid JSX compiler. Call `end()` inside JSX so Solid tracks the signal when the slider moves.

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

[Solid waveform and close-up](../examples/Signal.solid.tsx)

## Svelte

Use `$derived` to recompute the endpoint. The adapter ships Svelte components for your app’s compiler. You can reuse a snippet inside `Fig.Detail` to magnify part of a drawing.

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

[Svelte waveform and close-up](../examples/Signal.svelte)

## Vue

Use `v-model.number` to keep the delay numeric. Bind arrays and numbers with `:` so the template passes their values as props.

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

[Vue waveform and close-up](../examples/Signal.vue)

## Share a drawing with a server

If the same drawing needs to appear in an app and a downloaded file, build it once with the core. Pass the complete mark to the adapter’s `drawing` prop. It already contains its label, viewport and children.

```tsx
import * as fig from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"
import { blueprint } from "@understudy-build/figure/themes"

const drawing = fig.drawing({ viewBox: [0, 0, 544, 120], label: "Delay of 48 ms" }, [
  fig.scale({ kind: "linear", from: [32, 90], length: 480, steps: 96, major: 8 }),
  fig.point([272, 90], { attrs: { tone: "accent" } }),
  fig.dimension([32, 90], { to: [272, 90], offset: -50, label: "48 ms" }),
])

export function Preview() {
  return <Fig.Figure drawing={drawing} theme={blueprint} />
}

export const svg = fig.toSvg(drawing, { theme: blueprint })
```

A provider supplies defaults to the preview. [Pass a theme to the export](themes.md#export-an-svg) to include those values in the file.
