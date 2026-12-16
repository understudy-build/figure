<script lang="ts">
  import { getContext, setContext, type Snippet } from "svelte"
  import type { Theme } from "@understudy-build/figure"
  import { themeKey } from "./internal.js"

  let { theme, children }: { theme: Theme; children?: Snippet } = $props()
  const parent = getContext<(() => Theme) | undefined>(themeKey)
  setContext(themeKey, () => ({ ...parent?.(), ...theme }))
</script>

{@render children?.()}
