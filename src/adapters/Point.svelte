<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  let props: p.PointProps = $props()
</script>

<Render mark={p.point(props)} />
