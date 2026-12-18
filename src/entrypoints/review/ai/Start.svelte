<script lang="ts">
  import PasteBox from "./PasteBox.svelte"
  import type { AiSort } from "./sort.svelte"

  let { sort }: { sort: AiSort } = $props()

  const count = $derived(sort.words.length)
</script>

<div class="mx-auto flex w-full max-w-md flex-col gap-5 pt-[clamp(1.5rem,9vh,6rem)] text-center">
  <div class="flex flex-col gap-2">
    <h1 class="text-3xl font-semibold tracking-tight">Sort with AI</h1>
    <p class="text-muted-foreground">
      Copy the prompt into any AI chat, then paste its whole answer here. It picks the meanings of {count}
      kept {count === 1 ? "word" : "words"}.
    </p>
    {#if sort.waiting > 0}
      <p class="text-muted-foreground text-sm">{sort.waiting} more wait for the next prompt.</p>
    {/if}
  </div>
  <PasteBox {sort} prompt={sort.prompt} label="Copy prompt" />
  <div class="text-muted-foreground flex justify-center text-sm">
    <button type="button" class="cursor-pointer underline underline-offset-3" onclick={sort.close}>
      Back to kept words
    </button>
  </div>
</div>
