<script lang="ts">
  import CheckIcon from "@lucide/svelte/icons/check"
  import CopyIcon from "@lucide/svelte/icons/copy"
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
  /** The label of the piece copied last. */
  let copied = $state<string>()
  let justSend = $state<HTMLElement | null>(null)

  const details = $derived(sort.ask === undefined ? [] : reportDetails(sort.ask))

  $effect(() => {
    void sort.ask
    reporting = false
    copied = undefined
  })

  // On the quiet choice, so an Enter meant for the next card neither reports nor turns the question off.
  const focusJustSend = (event: Event) => {
    event.preventDefault()
    justSend?.focus()
  }

  const copy = async (label: string, value: string) => {
    await navigator.clipboard.writeText(value)
    copied = label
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
          <DialogTitle>Copy these into the report</DialogTitle>
          <DialogDescription>
            The report page on {ask.host} only knows the word. Copy the rest into its fields.
          </DialogDescription>
        </DialogHeader>
        <!-- A button for each piece, as each server's form asks for them in its own fields. -->
        <ul class="flex flex-col divide-y rounded-md border">
          {#each details as { label, value } (label)}
            <li class="flex items-center gap-3 px-3 py-2">
              <div class="flex min-w-0 flex-1 flex-col">
                <span class="text-muted-foreground text-xs">{label}</span>
                <span class="break-words">{value}</span>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Copy {label.toLowerCase()}"
                title="Copy"
                onclick={() => void copy(label, value)}
              >
                {#if copied === label}
                  <CheckIcon />
                {:else}
                  <CopyIcon />
                {/if}
              </Button>
            </li>
          {/each}
        </ul>
        <DialogFooter>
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
