<script lang="ts">
  import type { Snippet } from "svelte"
  import type { SenseExample } from "$lib/dict/types"
  import Stressed from "./Stressed.svelte"

  /** A sense's example sentences, under its glosses, each with its translation if the server sent one. */
  let {
    examples,
    end,
  }: {
    examples: Array<SenseExample>
    /** Goes on the last line. */
    end?: Snippet
  } = $props()
</script>

<ul class="mt-1 mb-0.5 flex flex-col gap-1 border-s-2 ps-1.5">
  {#each examples as example, index (index)}
    {@const last = index === examples.length - 1}
    <li>
      <p class="flow-root" dir="auto">
        <Stressed text={example.text} />{#if last && example.translation === undefined}{@render end?.()}{/if}
      </p>
      {#if example.translation !== undefined}
        <p class="text-muted-foreground flow-root text-xs" dir="auto">
          {example.translation}{#if last}{@render end?.()}{/if}
        </p>
      {/if}
    </li>
  {/each}
</ul>
