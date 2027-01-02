/** Word lookup on a page: the popover, the session it searches with, and the subtitles that open it. */
import { createKeeping } from "$lib/anki/keep"
import { openReport, sendShownLookup, type LookupReply } from "$lib/messages"
import {
  PRIVATE_KEYS,
  getAnkiEnabled,
  getMarkStyle,
  getPadTextScale,
  getShownIpa,
  getShownLabels,
  getTextScale,
  getTheme,
  getWordMarks,
} from "$lib/storage"
import { isDark } from "$lib/theme"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { createCuts, isSamePlace } from "./page/cuts"
import { watchAltHold } from "./page/hold"
import { listenWhileValid } from "./listen"
import { MAX_WORD_CHARS, selectedText, wordAt, type AnchorRect, type WordHit } from "./page/pick"
import { isDarkBehind } from "./page/scheme"
import { watchTouchSelection } from "./page/select"
import { sentenceAround, type Sentence } from "./page/sentence"
import { markWord } from "./page/word-marks"
import { createPopoverHost } from "./popover/mount"
import { createSession } from "./session"
import type { Subtitles, SubtitlesOptions } from "./subtitles/controller"
import { forgetMarks, keepMarks } from "./subtitles/kept-marks"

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
  /** Counts the popovers opened and closed, so an answer that lands late is known as one. */
  let opens = 0
  /** The language each word marked on the page was marked in. */
  const markedIn = new Map<string, string>()
  let subtitles: Subtitles | undefined
  const session = createSession()
  const cuts = createCuts(ctx)
  const popover = createPopoverHost(ctx, css)
  popover.onClose(() => {
    shownRange = undefined
    opens++
  })

  /**
   * Shows `word` on the page with the marks of `reply`. Without any, those it has stay, unless the answer is from
   * another language: a second Russian dictionary, or one without the word, says nothing about the first one's accent.
   */
  const showMarks = async (range: Range, word: string, reply: LookupReply & { ok: true }) => {
    const language = reply.lang?.split("_")[0]
    const isSilent = reply.marked === undefined && (language === undefined || language === markedIn.get(word))
    if (isSilent || !(await getWordMarks())) {
      return
    }
    const isMarked = markWord(range, word, reply.marked)
    keepMarks(range, word, isMarked ? reply.marked : undefined)
    if (isMarked && language !== undefined) {
      markedIn.set(word, language)
    }
  }

  const open = (
    word: string,
    anchor: AnchorRect,
    element: Element | null,
    /** Covers `word` when it is the one under the cursor, to mark it on the page. */
    range: Range | undefined,
    context: Sentence | undefined,
    /** The language the text is known to be in, like a subtitle track's. */
    known?: string,
    /** Whether a gamepad asked for it, likely from further away than a keyboard would. */
    byPad = false,
  ) => {
    shownRange = range
    const thisOpen = ++opens
    const letter = range === undefined || byPad ? 0 : cuts.pointedLetter({ word, range })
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
            : { rangesOf: context.rangesOf, offsetIn: context.offsetIn, dark: isDarkBehind(element) },
        search:
          word === "" || word.length > MAX_WORD_CHARS
            ? undefined
            : async (language?: string, target: string = word, release: boolean = false) => {
                if (language !== undefined) {
                  // One held back in a private place is picked for this word only.
                  if (!release) {
                    session.pin(language)
                  }
                  cuts.forget()
                }
                const answered =
                  range === undefined || language !== undefined || target !== word
                    ? undefined
                    : cuts.answerTo({ word, range })
                if (answered !== undefined) {
                  return answered
                }
                const reply = await session.search(
                  target,
                  element,
                  language,
                  // The sentence is around `word`, not around a followed link.
                  target === word && context !== undefined
                    ? { text: context.text, at: context.at }
                    : undefined,
                  known,
                  release,
                )
                if (target === word && range !== undefined && range === shownRange) {
                  cuts.learn({ word, range }, reply, context)
                  const own = cuts.corrected({ word, anchor, element, range }, letter)
                  if (own.range !== range) {
                    const around = sentenceAround(own.range, own.word, known ?? session.locale())
                    void open(own.word, own.anchor, element, own.range, around, known, byPad)
                  }
                }
                const marking = range ?? context?.wordRange()
                if (target === word && reply.ok && marking !== undefined && thisOpen === opens) {
                  await showMarks(marking, word, reply)
                }
                return reply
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
    lookUp: ({ word, anchor, element, range }: WordHit, lang: string, byPad: boolean) =>
      // A track may not say its language.
      void open(
        word,
        anchor,
        element,
        range,
        sentenceAround(range, word, lang),
        lang.split("-")[0] || undefined,
        byPad,
      ),
    isShown: ({ range }: WordHit) => popover.isOpen() && isSamePlace(shownRange, range),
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
    wordAt: (x, y) => {
      const hit = wordAt(x, y, session.locale())
      return hit && cuts.corrected(hit)
    },
    isOverPopover: popover.isAt,
    popoverScroller: popover.scroller,
    popoverSideways: popover.sideways,
    show: ({ word, anchor, element, range }) => {
      // It is open already on the word of the piece the hold started on.
      if (!popover.isOpen() || !isSamePlace(shownRange, range)) {
        void open(word, anchor, element, range, sentenceAround(range, word, session.locale()))
      }
    },
    close: popover.close,
  })
  watchTouchSelection(ctx, {
    isEnabled,
    isOnPopover: popover.contains,
    selected: () => selectedText(session.locale()),
    textScale: getTextScale,
    show: ({ word, element, context }, anchor) => void open(word, anchor, element, undefined, context),
  })
  listenWhileValid(ctx, browser.storage.onChanged, (changes) => {
    // A server's sentence setting and the private places decide what an answer was based on. The order decides which
    // language it came from. Answers also carry the footer's names and the paused servers they skipped.
    if (
      ["servers", "serverByLang", ...PRIVATE_KEYS, "languageOrder", "chipNames", "serverIssues"].some(
        (key) => key in changes,
      )
    ) {
      session.clearReplies()
      cuts.forget()
    }
    if ("wordMarks" in changes) {
      forgetMarks()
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
