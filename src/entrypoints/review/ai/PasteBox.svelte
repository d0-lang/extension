<script lang="ts">
  import ClipboardCopyIcon from "@lucide/svelte/icons/clipboard-copy"
  import { Button } from "$lib/components/ui/button"
  import type { AiSort } from "./sort.svelte"

  let { sort, prompt, label }: { sort: AiSort; prompt: string; label: string } = $props()

  let copied = $state(false)
  let text = $state("")
  let timer: ReturnType<typeof setTimeout> | undefined

  const copy = async () => {
    await navigator.clipboard.writeText(prompt)
    copied = true
    clearTimeout(timer)
    timer = setTimeout(() => (copied = false), 2000)
  }

  // Read as soon as it lands, so a paste is all it takes.
  const onPaste = (event: ClipboardEvent) => {
    const pasted = event.clipboardData?.getData("text/plain")
    if (pasted !== undefined && pasted.trim() !== "") {
      void sort.read(pasted)
    }
  }
</script>

<div class="flex flex-col gap-2">
  <Button size="lg" class="h-11 text-base" onclick={() => void copy()}>
    <ClipboardCopyIcon />
    {copied ? "Copied" : label}
  </Button>
  <textarea
    bind:value={text}
    onpaste={onPaste}
    spellcheck="false"
    aria-label="The AI's answer"
    placeholder="Then paste the AI's answer here"
    disabled={sort.reading}
    class="border-ring/70 focus:border-link placeholder:text-muted-foreground min-h-24 resize-none rounded-lg border-[1.5px] border-dashed bg-transparent p-3 font-mono text-xs leading-relaxed outline-none placeholder:text-center placeholder:font-sans placeholder:text-sm placeholder:leading-[4.5rem] focus:border-solid"
  ></textarea>
  {#if sort.reading}
    <p class="text-muted-foreground text-sm" role="status">Reading the answer…</p>
  {:else if sort.error !== undefined}
    <p class="text-warning text-sm" role="alert">{sort.error}</p>
  {/if}
  <!-- Kept while reading, as the error stays until the answer is read. -->
  {#if text.trim() !== "" && sort.error !== undefined}
    <Button variant="outline" pending={sort.reading} onclick={() => void sort.read(text)}
      >Read it again</Button
    >
  {/if}
</div>
