<script lang="ts">
  import { onMount, untrack } from "svelte"
  import type { ClassValue } from "svelte/elements"
  import { entriesForLemma, playableAudio } from "$lib/dict/entries"
  import { sourceLinks, type SourceLink } from "$lib/dict/sources"
  import { AudioPlayer } from "$lib/popover/audio.svelte"
  import BackBar from "$lib/popover/BackBar.svelte"
  import EntryList from "$lib/popover/EntryList.svelte"
  import LanguageBar from "$lib/popover/LanguageBar.svelte"
  import { sideOf, slideIn, type Side } from "$lib/popover/motion"
  import SourceList from "$lib/popover/SourceList.svelte"
  import { steppedLanguage } from "$lib/popover/reply"
  import type { MarkStyle, Shown } from "$lib/storage"
  import { cn } from "$lib/utils"
  import { SAMPLE_ENTRIES, SAMPLE_LABELS, SAMPLE_LANGUAGES, SAMPLE_SOURCES, SAMPLE_WORD } from "./sample"

  /**
   * The lookup popover over a sample word, drawn by its own parts with the current settings.
   * E plays and Z and C switch languages as on a page, though every one answers with the same words.
   * A `see` link, Back and Sources move between views as the popover does, within the sample.
   */
  let {
    shownIpa,
    shownLabels,
    markStyle,
    textScale,
    class: className,
  }: {
    shownIpa: Shown
    shownLabels: Shown
    markStyle: MarkStyle
    textScale: number
    class?: ClassValue
  } = $props()

  /** `sources` shows those links instead of the word's entries. `from` is the side it slides in from. */
  type View = { word: string; sources?: Array<SourceLink>; from?: Side }

  const audio = new AudioPlayer()
  let view = $state.raw<View>({ word: SAMPLE_WORD })
  let history = $state.raw<Array<View>>([])
  const entries = $derived(entriesForLemma(SAMPLE_ENTRIES, view.word))
  const links = $derived(sourceLinks(entries, SAMPLE_SOURCES, "en_en"))
  /** The key of the language in use. */
  let shown = $state(SAMPLE_LANGUAGES[0]?.key)
  let preview = $state<HTMLElement>()
  let languageBar = $state<LanguageBar>()
  let content: HTMLElement | undefined

  const open = (next: View) => {
    history = [...history, view]
    view = { ...next, from: "right" }
  }

  const goBack = () => {
    view = { ...(history.at(-1) ?? view), from: "left" }
    history = history.slice(0, -1)
  }

  /** Slides a view's content in as it shows. */
  const arrive = (target: HTMLElement) => {
    content = target
    slideIn(
      target,
      untrack(() => view.from),
    )
  }

  /** The entries stay the same, but come in as another language's would. */
  const pick = (key: string) => {
    const index = (wanted: string | undefined) => SAMPLE_LANGUAGES.findIndex((route) => route.key === wanted)
    if (content !== undefined) {
      slideIn(content, sideOf(index(shown), index(key)))
    }
    shown = key
  }

  /** The first recording in view, as E plays on a page. */
  const playFirst = () => {
    const url = entries
      .map((entry) => playableAudio(entry, undefined)?.url)
      .find((found) => found !== undefined)
    if (url !== undefined) {
      audio.play(url)
    }
  }

  /** The popover's E while the preview shows, unless it is typed into a field or pressed with a modifier. */
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target
    if (
      preview?.checkVisibility() !== true ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      (target instanceof HTMLElement &&
        (target.isContentEditable || target.closest("input, textarea, select")))
    ) {
      return
    }
    if (event.code === "KeyE") {
      event.preventDefault()
      if (view.sources === undefined) {
        playFirst()
      }
    }
    const step = event.code === "KeyZ" ? -1 : event.code === "KeyC" ? 1 : undefined
    if (step !== undefined && view.sources === undefined && !event.repeat) {
      event.preventDefault()
      const next = steppedLanguage(SAMPLE_LANGUAGES, shown, step)
      if (next !== undefined) {
        languageBar?.press(step)
        pick(next.key)
      }
    }
  }

  onMount(() => {
    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      audio.stop()
    }
  })
</script>

<div bind:this={preview} class={cn("flex w-85 max-w-full flex-col gap-2", className)}>
  <p class="text-muted-foreground text-sm">
    …last summer we visited my <mark
      class={[
        "text-foreground rounded-xs px-px",
        markStyle === "tint"
          ? "bg-link/15 dark:bg-link/30"
          : "decoration-link bg-transparent underline decoration-2 underline-offset-3",
      ]}>mother</mark
    > in Hamburg…
  </p>
  <!-- As `.dict-popover` sets it up on a page, with the system font a page's popover uses. -->
  <div
    class="dict-popover bg-popover text-popover-foreground flex w-full flex-col rounded-lg border text-sm shadow-lg [--radius:7px] [font-family:Dict_Cyrillic,ui-sans-serif,system-ui,sans-serif]"
    style:--popover-scale={textScale}
    role="dialog"
    aria-label="Popover preview"
  >
    {#if history.length > 0}
      <BackBar back={goBack} />
    {/if}
    {#key view}
      {#if view.sources !== undefined}
        <div {@attach arrive} class="relative flex flex-col px-2.5 py-2">
          <SourceList links={view.sources} />
        </div>
      {:else if entries.length === 0}
        <p {@attach arrive} class="text-muted-foreground relative px-2.5 py-2 wrap-anywhere">
          No entries for {view.word} in this preview.
        </p>
      {:else}
        <div {@attach arrive} class="relative flex flex-col gap-2 px-2.5 py-2">
          <EntryList
            {entries}
            language="en_en"
            server={undefined}
            labels={SAMPLE_LABELS}
            showIpa={shownIpa.on}
            showLabels={shownLabels.on}
            {audio}
            follow={(target) => open({ word: target })}
            sources={links.length > 0 ? () => open({ ...view, sources: links }) : undefined}
          />
        </div>
      {/if}
    {/key}
    {#if view.sources === undefined}
      <LanguageBar bind:this={languageBar} languages={SAMPLE_LANGUAGES} {shown} {pick} />
    {/if}
  </div>
</div>
