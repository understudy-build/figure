<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  import type { Snippet } from "svelte"
  let props: p.DetailProps<Snippet> = $props()
</script>

<Render mark={p.detail(props)} children={props.children} />
