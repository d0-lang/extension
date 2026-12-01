/** The player's keys, like a video site's. */

export type PlayerAction =
  | "toggle"
  | "back"
  | "forward"
  | "louder"
  | "quieter"
  | "fullscreen"
  | "mute"
  | "earlier"
  | "later"
  | "translationEarlier"
  | "translationLater"
  | "slower"
  | "faster"

const ACTIONS: Record<string, PlayerAction> = {
  " ": "toggle",
  k: "toggle",
  arrowleft: "back",
  arrowright: "forward",
  arrowup: "louder",
  arrowdown: "quieter",
  f: "fullscreen",
  m: "mute",
  // The subtitles' timing, as in VLC.
  g: "earlier",
  h: "later",
  // The speed, as on YouTube.
  "<": "slower",
  ">": "faster",
}

/** Keys that do something else with Shift: the translation's timing against the subtitles. */
const SHIFTED: Record<string, PlayerAction> = {
  g: "translationEarlier",
  h: "translationLater",
}

/** Where a key belongs to what it is pressed in, like typing or a focused button. */
const TAKES_KEYS = "input:not([type=range]), textarea, select, button, [contenteditable]"

/**
 * What `event` does to the player. Nothing with a modifier, which may be a lookup's Alt or the browser's own, nor in
 * an element that takes the key itself. The arrows stay the player's on a clicked slider, which would step by its own
 * amount instead.
 */
export const actionOf = (event: KeyboardEvent): PlayerAction | undefined => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
    return undefined
  }
  const target = event.target instanceof Element ? event.target : null
  const key = event.key.toLowerCase()
  if (target?.closest(TAKES_KEYS) != null) {
    return undefined
  }
  return (event.shiftKey ? SHIFTED[key] : undefined) ?? ACTIONS[key]
}

/** Keeps a pressed control from taking focus, so space and the arrows stay the player's. */
export const keepFocus = (event: MouseEvent) => event.preventDefault()
