/** Word lookup on a page: the popover, the session it searches with, and the subtitles that open it. */
import { createKeeping } from "$lib/anki/keep"
import { openReport, sendShownLookup } from "$lib/messages"
import {
  getAnkiEnabled,
  getMarkStyle,
  getPadTextScale,
  getShownIpa,
  getShownLabels,
  getTextScale,
  getTheme,
} from "$lib/storage"
import { isDark } from "$lib/theme"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { watchAltHold } from "./page/hold"
import { listenWhileValid } from "./listen"
import { MAX_WORD_CHARS, selectedText, wordAt, type AnchorRect, type WordHit } from "./page/pick"
import { isDarkBehind } from "./page/scheme"
import { watchTouchSelection } from "./page/select"
import { sentenceAround, type Sentence } from "./page/sentence"
import { createPopoverHost } from "./popover/mount"
import type { LetterSpan } from "./popover/reply"
import { createSession } from "./session"
import type { Subtitles, SubtitlesOptions } from "./subtitles/controller"

/** How far `range` moves from where it is now, or `undefined` while it is not drawn. */
const movesOf = (range: Range): (() => { x: number; y: number } | undefined) => {
  const from = range.getBoundingClientRect()
  return () => {
    if (range.getClientRects().length === 0) {
      return undefined
    }
    const now = range.getBoundingClientRect()
    return { x: now.left - from.left, y: now.top - from.top }
  }
}

export type LookupOptions = {
  /** Word lookup as a whole. Without it subtitles are the site's own. */
  isEnabled: () => boolean
  /** The popover's styles, for a page that does not load them into its shadow root itself. */
  css?: string
}

/**
 * Sets up lookup on the page, with holding Alt over a word or selecting it by touch to look it up. A press outside the
 * popover or Escape closes it, and a change to the servers or languages drops the answers kept so far.
 */
export const createLookup = (ctx: ContentScriptContext, { isEnabled, css }: LookupOptions) => {
  /** Covers the word the popover is open on, when it is the one under the cursor. */
  let shownRange: Range | undefined
  /** The letters of that word the popover opened on, when it was cut across several words. */
  let shownSpan: LetterSpan | undefined
  let subtitles: Subtitles | undefined
  const session = createSession()
  const popover = createPopoverHost(ctx, css)
  popover.onClose(() => {
    shownRange = undefined
    shownSpan = undefined
  })
  const isOpenOn = ({ letter }: WordHit) =>
    shownSpan === undefined || (shownSpan.from <= letter && letter < shownSpan.to)

  const open = (
    word: string,
    anchor: AnchorRect,
    element: Element | null,
    /** Covers `word` when it is the one under the cursor, to mark it on the page. */
    range: Range | undefined,
    /** Which letter of `word` was pointed at, from 0. Unset for a selection. */
    letter: number | undefined,
    context: Sentence | undefined,
    /** The language the text is known to be in, like a subtitle track's. */
    known?: string,
    /** Whether a gamepad asked for it, likely from further away than a keyboard would. */
    byPad = false,
  ) => {
    shownRange = range
    shownSpan = undefined
    // Measured now, as the popover opens only once the settings are read, and subtitles can move by then.
    const moved = range === undefined ? undefined : movesOf(range)
    return popover.show(async () => {
      const [theme, textScale, shownIpa, shownLabels, markStyle, ankiEnabled] = await Promise.all([
        getTheme(),
        byPad ? getPadTextScale() : getTextScale(),
        getShownIpa(),
        getShownLabels(),
        getMarkStyle(),
        getAnkiEnabled(),
      ])
      return {
        word,
        letter,
        anchor,
        dark: isDark(theme),
        textScale,
        byPad,
        shownIpa,
        shownLabels,
        markStyle,
        highlight: range === undefined ? undefined : { range, dark: isDarkBehind(element) },
        marks:
          context === undefined
            ? undefined
            : {
                rangesOf: context.rangesOf,
                offsetIn: context.offsetIn,
                partAt: context.partAt,
                dark: isDarkBehind(element),
              },
        openedOn: (span: LetterSpan | undefined) => {
          shownSpan = span
        },
        search:
          word === "" || word.length > MAX_WORD_CHARS
            ? undefined
            : (language?: string, target: string = word) => {
                if (language !== undefined) {
                  session.pin(language)
                }
                return session.search(
                  target,
                  element,
                  language,
                  // The sentence is around `word`, not around a followed link.
                  target === word && context !== undefined
                    ? { text: context.text, at: context.at }
                    : undefined,
                  known,
                )
              },
        follow: (target: string, language: string | undefined) =>
          session.search(target, element, language, undefined, known),
        shown: sendShownLookup,
        paint: element === null ? undefined : subtitles?.markFor(element),
        // Subtitles move, like a line sliding up as the next one starts.
        moved: element !== null && subtitles?.holds(element) === true ? moved : undefined,
        keeping: ankiEnabled
          ? createKeeping(context === undefined ? undefined : { text: context.text, at: context.at })
          : undefined,
        report: openReport,
      }
    })
  }

  const subtitleOptions: SubtitlesOptions = {
    isEnabled,
    lookUp: ({ word, anchor, element, range, letter }: WordHit, lang: string, byPad: boolean) =>
      // A track may not say its language.
      void open(
        word,
        anchor,
        element,
        range,
        letter,
        sentenceAround(range, word, lang),
        lang.split("-")[0] || undefined,
        byPad,
      ),
    isShown: (hit: WordHit) =>
      popover.isOpen() &&
      shownRange?.startContainer === hit.range.startContainer &&
      shownRange.startOffset === hit.range.startOffset &&
      isOpenOn(hit),
    isOpen: () => popover.isOpen() || popover.isOpening(),
    close: popover.close,
  }

  ctx.addEventListener(
    window,
    "pointerdown",
    (event) => {
      // A click on another subtitle word replaces the popover rather than closing it, so the video stays paused.
      if (popover.isOpen() && !popover.contains(event) && subtitles?.contains(event) !== true) {
        subtitles?.keepClosingPress(event)
        popover.close()
      }
    },
    { capture: true },
  )
  ctx.addEventListener(
    window,
    "keydown",
    (event) => {
      if (event.key === "Escape") {
        // Kept from the page, which would act on it too, like YouTube's player. Leaving fullscreen is up to the browser.
        if (popover.isOpen() || popover.isOpening()) {
          event.stopPropagation()
          event.preventDefault()
        }
        popover.close()
      }
    },
    { capture: true },
  )
  watchAltHold(ctx, {
    isEnabled,
    wordAt: (x, y) => wordAt(x, y, session.locale()),
    isOverPopover: popover.isAt,
    popoverScroller: popover.scroller,
    popoverSideways: popover.sideways,
    show: ({ word, anchor, element, range, letter }) =>
      void open(word, anchor, element, range, letter, sentenceAround(range, word, session.locale())),
    isOpenOn,
    close: popover.close,
  })
  watchTouchSelection(ctx, {
    isEnabled,
    isOnPopover: popover.contains,
    selected: () => selectedText(session.locale()),
    textScale: getTextScale,
    show: ({ word, element, context }, anchor) =>
      void open(word, anchor, element, undefined, undefined, context),
  })
  listenWhileValid(ctx, browser.storage.onChanged, (changes) => {
    // A server's sentence setting and the blocked sites decide what an answer was based on. The order decides which
    // language it came from. Answers also carry the footer's names and the paused servers they skipped.
    if (
      ["servers", "serverByLang", "contextSites", "languageOrder", "chipNames", "serverIssues"].some(
        (key) => key in changes,
      )
    ) {
      session.clearReplies()
    }
  })

  return {
    open,
    session,
    /** What subtitles need to open lookups from their words. */
    subtitleOptions,
    /** Lets `shown` mark the looked-up word and play its video again once the popover closes. */
    useSubtitles: (shown: Subtitles) => {
      subtitles = shown
      popover.onClose(shown.popoverClosed)
    },
  }
}

export type Lookup = ReturnType<typeof createLookup>
