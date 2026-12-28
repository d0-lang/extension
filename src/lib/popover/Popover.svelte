<script lang="ts">
  import { onDestroy, untrack } from "svelte"
  import { keepState, type Keeping, type Kept } from "$lib/anki/keep"
  import type { BoundRoute } from "$lib/dict/lookup"
  import type { LookupEntry } from "$lib/dict/types"
  import { sourceLinks, type SourceLink } from "$lib/dict/sources"
  import { openServers, type LookupReply } from "$lib/messages"
  import { isShownIn, type MarkStyle, type Shown } from "$lib/storage"
  import { routeKey } from "$lib/storage/routes"
  import type { AnchorRect } from "../page/pick"
  import { AudioPlayer } from "$lib/popover/audio.svelte"
  import BackBar from "$lib/popover/BackBar.svelte"
  import EntryList from "$lib/popover/EntryList.svelte"
  import { listenForKeys } from "./keyboard"
  import LanguageBar from "$lib/popover/LanguageBar.svelte"
  import { pickSide, placePopover, type Side } from "./position"
  import { highlightRanges, type Paint } from "./highlight"
  import {
    errorText,
    missText,
    partsRunLeft,
    hasHeld,
    pausedNote,
    shownEntries,
    shownLanguage,
    shownSplit,
    steppedLanguage,
    steppedTab,
    wholeOnTop,
    type Split,
  } from "./reply"
  import { fadeMore } from "./fade"
  import { sideOf, slideIn, type Side as From } from "./motion"
  import LegalReview from "./LegalReview.svelte"
  import SegmentTabs from "./SegmentTabs.svelte"
  import SourceList from "$lib/popover/SourceList.svelte"

  let {
    word,
    anchor,
    moved,
    dark,
    textScale,
    byPad = false,
    shownIpa,
    shownLabels,
    markStyle,
    highlight,
    marks,
    search,
    follow,
    shown,
    paint = highlightRanges,
    keeping,
    report,
  }: {
    word: string
    anchor: AnchorRect
    /**
     * How far the word has moved since the lookup opened, for text that moves under the popover, like a subtitle line
     * sliding up. `undefined` while the word is not drawn.
     */
    moved?: () => { x: number; y: number } | undefined
    dark: boolean
    /** How much larger than usual it is drawn. */
    textScale: number
    /** Whether a gamepad opened it, so it names the gamepad's buttons rather than keys. */
    byPad?: boolean
    shownIpa: Shown
    shownLabels: Shown
    markStyle: MarkStyle
    /** Covers the looked-up word. `dark` is the page behind it, which picks the colour that shows up there. */
    highlight: { range: Range; dark: boolean } | undefined
    /** Finds the parts of the sentence a context entry's `match` names, to mark instead. */
    marks:
      | {
          rangesOf: (match: ReadonlyArray<string>) => Array<Range>
          /** Where `word` starts inside the copy of a part of the sentence that covers it. */
          offsetIn: (part: string) => number | undefined
          dark: boolean
        }
      | undefined
    /** Unset when `word` cannot be looked up. A route key becomes the default for the rest of this page. */
    search: ((language?: string, target?: string, release?: boolean) => Promise<LookupReply>) | undefined
    /** Look up a `see` word in `language`, a route key. */
    follow: (target: string, language: string | undefined) => Promise<LookupReply>
    /** Called with each reply once it is the one on screen, cached or not. */
    shown: (word: string, reply: LookupReply) => void
    /** Marks the word and the sentence's matched parts. Text the extension draws itself marks them its own way. */
    paint?: Paint
    /** Keeping entries for Anki, while it is on. */
    keeping?: Keeping
    /** Opens the report page, on B. */
    report?: () => void
  } = $props()

  /**
   * `followed` shows only the entries whose lemma is `word`. `scrollTop` and `tab` are where Back left it.
   * `sources` shows those links instead of the entries. `again` asks for `reply` once more. `from` is the side it
   * slides in from.
   */
  type View = {
    word: string
    followed: boolean
    reply: Promise<LookupReply> | undefined
    again?: () => Promise<LookupReply> | undefined
    scrollTop?: number
    tab?: number
    sources?: Array<SourceLink>
    from?: From
  }

  let view = $state.raw<View>(
    untrack(() => ({ word, followed: false, reply: search?.(), again: () => search?.() })),
  )
  /**
   * Set once the first answer is in or 150 ms pass. A fast answer then opens once, where it ends up, instead of a
   * small "Looking up…" below the word that jumps above it when the answer does not fit there.
   */
  const waits = untrack(() => view.reply !== undefined)
  let ready = $state(!waits)
  if (waits) {
    const timer = setTimeout(() => (ready = true), 150)
    void untrack(() => view.reply)?.finally(() => (ready = true))
    onDestroy(() => clearTimeout(timer))
  }
  let history = $state.raw<Array<View>>([])
  /** The split word's tab picked in this view. Kept out of `view`, which would rebuild the reply on every pick. */
  let tab = $state<number>()
  /** The shown view's split word, for A and D. The template splits the reply it renders on its own. */
  let keySplit = $state.raw<Split>()
  /** The parts of the sentence the first entry the popover opens on covers, while the looked-up word is shown; one further down marks nothing. */
  let matched = $state.raw<Array<Range>>([])

  $effect(() => {
    const { word: target, reply, followed } = view
    matched = []
    if (reply === undefined || followed || marks === undefined) {
      return
    }
    let current = true
    void reply.then((result) => {
      const split = shownSplit(result, target, followed, marks.offsetIn)
      const entries = split?.parts[split.opens]?.entries ?? (result.ok ? result.entries : [])
      const match = entries[0]?.match
      if (current && match !== undefined) {
        matched = marks.rangesOf(match)
      }
    })
    return () => {
      current = false
    }
  })
  $effect(() => {
    if (matched.length > 0 && marks !== undefined) {
      return paint(matched, markStyle, marks.dark)
    }
    return highlight === undefined ? undefined : paint([highlight.range], markStyle, highlight.dark)
  })
  /** Lemma → where it is kept, for the shown reply. */
  let kept = $state.raw<Record<string, Kept>>({})
  /** Lemmas of the shown reply that Anki has a card for. Read apart from `kept`, so a slow Anki does not hold it up. */
  let inAnki = $state.raw<Array<string>>([])

  const shownLemmas = (result: LookupReply, target: string, followed: boolean) => [
    ...new Set(shownEntries(result, target, followed).map((entry) => entry.lemma)),
  ]

  /** Counts the reads of `kept`, so an older one that lands late does not replace a newer one. */
  let keptReads = 0

  /** Reads where a view's lemmas are kept. They show unless a newer read lands first. */
  const readKept = ({ reply, word: target, followed }: View) => {
    const read = ++keptReads
    void reply?.then(async (result) => {
      if (keeping === undefined || !result.ok || result.lang === undefined) {
        return
      }
      const states = await keeping.kept(result.lang, shownLemmas(result, target, followed), followed)
      if (read === keptReads) {
        kept = states
      }
    })
  }

  $effect(() => {
    const shown = view
    kept = {}
    inAnki = []
    untrack(() => readKept(shown))
    let current = true
    void shown.reply?.then(async (result) => {
      if (keeping === undefined || !result.ok) {
        return
      }
      const found = await keeping.inAnki(shownLemmas(result, shown.word, shown.followed))
      if (current) {
        inAnki = found
      }
    })
    return () => {
      current = false
    }
  })

  const toggleKeep = async (result: LookupReply, entries: Array<LookupEntry>, entry: number) => {
    if (keeping === undefined || !result.ok || result.lang === undefined || result.server === undefined) {
      return
    }
    const shownView = view
    await keeping.toggle({
      word: shownView.word,
      followed: shownView.followed,
      lang: result.lang,
      server: result.server,
      released: result.held?.includes(routeKey({ lang: result.lang, url: result.server })) === true,
      entries,
      entry,
    })
    // Whatever is shown now, as Back may have brought the same word back while it was kept.
    readKept(view)
  }

  let scroller: HTMLElement | undefined
  const shownScroller = (): HTMLElement | undefined => (scroller?.isConnected ? scroller : undefined)

  let element = $state<HTMLElement>()
  let place = $state<{ top: number; left: number; side: Side; maxHeight?: number }>({
    top: 0,
    left: 0,
    side: "below",
  })
  /** Set once the content would scroll at the normal width. It stays set, so the popover does not jump back. */
  let wide = $state(false)
  /** Set by the first followed link, so the popover no longer moves away from the cursor. It only grows from then on. */
  let lock = $state<{ side: Side; minHeight: number }>()
  /** Bound routes from the last reply. */
  let languages = $state.raw<Array<BoundRoute>>([])
  /** Keys of the ones a word from this private place goes to only when the user picks one. */
  let held = $state.raw<Array<string>>([])
  /** With any held back the footer shows even one language, as picking it is the only way to ask it. */
  const hasFooter = $derived(languages.length > 1 || held.length > 0)
  /** The route key the footer marks: the one being looked up, then the one that answered. */
  let footerLanguage = $state<string>()
  /** The route key that answered, which the footer moves off as another language is picked. */
  let shownKey: string | undefined
  const audio = new AudioPlayer()
  onDestroy(audio.stop)
  /** How far the word has moved, which the popover moves with. */
  let shift = $state({ x: 0, y: 0 })
  /**
   * For a word that moves, the side picked when the popover is first placed, which it keeps rather than jumping over the
   * word. It is picked for a popover at full height, as the reply that grows it can come after the word has moved.
   */
  let movingSide: Side | undefined
  const shownAnchor = $derived({
    top: anchor.top + shift.y,
    bottom: anchor.bottom + shift.y,
    left: anchor.left + shift.x,
    right: anchor.right + shift.x,
  })

  /** The height as laid out, before any transform. `offsetHeight` rounds it, and a lock on that grows the popover by a hair. */
  const heightOf = (popover: HTMLElement): number => parseFloat(getComputedStyle(popover).height)

  const reposition = () => {
    if (element === undefined) {
      return
    }
    const root = document.scrollingElement
    const content = shownScroller()
    // Only the scroller shrinks under the cap, so what it hides is what the popover would grow by.
    const height =
      element.offsetHeight + (content === undefined ? 0 : content.scrollHeight - content.clientHeight)
    const viewport = {
      width: root?.clientWidth ?? window.innerWidth,
      height: root?.clientHeight ?? window.innerHeight,
    }
    if (moved !== undefined) {
      movingSide ??= pickSide(
        shownAnchor,
        { width: element.offsetWidth, height: Infinity },
        viewport,
        textScale,
      )
    }
    place = placePopover(
      shownAnchor,
      { width: element.offsetWidth, height: Math.max(height, lock?.minHeight ?? 0) },
      viewport,
      lock?.side ?? movingSide,
      textScale,
    )
    if (place.maxHeight !== undefined && height > place.maxHeight) {
      wide = true
    }
    // Back can shrink the content, and Back sits where the cursor is.
    if (lock !== undefined && heightOf(element) > lock.minHeight) {
      lock = { ...lock, minHeight: heightOf(element) }
    }
  }

  $effect(() => {
    if (element === undefined) {
      return
    }
    const observer = new ResizeObserver(reposition)
    observer.observe(element)
    window.addEventListener("resize", reposition)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", reposition)
    }
  })

  $effect(() => {
    if (moved === undefined) {
      return
    }
    // Text can move without an event, like a subtitle line sliding up, so this checks every frame.
    let frame = requestAnimationFrame(function follow() {
      const now = moved()
      if (now !== undefined && (now.x !== shift.x || now.y !== shift.y)) {
        shift = now
        reposition()
      }
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  })

  // Runs before the rendered reply is in the document, where setting a scroll position does nothing.
  const restoreScroll = (target: HTMLElement) => {
    scroller = target
    const top = untrack(() => view.scrollTop)
    if (top !== undefined) {
      const frame = requestAnimationFrame(() => {
        target.scrollTop = top
      })
      return () => cancelAnimationFrame(frame)
    }
  }

  /** Stops the popover moving away from the cursor once the content starts changing under it. */
  const lockPlace = () => {
    lock ??= { side: place.side, minHeight: element === undefined ? 0 : heightOf(element) }
  }

  const followLink = (target: string, language: string | undefined) => {
    dropSwitch()
    lockPlace()
    history = [...history, { ...view, scrollTop: scroller?.scrollTop, tab }]
    view = {
      word: target,
      followed: true,
      reply: follow(target, language),
      again: () => follow(target, language),
      from: "right",
    }
    tab = undefined
  }

  const openSources = (links: Array<SourceLink>) => {
    dropSwitch()
    lockPlace()
    history = [...history, { ...view, scrollTop: scroller?.scrollTop, tab }]
    view = { ...view, scrollTop: undefined, sources: links, from: "right" }
  }

  const pickTab = (next: number) => {
    lockPlace()
    const from = tab ?? keySplit?.opens
    tab = next
    const target = shownScroller()
    if (target !== undefined) {
      target.scrollTop = 0
      const runLeft = keySplit !== undefined && partsRunLeft(keySplit)
      slideIn(target, from === undefined ? undefined : runLeft ? sideOf(next, from) : sideOf(from, next))
    }
  }

  /** Looks the shown view's word up once more, as after the user answered a server's policy change. */
  const askAgain = () => {
    dropSwitch()
    view = { ...view, reply: view.again?.(), scrollTop: undefined, from: undefined }
    tab = undefined
  }

  const goBack = () => {
    dropSwitch()
    view = { ...(history.at(-1) ?? view), from: "left" }
    tab = view.tab
    history = history.slice(0, -1)
  }

  /** Counts the switches, so only the last one picked replaces the view. */
  let switches = 0
  /** Set while a picked language loads, so a reply that lands meanwhile does not mark another one in the footer. */
  let switching = false
  /**
   * Set once a picked language takes a moment to load. The footer marks it already, so the reply still shown dims, or
   * it would pass for its answer.
   */
  let outdated = $state(false)
  const OUTDATED_MS = 150
  let outdatedTimer: ReturnType<typeof setTimeout> | undefined

  const endSwitch = () => {
    switching = false
    outdated = false
    clearTimeout(outdatedTimer)
  }
  onDestroy(() => clearTimeout(outdatedTimer))

  /** Another view replaces the shown one, so a switch still loading no longer does. */
  const dropSwitch = () => {
    switches++
    endSwitch()
  }

  /**
   * `release` is for a click on one shown as held back, which may then get this word. Never for a key, nor for one that
   * did not show as held back.
   * The shown reply stays until the new one is in, so the popover does not flash "Looking up…" in between.
   */
  const switchLanguage = (target: string, release = false) => {
    const from = view
    const index = (key: string | undefined) => languages.findIndex((route) => route.key === key)
    footerLanguage = target
    // One already dimmed stays so, as the language picked before never came.
    if (!switching) {
      outdatedTimer = setTimeout(() => (outdated = true), OUTDATED_MS)
    }
    switching = true
    const reply = search?.(target, from.word, release)
    const switch_ = ++switches
    void reply?.then(() => {
      if (switch_ === switches) {
        endSwitch()
        tab = undefined
        view = {
          ...from,
          reply,
          again: () => search?.(target, from.word, release),
          scrollTop: undefined,
          from: sideOf(index(shownKey), index(target)),
        }
      }
    })
  }

  // Only while this view is up, since a replaced view's reply can land after the new one's.
  $effect(() => {
    const { word: target, reply } = view
    let current = true
    void reply?.then((result) => {
      if (current) {
        shown(target, result)
      }
    })
    return () => {
      current = false
    }
  })

  $effect(() => {
    const reply = view.reply
    void reply?.then((result) => {
      if (view.reply !== reply) {
        return
      }
      languages = result.languages
      held = result.held ?? []
      shownKey = shownLanguage(result)
      if (!switching) {
        footerLanguage = shownLanguage(result)
      }
    })
  })

  $effect(() => {
    const { reply, word: target, followed } = view
    keySplit = undefined
    let current = true
    void reply?.then((result) => {
      if (current) {
        keySplit = shownSplit(result, target, followed, marks?.offsetIn)
      }
    })
    return () => {
      current = false
    }
  })

  let languageBar = $state<LanguageBar>()
  let segmentTabs = $state<SegmentTabs>()

  /** Slides a view's content in as it shows. */
  const arrive = (content: HTMLElement) =>
    slideIn(
      content,
      untrack(() => view.from),
    )

  /** The language `step` goes to. Never one held back, so no key sends a word out of a private place by accident. */
  const languageAfter = (step: 1 | -1): BoundRoute | undefined => {
    const open = languages.filter(({ key }) => !held.includes(key))
    const next = steppedLanguage(open, footerLanguage, step)
    return next?.key === footerLanguage ? undefined : next
  }

  /** Wraps around. False while the footer is not shown, so the key reaches the page. */
  const stepLanguage = (step: 1 | -1): boolean => {
    const next = languageAfter(step)
    if (!hasFooter || view.sources !== undefined || view.reply === undefined || next === undefined) {
      return false
    }
    languageBar?.press(step)
    switchLanguage(next.key)
    return true
  }

  /** Wraps around, skipping parts without entries. */
  const stepSegment = (step: 1 | -1): boolean => {
    if (keySplit === undefined || view.sources !== undefined) {
      return false
    }
    const next = steppedTab(keySplit, tab ?? keySplit.opens, step)
    if (next === undefined) {
      return false
    }
    segmentTabs?.press(step)
    pickTab(next)
    return true
  }

  $effect(() =>
    listenForKeys({
      scroller: shownScroller,
      stepSegment,
      stepLanguage,
      play: audio.play,
      keeps: keeping !== undefined,
      report,
    }),
  )
</script>

{#snippet heldNote(result: LookupReply)}
  {#if hasHeld(result)}
    <p class="text-muted-foreground px-2.5 pb-2 text-pretty">
      This is a private place, so other servers are not asked. Pick one below to send it this word.
    </p>
  {/if}
{/snippet}

<!-- Its own direction, as the page's would mirror half of it. Text in another direction says so itself. -->
<div
  bind:this={element}
  dir="ltr"
  class={[
    "dict-popover bg-popover text-popover-foreground fixed flex flex-col rounded-lg border font-sans text-sm shadow-lg",
    !ready && "dict-popover-waiting",
    dark && "dark",
    wide && "wide",
  ]}
  style:--popover-scale={textScale}
  style:top="{place.top}px"
  style:left="{place.left}px"
  style:transform-origin="{(shownAnchor.left + shownAnchor.right) / 2 - place.left}px {place.side === 'below'
    ? '0'
    : '100%'}"
  style:max-height={place.maxHeight === undefined ? undefined : `${place.maxHeight}px`}
  style:min-height={lock === undefined || place.maxHeight === undefined
    ? undefined
    : `${Math.min(lock.minHeight, place.maxHeight)}px`}
  role="dialog"
  aria-label="Dictionary lookup"
>
  {#if history.length > 0}
    <BackBar back={goBack} />
  {/if}
  {#if view.reply === undefined}
    <p class="text-muted-foreground px-2.5 py-2">
      {view.word === ""
        ? "No word found here. Select one and try again."
        : "That selection is too long. Select a word or a short phrase."}
    </p>
  {:else}
    <div
      class={[
        "flex min-h-0 flex-col",
        outdated && "opacity-40 transition-opacity duration-120 motion-reduce:transition-none",
      ]}
      aria-busy={outdated || undefined}
    >
      <!-- Every view gets its own scroller, starting from its own position. -->
      {#key view}
        {#await view.reply}
          <p class="text-muted-foreground px-2.5 py-2" role="status">
            Looking up {view.word}…
          </p>
        {:then result}
          {@const entries = shownEntries(result, view.word, view.followed)}
          {@const split = shownSplit(result, view.word, view.followed, marks?.offsetIn)}
          {@const shownTab = split === undefined ? undefined : (tab ?? split.opens)}
          {#if view.sources !== undefined}
            <div
              {@attach restoreScroll}
              {@attach fadeMore}
              {@attach arrive}
              data-popover-scroll
              class="relative flex min-h-0 flex-col overflow-y-auto overscroll-contain px-2.5 py-2"
            >
              <SourceList links={view.sources} />
            </div>
          {:else if !result.ok && result.review !== undefined}
            <LegalReview review={result.review} again={askAgain} scroller={restoreScroll} />
          {:else if !result.ok}
            <p {@attach arrive} class="relative text-destructive px-2.5 py-2 wrap-anywhere" role="alert">
              {errorText(result.error)}
            </p>
            {@render heldNote(result)}
          {:else if entries.length === 0}
            <p {@attach arrive} class="relative text-muted-foreground px-2.5 py-2 wrap-anywhere">
              {result.tried.length === 0 && hasHeld(result)
                ? `${view.word} was not looked up.`
                : missText(
                    view.word,
                    result.languages.filter(({ key }) => result.tried.includes(key)),
                    [...result.languages, ...result.paused],
                  )}
            </p>
            {@render heldNote(result)}
            {#if result.paused.length > 0}
              {@const note = pausedNote(result.paused)}
              <div class="flex items-center gap-3 px-2.5 pb-2">
                <p class="text-muted-foreground min-w-0 flex-1 wrap-anywhere">
                  Not checked in {note.languages}, paused until you review {note.servers}.
                </p>
                <button
                  type="button"
                  class="hover:bg-accent inline-flex h-7 shrink-0 cursor-pointer items-center rounded-md border px-2.5 text-xs font-medium"
                  onclick={() => openServers(note.review)}
                >
                  Review
                </button>
              </div>
            {/if}
          {:else}
            {@const tabEntries =
              split === undefined || shownTab === undefined
                ? entries
                : (split.parts[shownTab]?.entries ?? [])}
            {@const links = sourceLinks(tabEntries, result.sources, result.lang)}
            {#if split !== undefined && shownTab !== undefined}
              <SegmentTabs bind:this={segmentTabs} {split} tab={shownTab} pick={pickTab} {byPad} />
            {/if}
            <div
              {@attach restoreScroll}
              {@attach fadeMore}
              {@attach arrive}
              data-popover-scroll
              role={split === undefined ? undefined : "tabpanel"}
              class="relative flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain px-2.5 py-2"
            >
              <EntryList
                {byPad}
                entries={tabEntries}
                language={shownLanguage(result)}
                server={result.server}
                labels={result.labels}
                showIpa={isShownIn(shownIpa, result.lang)}
                showLabels={isShownIn(shownLabels, result.lang)}
                {audio}
                follow={followLink}
                sources={links.length > 0 ? () => openSources(links) : undefined}
                whole={split === undefined || shownTab === undefined ? 0 : wholeOnTop(split, shownTab)}
                keep={keeping === undefined
                  ? undefined
                  : {
                      state: (entry) => keepState(kept, inAnki, entry.lemma),
                      toggle: (listed, index) => void toggleKeep(result, listed, index),
                    }}
              />
            </div>
          {/if}
        {/await}
      {/key}
    </div>
    <!-- Outside the view, so it stays while another language loads and scrolls from where it was. -->
    {#if hasFooter && view.sources === undefined}
      <LanguageBar
        bind:this={languageBar}
        {languages}
        {held}
        steps={languageAfter(1) !== undefined}
        shown={footerLanguage}
        pick={(key) => switchLanguage(key, held.includes(key))}
        {byPad}
      />
    {/if}
  {/if}
</div>
