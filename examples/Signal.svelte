<script lang="ts">
  import * as Fig from "@understudy-build/figure/svelte"
  import { blueprint } from "@understudy-build/figure/themes"
  import { pulse, ticks } from "./delay"

  let ms = $state(48)
  let blue = $state(false)
  const x = $derived(172 + 4 * ms)
</script>

{#snippet peak()}
  <Fig.Path d={pulse(x)} tone="accent" strokeWidth={2} />
  <Fig.Point at={[x, 106]} tone="accent" />
{/snippet}

<Fig.ThemeProvider theme={blue ? blueprint : { accent: "var(--accent, #6948bc)" }}>
  <Fig.Figure viewBox={[0, 0, 720, 336]} label="Signal delayed by {ms} ms" theme={{ guide: 0.22 }}>
    {#each ticks as t}
      <Fig.Guide from={[52 + t * 4, 106]} to={[52 + t * 4, 266]} />
      <Fig.Text at={[52 + t * 4, 302]} tone="muted">{t}</Fig.Text>
    {/each}
    <Fig.Scale kind="linear" from={[52, 266]} length={640} steps={80} major={10} />
    <Fig.Arrow from={[52, 266]} to={[705, 266]} />
    <Fig.Path d={pulse(172)} attrs={{ "stroke-dasharray": "4 5" }} />
    <Fig.Leader at={[172, 106]} to={[96, 62]} label="Input" />
    {@render peak()}
    <Fig.Dimension from={[172, 106]} to={[x, 106]} label="{ms} ms" offset={-55} />
    <Fig.Detail id="peak" at={[x, 106]} center={[636, 73]} radius={52} zoom={3}>
      {@render peak()}
    </Fig.Detail>
  </Fig.Figure>
  <div class="adjust">
    <label>Delay<input type="range" min="16" max="96" bind:value={ms} /></label>
    <label><input type="checkbox" bind:checked={blue} />Blueprint</label>
  </div>
</Fig.ThemeProvider>
