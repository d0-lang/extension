<script lang="ts">
  import ClipboardCopyIcon from "@lucide/svelte/icons/clipboard-copy"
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
  import { reportDetails } from "./report"
  import type { AiSort } from "./sort.svelte"

  let { sort }: { sort: AiSort } = $props()

  /** Whether the report page has opened, and the dialog shows what to paste into it. */
  let reporting = $state(false)
  let copied = $state(false)
  let justSend = $state<HTMLElement | null>(null)

  const details = $derived(sort.ask === undefined ? "" : reportDetails(sort.ask))

  $effect(() => {
    void sort.ask
    reporting = false
    copied = false
  })

  // On the quiet choice, so an Enter meant for the next card neither reports nor turns the question off.
  const focusJustSend = (event: Event) => {
    event.preventDefault()
    justSend?.focus()
  }

  const copy = async () => {
    await navigator.clipboard.writeText(details)
    copied = true
  }

  // Closed once the report page is open, the card goes. Closed before, it stays.
  const onOpenChange = (open: boolean) => {
    if (!open) {
      sort.ask?.answer(reporting)
    }
  }
</script>

<Dialog open={sort.ask !== undefined} {onOpenChange}>
  <DialogContent showCloseButton={reporting} onOpenAutoFocus={focusJustSend}>
    {#if sort.ask !== undefined}
      {@const ask = sort.ask}
      {#if reporting}
        <DialogHeader>
          <DialogTitle>Paste this into the report</DialogTitle>
          <DialogDescription>
            The report page on {ask.host} only knows the word. The sentence and the AI's word are for you to add.
          </DialogDescription>
        </DialogHeader>
        <pre
          class="bg-muted max-h-60 overflow-auto rounded-md p-3 font-sans text-sm whitespace-pre-wrap select-all">{details}</pre>
        <DialogFooter>
          <Button variant="outline" onclick={() => void copy()}>
            <ClipboardCopyIcon />
            {copied ? "Copied" : "Copy"}
          </Button>
          <Button onclick={() => ask.answer(true)}>Close and send</Button>
        </DialogFooter>
      {:else}
        <DialogHeader>
          <DialogTitle>Tell the dictionary?</DialogTitle>
          <DialogDescription>
            You looked up “{ask.looked}”, and the dictionary gave {unstressed(ask.from)}. The word here is
            {unstressed(ask.word)}{ask.found ? "" : ", which the dictionary does not have"}.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter class="sm:justify-between">
          <Button variant="ghost" onclick={sort.neverAsk}>Don't ask again</Button>
          <div class="flex gap-2 max-sm:flex-col">
            <Button bind:ref={justSend} variant="outline" onclick={() => ask.answer(true)}>Just send</Button>
            <Button href={ask.href} target="_blank" rel="noreferrer" onclick={() => (reporting = true)}>
              Report
            </Button>
          </div>
        </DialogFooter>
      {/if}
    {/if}
  </DialogContent>
</Dialog>
