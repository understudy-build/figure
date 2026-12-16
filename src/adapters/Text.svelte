<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  import type { Snippet } from "svelte"
  let props: p.TextProps<Snippet> = $props()
</script>

<Render mark={p.text(props)} children={props.children} />
