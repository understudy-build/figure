<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  let props: p.LeaderProps = $props()
</script>

<Render mark={p.leader(props)} />
