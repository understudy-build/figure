<svelte:options namespace="svg" />

<script lang="ts">
  import type { Snippet } from "svelte"
  import type { Mark } from "@understudy-build/figure"
  import { tree, type Tree } from "./internal.js"

  let { mark, children }: { mark: Mark; children?: Snippet | undefined } = $props()
</script>

{#snippet draw(node: Tree)}
  {#if node === null}
    {@render children?.()}
  {:else}
    <svelte:element this={node.tag} {...node.attrs}>
      {#if typeof node.children === "string"}
        {node.children}
      {:else}
        {#each node.children as child}
          {@render draw(child)}
        {/each}
      {/if}
    </svelte:element>
  {/if}
{/snippet}

{@render draw(tree(mark))}
