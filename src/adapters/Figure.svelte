<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  import type { Snippet } from "svelte"
  import { getContext } from "svelte"
  import type { Theme } from "@understudy-build/figure"
  const parent = getContext<(() => Theme) | undefined>(p.themeKey)
  let props: p.FigureProps<Snippet> = $props()
</script>

<Render mark={p.figure(props, { inherited: parent?.() })} children={props.children} />
