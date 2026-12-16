<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  let props: p.ArrowProps = $props()
</script>

<Render mark={p.arrow(props)} />
