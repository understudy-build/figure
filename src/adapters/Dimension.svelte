<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  let props: p.DimensionProps = $props()
</script>

<Render mark={p.dimension(props)} />
