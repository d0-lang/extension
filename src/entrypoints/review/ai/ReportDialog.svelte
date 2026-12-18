<script lang="ts">
  import { Button } from "$lib/components/ui/button"
  import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from "$lib/components/ui/dialog"
  import { unstressed } from "$lib/popover/stress"
  import type { AiSort } from "./sort.svelte"

  let { sort }: { sort: AiSort } = $props()

  let justSend = $state<HTMLElement | null>(null)

  // On the quiet choice, so an Enter meant for the next card neither reports nor turns the question off.
  const focusJustSend = (event: Event) => {
    event.preventDefault()
    justSend?.focus()
  }
</script>

<Dialog open={sort.ask !== undefined} onOpenChange={(open) => !open && sort.ask?.answer(false)}>
  <DialogContent showCloseButton={false} onOpenAutoFocus={focusJustSend}>
    {#if sort.ask !== undefined}
      {@const ask = sort.ask}
      <DialogHeader>
        <DialogTitle>Tell the dictionary?</DialogTitle>
        <DialogDescription>
          You looked up “{ask.looked}”, and the dictionary gave {unstressed(ask.from)}. The word here is
          {unstressed(ask.word)}{ask.found ? "" : ", which the dictionary does not have"}. A report opens {ask.host}
          with the word, not the sentence.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter class="sm:justify-between">
        <Button variant="ghost" onclick={sort.neverAsk}>Don't ask again</Button>
        <div class="flex gap-2 max-sm:flex-col">
          <Button bind:ref={justSend} variant="outline" onclick={() => ask.answer(true)}>Just send</Button>
          <Button href={ask.href} target="_blank" rel="noreferrer" onclick={() => ask.answer(true)}>
            Report and send
          </Button>
        </div>
      </DialogFooter>
    {/if}
  </DialogContent>
</Dialog>
