<script lang="ts">
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left"
  import SparklesIcon from "@lucide/svelte/icons/sparkles"
  import { onMount } from "svelte"
  import { prefersReducedMotion } from "svelte/motion"
  import Keycap from "$lib/components/Keycap.svelte"
  import PageHeader from "$lib/components/PageHeader.svelte"
  import { Button } from "$lib/components/ui/button"
  import { playableAudio } from "$lib/dict/entries"
  import { getShownIpa, isShownIn, SHOWN_KEYS, type Shown } from "$lib/storage"
  import AiPage from "./ai/AiPage.svelte"
  import { aiAction } from "./ai/keys"
  import ReportDialog from "./ai/ReportDialog.svelte"
  import { AiSort } from "./ai/sort.svelte"
  import CardPreview from "./CardPreview.svelte"
  import Editor from "./Editor.svelte"
  import { leadEntry, noteFields } from "./fields"
  import AllSent from "./finale/AllSent.svelte"
  import KeyLegend from "./KeyLegend.svelte"
  import { reviewAction } from "./keys"
  import { legendRow, pressedKeys } from "./legend"
  import { leavePage } from "./motion"
  import NoWords from "./NoWords.svelte"
  import { Review } from "./review.svelte"
  import WordList from "./WordList.svelte"

  const review = new Review()
  const sort = new AiSort(review)
  /** Which cards get IPA, as the popover shows it. */
  let ipa = $state.raw<Shown>({ on: true, off: [] })
  let dark = $state(false)
  let legend = $state<KeyLegend>()

  /**
   * Cards sent from this page, counting one still being sent. The list can empty before the send finishes, and the
   * page should not show "No kept words" in between.
   */
  const sent = $derived(review.sent + (review.sending ? 1 : 0))

  const fields = $derived.by(() => {
    const { current, draft } = review
    if (current === undefined || draft === undefined) {
      return undefined
    }
    return noteFields(current, draft, isShownIn(ipa, current.lang))
  })

  /** Whether the card gets a recording, from the entry whose pronunciation it shows. */
  const audio = $derived.by(() => {
    const { current, draft } = review
    const lead = current === undefined || draft === undefined ? undefined : leadEntry(current, draft)
    return lead !== undefined && current !== undefined && playableAudio(lead, current.server) !== undefined
  })

  /** Kept words the AI has not picked for yet, which a prompt can take. */
  const unsorted = $derived(review.seeds.filter((seed) => seed.draft === undefined).length)
  /** An AI step shown in place of the review, which the editor still is once Edit is pressed on a card. */
  const aiPage = $derived(sort.view !== undefined && !(sort.view === "cards" && sort.editing))

  onMount(() => {
    const loadIpa = () => void getShownIpa().then((shown) => (ipa = shown))
    loadIpa()
    // Changed in Appearance while this page is open, so the preview matches the card Anki gets.
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && SHOWN_KEYS.some((key) => key in changes)) {
        loadIpa()
      }
    }
    browser.storage.onChanged.addListener(onChanged)
    // `.dark` on the root is the extension's theme, which the preview follows.
    const root = document.documentElement
    dark = root.classList.contains("dark")
    const observer = new MutationObserver(() => (dark = root.classList.contains("dark")))
    observer.observe(root, { attributes: true, attributeFilter: ["class"] })
    const stop = review.watch()
    return () => {
      observer.disconnect()
      stop()
      browser.storage.onChanged.removeListener(onChanged)
    }
  })

  /** Whether the last press was the mouse's rather than a key's. */
  let pointing = false
  /**
   * The control the keys last moved focus to. Chromium counts a control the mouse focused as `:focus-visible` once a
   * key is pressed, so that cannot tell them apart.
   */
  let tabbed: EventTarget | null = null

  const onFocusIn = (event: FocusEvent) => {
    tabbed = pointing ? null : event.target
  }

  // Clicking the control that already has focus moves no focus, so it is let go here.
  const onPointerDown = () => {
    pointing = true
    tabbed = null
  }

  /** Keys on an AI step. Whether the key was taken. */
  const onAiKey = (event: KeyboardEvent): boolean => {
    const action = aiAction(event)
    if (action === undefined || event.repeat) {
      return false
    }
    if (sort.view === "ready") {
      if (action.kind === "go") {
        sort.showCards()
      } else if (action.kind === "all") {
        void sort.sendAll()
      } else {
        return false
      }
    } else if (sort.view === "cards") {
      if (action.kind === "go" || action.kind === "all") {
        void review.send()
      } else if (action.kind === "edit") {
        sort.editing = true
      } else if (action.kind === "word") {
        review.step(action.step)
      } else {
        return false
      }
    } else if (sort.view === "skipped") {
      if (action.kind === "go") {
        void sort.removeSkipped()
      } else if (action.kind === "back") {
        sort.close()
      } else if (action.kind === "move") {
        sort.movePick(action.step)
      } else if (action.kind === "keep") {
        sort.toggleKeep()
      } else {
        return false
      }
    } else if (sort.view === "done" && !sort.allSent) {
      if (action.kind === "go" || action.kind === "back") {
        sort.close()
      } else {
        return false
      }
    } else {
      return false
    }
    event.preventDefault()
    return true
  }

  const onKeyDown = (event: KeyboardEvent) => {
    pointing = false
    const target = event.target as HTMLElement | null
    if (target?.closest("input, textarea, [contenteditable]") !== null && target !== null) {
      return
    }
    // The report dialog takes its own keys.
    if (sort.ask !== undefined) {
      return
    }
    if (aiPage) {
      // A control reached with Tab takes Enter and Space itself, so Enter on Edit edits instead of sending.
      const press = event.code === "Enter" || event.code === "NumpadEnter" || event.code === "Space"
      // A checkbox the mouse left focused would flip its own Keep as well.
      if (!(press && target === tabbed && target?.matches("button, a, [role]") === true) && onAiKey(event)) {
        event.stopPropagation()
      }
      return
    }
    const action = reviewAction(event)
    if (action === undefined) {
      return
    }
    // A control reached with Tab takes Space and Enter itself. One the mouse left focused does not.
    if (action.kind === "activate" && target === tabbed && target?.matches("button, [role]") === true) {
      return
    }
    event.preventDefault()
    // Chromium rings a control the mouse focused once a key is pressed, though the keys act on the selection.
    if (target !== tabbed) {
      target?.blur()
    }
    // A checkbox the mouse left focused would toggle its meaning on its own as well.
    if (action.kind === "activate") {
      event.stopPropagation()
    }
    // A held key repeats, and two drops in a row drop the word, so only a fresh press counts.
    if (event.repeat && (action.kind === "drop" || action.kind === "activate")) {
      return
    }
    const row = legendRow(action, review.focus)
    if (row !== undefined) {
      legend?.flash(row, pressedKeys(event))
    }
    const dropWasArmed = review.dropArmed
    // Only a second drop in a row drops.
    if (action.kind !== "drop") {
      review.dropArmed = false
    }
    switch (action.kind) {
      case "focus":
        review.moveFocus(action.step)
        return
      case "entry":
        review.stepEntry(action.step)
        return
      case "activate":
        review.activate()
        return
      case "edit":
        review.edit()
        return
      case "cancel":
        // Esc on the AI card's editor goes back to the card, unless it only undid an armed drop.
        if (sort.view === "cards" && review.editing === undefined && !dropWasArmed) {
          sort.editing = false
        }
        return
      case "sense":
        review.toggleSense(action.index)
        return
      case "word":
        review.step(action.step)
        return
      case "send":
        void review.send()
        return
      case "drop":
        void review.drop()
        return
    }
  }
</script>

<!-- Keys are caught on the way down, before a focused control's own handler. -->
<svelte:window onkeydowncapture={onKeyDown} onpointerdowncapture={onPointerDown} onfocusin={onFocusIn} />

<div class="bg-background min-h-svh">
  <PageHeader class="max-w-6xl" />
  <!-- One cell, so the finale plays where the page clears. -->
  <main
    class="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] px-4 py-6 *:col-start-1 *:row-start-1 md:px-6"
  >
    {#if !review.loaded}
      <!-- Nothing until storage answers, so the empty state does not flash. -->
    {:else if aiPage}
      <AiPage {review} {sort} {fields} {audio} {dark} />
    {:else if review.current === undefined || review.draft === undefined || fields === undefined}
      {#if sent > 0}
        <AllSent count={sent} />
      {:else}
        <NoWords />
      {/if}
    {:else}
      <!-- Only the finale waits for the page to clear. "No kept words" shows at once. -->
      <div
        out:leavePage={() => (sent > 0 && !prefersReducedMotion.current ? review.left : undefined)}
        class="grid grid-cols-[minmax(0,1fr)] items-start gap-6 md:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)_minmax(0,24rem)]"
      >
        <div class="col-span-full flex flex-wrap items-center gap-2">
          {#if sort.view === "cards"}
            <Button variant="ghost" size="sm" onclick={() => (sort.editing = false)}>
              <ArrowLeftIcon />
              Back to the card <Keycap class="touch:hidden">Esc</Keycap>
            </Button>
          {:else}
            {#if unsorted > 0}
              <Button variant="outline" size="sm" onclick={() => void sort.open()}>
                <SparklesIcon />
                Sort with AI
              </Button>
            {/if}
            {#if sort.aiSeeds.length > 0}
              <Button variant="outline" size="sm" onclick={sort.check}>
                Check AI picks ({sort.aiSeeds.length})
              </Button>
            {/if}
          {/if}
        </div>
        <aside class="flex flex-col gap-2 max-md:order-last">
          <h1 class="text-muted-foreground px-3 text-sm font-medium">
            {review.shown.length}
            {sort.view === "cards" ? "AI" : "kept"}
            {review.shown.length === 1 ? "word" : "words"}
          </h1>
          <WordList seeds={review.shown} current={review.current.id} show={review.show} left={review.left} />
        </aside>
        <section class="flex min-w-0 flex-col gap-6">
          <Editor {review} seed={review.current} draft={review.draft} sentence={fields.Sentence} />
          <div class="xl:hidden">
            <CardPreview {fields} {audio} {dark} />
          </div>
        </section>
        <section class="flex flex-col gap-4 max-xl:hidden">
          <CardPreview {fields} {audio} {dark} />
          <KeyLegend bind:this={legend} />
        </section>
      </div>
    {/if}
  </main>
</div>
<ReportDialog {sort} />
