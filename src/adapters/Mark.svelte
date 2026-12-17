<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  let props: p.MarkProps = $props()
</script>

<Render mark={props.of} />
