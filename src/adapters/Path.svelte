<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  let props: p.PathProps = $props()
</script>

<Render mark={p.path(props)} />
