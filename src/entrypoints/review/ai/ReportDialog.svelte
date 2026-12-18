<script lang="ts">
  import CheckIcon from "@lucide/svelte/icons/check"
  import CopyIcon from "@lucide/svelte/icons/copy"
  import { tick } from "svelte"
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

  /** Whether the report page has opened, and the dialog shows what to copy into it. */
  let reporting = $state(false)
  /** The label of the piece copied last. */
  let copied = $state<string>()
  let content = $state<HTMLElement | null>(null)

  const details = $derived(sort.ask === undefined ? [] : reportDetails(sort.ask))

  $effect(() => {
    void sort.ask
    reporting = false
    copied = undefined
  })

  /** The buttons the arrows move through, in the order they show. */
  const choices = (): Array<HTMLElement> => [
    ...(content?.querySelectorAll<HTMLElement>("[data-choice]") ?? []),
  ]

  /** Selects the step's starting button. It may not be drawn yet as the dialog opens or changes step. */
  const selectStart = async () => {
    await tick()
    ;(content?.querySelector<HTMLElement>("[data-start]") ?? choices()[0])?.focus()
  }

  // Not the dialog's own first button, which would be Don't ask again.
  const onOpenAutoFocus = (event: Event) => {
    event.preventDefault()
    void selectStart()
  }

  // Left and right, or up and down, wrap around the buttons. Enter and Space press the one selected.
  const onKeyDown = (event: KeyboardEvent) => {
    // A link takes Enter on its own, but not Space as a button does.
    if (event.key === " " && document.activeElement instanceof HTMLAnchorElement) {
      event.preventDefault()
      document.activeElement.click()
      return
    }
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
    if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) {
      return
    }
    event.preventDefault()
    const all = choices()
    const at = all.indexOf(document.activeElement as HTMLElement)
    all[at < 0 ? 0 : (at + step + all.length) % all.length]?.focus()
  }

  const report = () => {
    reporting = true
    void selectStart()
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

  // The selection always shows, as the keys are how this dialog is meant to be used.
  const RING = "focus:ring-ring/60 focus:ring-3"
</script>

<Dialog open={sort.ask !== undefined} {onOpenChange}>
  <!-- Wide enough for the three buttons in a row. -->
  <DialogContent
    bind:ref={content}
    class="sm:max-w-md"
    showCloseButton={false}
    {onOpenAutoFocus}
    onkeydown={onKeyDown}
  >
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
          {#each details as { label, value }, index (label)}
            <li class="flex items-center gap-3 px-3 py-2">
              <div class="flex min-w-0 flex-1 flex-col">
                <span class="text-muted-foreground text-xs">{label}</span>
                <span class="break-words">{value}</span>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                class={RING}
                data-choice
                data-start={index === 0 || undefined}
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
          <Button class={RING} data-choice onclick={() => ask.answer(true)}>Done, send the card</Button>
        </DialogFooter>
      {:else}
        <DialogHeader>
          <DialogTitle>Report a wrong meaning?</DialogTitle>
          <DialogDescription>
            For “{ask.looked}” the dictionary gave {unstressed(ask.from)}, but in this sentence it is
            {unstressed(ask.word)}{ask.found ? "" : ", which the dictionary does not have"}. A report tells
            the dictionary's server, so it can fix it.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter class="sm:justify-between">
          <Button variant="ghost" class={RING} data-choice onclick={sort.neverAsk}>Don't ask again</Button>
          <div class="flex gap-2 max-sm:flex-col">
            <Button variant="outline" class={RING} data-choice data-start onclick={() => ask.answer(true)}>
              Send without reporting
            </Button>
            <Button
              class={RING}
              data-choice
              href={ask.href}
              target="_blank"
              rel="noreferrer"
              onclick={report}
            >
              Report
            </Button>
          </div>
        </DialogFooter>
      {/if}
    {/if}
  </DialogContent>
</Dialog>
