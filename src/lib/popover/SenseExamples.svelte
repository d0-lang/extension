<script lang="ts">
  import type { SenseExample } from "$lib/dict/types"
  import Stressed from "./Stressed.svelte"

  /** A sense's example sentences, under its glosses, each with its translation if the server sent one. */
  let { examples }: { examples: Array<SenseExample> } = $props()
</script>

<ul class="mt-1 mb-0.5 flex flex-col gap-1 border-s-2 ps-1.5">
  {#each examples as example, index (index)}
    <li>
      <p dir="auto"><Stressed text={example.text} /></p>
      {#if example.translation !== undefined}
        <p class="text-muted-foreground text-xs" dir="auto">{example.translation}</p>
      {/if}
    </li>
  {/each}
</ul>
