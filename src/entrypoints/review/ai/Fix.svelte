<script lang="ts">
  import { unstressed } from "$lib/popover/stress"
  import PasteBox from "./PasteBox.svelte"
  import type { AiSort } from "./sort.svelte"

  let { sort }: { sort: AiSort } = $props()

  const count = $derived(sort.problems.length)
</script>

<div class="mx-auto flex w-full max-w-md flex-col gap-5 pt-[clamp(1.5rem,9vh,6rem)] text-center">
  <h1 class="text-3xl font-semibold tracking-tight">
    {count}
    {count === 1 ? "word needs" : "words need"} another try
  </h1>
  <ul class="divide-y rounded-lg border text-start">
    {#each sort.problems as { word, short } (word.id)}
      <li class="flex items-baseline justify-between gap-3 px-4 py-2.5">
        <span class="text-base font-medium"
          >{unstressed(word.seed.entries[word.seed.entry]?.lemma ?? word.seed.word)}</span
        >
        <span class="text-muted-foreground text-end text-sm">{short}</span>
      </li>
    {/each}
  </ul>
  <PasteBox {sort} prompt={sort.fixPrompt} label="Copy fix prompt" />
  <div class="text-muted-foreground flex justify-center text-sm">
    <button type="button" class="cursor-pointer underline underline-offset-3" onclick={sort.leaveProblems}>
      Leave {count === 1 ? "it" : "them"} in the kept list
    </button>
  </div>
</div>
