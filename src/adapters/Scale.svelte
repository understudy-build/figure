<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  let props: p.ScaleProps = $props()
</script>

<Render mark={p.scale(props)} />
