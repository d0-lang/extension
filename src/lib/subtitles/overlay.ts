/** The cue shown inside the player, in the page's own DOM so a word's sentence and Alt work on it as on any text. */
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import type { SubtitleSettings } from "$lib/storage"
import { createRows, type Place, type Shown } from "$lib/subtitles/rows"
import rowsCss from "$lib/subtitles/rows.css?inline"
import type { WordHit } from "../page/pick"
import { letterAt, type TextRun } from "../page/text"
import { isFromUser } from "../page/user-input"
import { highlightRanges, type Paint } from "../popover/highlight"
import { safeArea, shiftInto } from "./area"
import { cutAtRanges } from "./cut"
import { dragToMove } from "./drag"
import { joint } from "./lines"
import type { Host } from "./host"
import css from "./overlay.css?inline"

const STYLE_ID = "dadict-captions-style"

/** Of the player's height, like YouTube's own captions. */
const SIZE_RATIO = 0.045
const MIN_SIZE_PX = 14
const MAX_SIZE_PX = 44

/** Kept from the player, which would take them as play, pause, fullscreen or a drag. */
const SWALLOWED = [
  "pointerdown",
  "pointerup",
  "mousedown",
  "mouseup",
  "click",
  "dblclick",
  "touchstart",
  "touchend",
]

/** What of a translation shows, and its language. */
export type Translation = { cue: Shown; lang: string }

export type Overlay = {
  player: HTMLElement
  host: Host
  /** The subtitles' own element in the player. */
  element: HTMLElement
  /**
   * A cue, lines apart with `\n`, with the row the cue before ended on above it. `undefined` hides the overlay until
   * the next cue. When the cue before is the one showing, that row slides up and keeps its words, so a lookup on one
   * stays open. `translation` shows at the other edge of the player, away from the cue.
   */
  show: (cue: Shown | undefined, lang: string, translation?: Translation) => void
  /** The cue showing and its language, with the cue before only while it shows above. */
  shown: () => { cue: Shown; lang: string } | undefined
  contains: (event: Event) => boolean
  /** Whether `node` is in the subtitles. */
  holds: (node: Node) => boolean
  /**
   * Tints the words on the spans that hold them, so the tint is as tall as the line's background whatever font
   * draws them. A word the range only partly covers is cut in two at the range's edge first. The underline is a
   * highlight, which sits on the baseline in any font.
   */
  mark: Paint
  /** Puts the subtitles back where they start, after a drag. */
  resetPosition: () => void
  /** Keeps the subtitles where they are, and the player's controls hidden, while a lookup of one of their words is open. */
  hold: (held: boolean) => void
  /** Whether the word `hit` is under the mark now. */
  isMarked: (hit: WordHit) => boolean
  /** The text under the mark, like a phrase the lookup matched, when the mark covers `part`. */
  markedText: (part: Element) => string | undefined
  remove: () => void
}

/**
 * Hides what the player draws its own subtitles in, its shade and what is in their way while the overlay is in it, and
 * its controls during a lookup. The controls go without the player's transition, which would show them for its length
 * first.
 */
const hostCss = ({ ownSubtitles, ownControls, ownShade, inTheWay }: Host): string => {
  const subtitles = `:has(> [data-dadict-captions]) :is(${ownSubtitles}) { display: none !important; }`
  const shaded = `:has(> [data-dadict-captions]) :is(${ownShade})`
  const shade = `${shaded}, ${shaded}::before, ${shaded}::after { background: none !important; }`
  // Hidden in place, so the controls beside it do not move.
  const way = `:has(> [data-dadict-captions]) :is(${inTheWay}) { visibility: hidden !important; }`
  const controls = `:has(> [data-dadict-captions][data-held]) :is(${ownControls}) { visibility: hidden !important; transition: none !important; }`
  return (
    (ownSubtitles === undefined ? "" : subtitles) +
    (ownShade === undefined ? "" : shade) +
    (inTheWay === undefined ? "" : way) +
    (ownControls === undefined ? "" : controls)
  )
}

const addStyle = (host: Host) => {
  if (document.getElementById(STYLE_ID) === null) {
    const style = document.createElement("style")
    style.id = STYLE_ID
    style.textContent = rowsCss + css + hostCss(host)
    document.head.append(style)
  }
}

/** The text nodes of `element`, in order, without empty ones. */
const textsOf = (element: HTMLElement): Array<Text> => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const texts: Array<Text> = []
  while (walker.nextNode()) {
    texts.push(walker.currentNode as Text)
  }
  return texts.filter((text) => text.data !== "")
}

/**
 * From the start of `element`'s text to its end, inside its text nodes, as a word's own text node would give. A
 * reading's characters are in a span of their own inside the word.
 */
const textRangeOf = (element: HTMLElement): Range | undefined => {
  const texts = textsOf(element)
  const first = texts[0]
  const last = texts.at(-1)
  if (first === undefined || last === undefined) {
    return undefined
  }
  const range = document.createRange()
  range.setStart(first, 0)
  range.setEnd(last, last.length)
  return range
}

/** Whether `range` covers some of `part`'s text, not only touches it. */
const overlaps = (range: Range, part: HTMLElement): boolean => {
  const whole = textRangeOf(part)
  if (whole === undefined) {
    return false
  }
  return (
    range.compareBoundaryPoints(Range.END_TO_START, whole) < 0 &&
    range.compareBoundaryPoints(Range.START_TO_END, whole) > 0
  )
}

const isCovered = (part: Element | undefined, ranges: ReadonlyArray<Range>): boolean =>
  part instanceof HTMLElement &&
  part.dataset.word !== undefined &&
  ranges.some((range) => overlaps(range, part))

/** The words `ranges` cover in `root`, and what is between two of them on a line. */
const coveredParts = (root: HTMLElement, ranges: ReadonlyArray<Range>): Array<HTMLElement> =>
  [...root.querySelectorAll("[data-line]")].flatMap((line) => {
    const parts = [...line.children]
    return parts.filter(
      (part, index): part is HTMLElement =>
        isCovered(part, ranges) ||
        (part instanceof HTMLElement &&
          part.dataset.word === undefined &&
          isCovered(parts[index - 1], ranges) &&
          isCovered(parts[index + 1], ranges)),
    )
  })

/** Tints the words `ranges` cover in `root` until the returned function is called. */
const tint = (root: HTMLElement, ranges: ReadonlyArray<Range>): (() => void) => {
  const parts = coveredParts(root, ranges)
  for (const part of parts) {
    part.dataset.mark = "tint"
  }
  return () => {
    for (const part of parts) {
      delete part.dataset.mark
    }
  }
}

/** The letter of `word` at `x`, `y`, from 0. */
const letterOn = (word: HTMLElement, x: number, y: number): number => {
  const run: TextRun = { text: "", nodes: [] }
  for (const node of textsOf(word)) {
    run.nodes.push({ node, start: run.text.length })
    run.text += node.data
  }
  return letterAt(run, 0, run.text.length, x, y)
}

/**
 * A click on `word`, which holds a reading's characters in a span of their own when it has one. Without `point`, as
 * with a gamepad, it is on the first letter.
 */
export const hitOn = (word: HTMLElement, point?: { x: number; y: number }): WordHit | undefined => {
  const range = textRangeOf(word)
  if (range === undefined) {
    return undefined
  }
  const { top, bottom, left, right } = range.getBoundingClientRect()
  return {
    word: range.toString(),
    anchor: { top, bottom, left, right },
    element: word,
    range,
    letter: point === undefined ? 0 : letterOn(word, point.x, point.y),
  }
}

/**
 * Removes the overlays and style an earlier run of the content script left on the page, so the style is this run's.
 * Firefox drops a reloaded extension's scripts without running their cleanup.
 */
export const removeLeftovers = () => {
  for (const root of document.querySelectorAll("[data-dadict-captions], [data-dadict-translation]")) {
    root.remove()
  }
  document.getElementById(STYLE_ID)?.remove()
}

/**
 * Adds the overlay to `player`, which hides the player's own subtitles while it is there.
 * Dragging its text moves it around the player's safe area.
 */
export const createOverlay = (
  ctx: ContentScriptContext,
  player: HTMLElement,
  host: Host,
  onWord: (hit: WordHit) => void,
  settings: SubtitleSettings,
): Overlay => {
  addStyle(host)
  const root = document.createElement("div")
  root.dataset.dadictCaptions = ""
  root.dataset.position = settings.position
  root.hidden = true
  const hint = document.createElement("div")
  hint.dataset.dadictTranslation = ""
  hint.hidden = true
  player.append(root, hint)
  /** Sets a property both the subtitles and the translation are sized or placed by. */
  const setProperty = (name: string, value: string) => {
    root.style.setProperty(name, value)
    hint.style.setProperty(name, value)
  }

  /** Puts the translation at the edge of the player further from the subtitles, wherever they were dragged. */
  const sideTranslation = () => {
    if (root.hidden || hint.hidden) {
      return
    }
    const box = root.getBoundingClientRect()
    const area = player.getBoundingClientRect()
    hint.dataset.side = box.top + box.bottom > area.top + area.bottom ? "top" : "bottom"
  }

  /** Where the viewer dragged the subtitles, in fractions of the player's size from where they start. */
  let chosen = { x: 0, y: 0 }
  /** Whether the viewer dragged the subtitles, which then stay where they were dragged to. */
  let dragged = false
  /** Where the creator put the cue showing, when that is not where the track's cues mostly are. */
  let creatorPlace: Place | undefined
  /** Where they are: `chosen`, or the creator's place, moved as little as keeps the cue in the safe area. */
  let placed = chosen
  const moveTo = (offset: { x: number; y: number }) => {
    placed = offset
    root.style.setProperty("--dadict-caption-x", String(offset.x))
    root.style.setProperty("--dadict-caption-y", String(offset.y))
  }
  const anchorAt = (at: Place | undefined) => {
    root.toggleAttribute("data-anchor", at !== undefined)
    if (at !== undefined) {
      root.style.setProperty("--dadict-anchor-x", String(at.x))
      root.style.setProperty("--dadict-anchor-y", String(at.y))
      root.style.setProperty("--dadict-anchor-column", String(at.anchor % 3))
      root.style.setProperty("--dadict-anchor-row", String(Math.floor(at.anchor / 3)))
    }
  }
  /** The bars kept clear last, written only when they change. */
  let clear = { top: -1, bottom: -1 }
  const place = () => {
    move()
    sideTranslation()
  }
  const move = () => {
    const at = dragged ? undefined : creatorPlace
    anchorAt(at)
    const offset = at === undefined ? chosen : { x: 0, y: 0 }
    moveTo(offset)
    // Where they start is clear of the title bar and controls already, and measuring a hidden overlay gives nothing.
    if (root.hidden || (at === undefined && offset.x === 0 && offset.y === 0)) {
      return
    }
    // The bars kept clear, which a hold keeps as they were.
    const shift = shiftInto(
      root.getBoundingClientRect(),
      safeArea(player, clear.bottom < 0 ? host.bars(player) : clear),
    )
    moveTo({ x: offset.x + shift.x / player.clientWidth, y: offset.y + shift.y / player.clientHeight })
  }
  dragToMove(ctx, root, () => {
    if (!dragged && creatorPlace !== undefined) {
      // Carries on from the creator's place, as an offset from where the subtitles start.
      const at = root.getBoundingClientRect()
      dragged = true
      chosen = { x: 0, y: 0 }
      place()
      const start = root.getBoundingClientRect()
      chosen = {
        x: (at.left - start.left) / player.clientWidth,
        y: (at.top - start.top) / player.clientHeight,
      }
      place()
    }
    dragged = true
    const from = placed
    return (dx, dy) => {
      chosen = { x: from.x + dx / player.clientWidth, y: from.y + dy / player.clientHeight }
      place()
    }
  })

  /** Whether the pointer is on the subtitles. */
  let hovered = false
  /** Whether a lookup of one of their words is open. */
  let held = false
  root.addEventListener("pointerenter", () => {
    hovered = true
  })
  root.addEventListener("pointerleave", () => {
    hovered = false
  })
  /**
   * Keeps the subtitles clear of the player's bars. Whether that moved them. They stay put under the pointer or a
   * lookup, unless the player changed size: the player sees no pointer over them and hides its bars, and a lookup's
   * pause shows them, so they would move away from the pointer or out from under the popover.
   */
  const clearBars = (resized = false): boolean => {
    if (!resized && clear.bottom >= 0 && (hovered || held)) {
      return false
    }
    const bars = host.bars(player)
    if (bars.top === clear.top && bars.bottom === clear.bottom) {
      return false
    }
    clear = bars
    setProperty("--dadict-caption-lift", `${bars.bottom}px`)
    setProperty("--dadict-caption-drop", `${bars.top}px`)
    return true
  }

  const resize = new ResizeObserver(() => {
    const size = Math.min(MAX_SIZE_PX, Math.max(MIN_SIZE_PX, player.clientHeight * SIZE_RATIO))
    setProperty("--dadict-caption-size", `${size}px`)
    clearBars(true)
    place()
  })
  resize.observe(player)

  for (const type of SWALLOWED) {
    root.addEventListener(type, (event) => event.stopPropagation())
  }
  root.addEventListener("click", (event) => {
    if (!isFromUser(event)) {
      return
    }
    const word = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-word]") : null
    const hit = word === null ? undefined : hitOn(word, { x: event.clientX, y: event.clientY })
    if (hit !== undefined) {
      onWord(hit)
    }
  })

  const rows = createRows(root, settings, place)
  let marked: ReadonlyArray<Range> = []
  let current: { cue: Shown; lang: string } | undefined
  // Still, since a moving line draws the eye, and the translation is to take a look of its own.
  const translationRows = createRows(hint, { ...settings, slide: false }, sideTranslation)

  const showTranslation = (translation: Translation | undefined) => {
    const visible = !hint.hidden
    hint.hidden = translation === undefined
    if (translation === undefined) {
      return
    }
    translationRows(translation.cue, translation.lang, visible)
    // The subtitles may have been dragged to the other edge while it was hidden.
    if (!visible) {
      sideTranslation()
    }
  }

  return {
    player,
    host,
    element: root,
    show: (cue, lang, translation) => {
      // Some players' bars show and hide, and the subtitles move with them.
      if (clearBars()) {
        place()
      }
      const visible = !root.hidden
      root.hidden = cue === undefined
      current = cue === undefined ? undefined : { cue, lang }
      creatorPlace = cue?.place
      // A cue of another size can reach out of the safe area where the last one did not.
      if (cue !== undefined && !rows(cue, lang, visible) && !visible) {
        place()
      }
      showTranslation(cue === undefined ? undefined : translation)
    },
    shown: () =>
      current === undefined
        ? undefined
        : {
            ...current,
            cue: { ...current.cue, previous: settings.previous ? current.cue.previous : undefined },
          },
    contains: (event) => event.composedPath().includes(root),
    holds: (node) => root.contains(node),
    // Always over the dark background. The next cue's text drops the tint with the spans.
    mark: (ranges, style) => {
      marked = ranges
      cutAtRanges(ranges.filter((range) => root.contains(range.commonAncestorContainer)))
      const unpaint = style === "underline" ? highlightRanges(ranges, style, true) : tint(root, ranges)
      return () => {
        if (marked === ranges) {
          marked = []
        }
        unpaint()
      }
    },
    // Ranges left on an earlier cue cannot be compared with this one's text.
    isMarked: (hit) =>
      isCovered(
        hit.element ?? undefined,
        marked.filter((range) => root.contains(range.commonAncestorContainer)),
      ),
    markedText: (part) => {
      const ranges = marked.filter((range) => root.contains(range.commonAncestorContainer))
      return isCovered(part, ranges)
        ? ranges
            .map((range) => range.toString().trim())
            .reduce((text, piece) => (text === "" ? piece : text + joint(text, piece) + piece), "")
        : undefined
    },
    hold: (value) => {
      held = value
      root.toggleAttribute("data-held", value)
    },
    resetPosition: () => {
      chosen = { x: 0, y: 0 }
      dragged = false
      place()
    },
    remove: () => {
      resize.disconnect()
      root.remove()
      hint.remove()
    },
  }
}
