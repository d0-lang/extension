/**
 * Subtitle keys, by physical key so they stay under the same fingers on any layout. A and D move between lines, S plays
 * this one again and W picks the word being said. With a word picked, A and D move between words and W looks it up.
 */
import type { SteerAction } from "./steer"

const LINES: Record<string, SteerAction> = {
  KeyA: { kind: "line", jump: -1 },
  KeyD: { kind: "line", jump: 1 },
  KeyS: { kind: "again" },
  KeyW: { kind: "pick" },
}

const ARROWS: Record<string, SteerAction> = {
  ArrowLeft: { kind: "word", side: "left" },
  ArrowRight: { kind: "word", side: "right" },
}

const WORDS: Record<string, SteerAction> = {
  ...ARROWS,
  KeyA: { kind: "word", side: "left" },
  KeyD: { kind: "word", side: "right" },
  KeyS: { kind: "again" },
  KeyW: { kind: "lookUp" },
  Enter: { kind: "lookUp" },
  NumpadEnter: { kind: "lookUp" },
  Escape: { kind: "back" },
}

/**
 * What `event` does to the subtitles. An open popover has the letters and Escape for itself, so only the arrows go on
 * to another word from it. Unset with a modifier, which may be a lookup's Alt.
 */
export const steerActionOf = (
  event: KeyboardEvent,
  { picking, open }: { picking: boolean; open: boolean },
): SteerAction | undefined => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
    return undefined
  }
  const keys = picking ? (open ? ARROWS : WORDS) : open ? {} : LINES
  const action = Object.hasOwn(keys, event.code) ? keys[event.code] : undefined
  // Only moving between words goes on while a key is held.
  return event.repeat && action?.kind !== "word" ? undefined : action
}
