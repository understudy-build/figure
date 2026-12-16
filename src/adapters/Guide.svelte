<script lang="ts">
  import * as p from "./internal.js"
  import Render from "./Render.svelte"
  let props: p.GuideProps = $props()
</script>

<Render mark={p.guide(props)} />
