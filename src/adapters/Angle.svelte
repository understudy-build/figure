<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  let props: p.AngleProps = $props()
</script>

<Render mark={p.angle(props)} />
