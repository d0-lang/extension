/** AI sort keys, outside the editor, which has the review's own. */

/**
 * `go` is the step's main button: Check one by one, Send to Anki, or Remove. `all` is Send all. `keep` flips Keep on
 * a skipped word, counted from 0.
 */
export type AiAction =
  | { kind: "go" }
  | { kind: "all" }
  | { kind: "edit" }
  | { kind: "back" }
  | { kind: "keep"; index: number }
  | { kind: "word"; step: 1 | -1 }

const WORD: Record<string, 1 | -1> = { KeyW: -1, KeyK: -1, ArrowUp: -1, KeyS: 1, KeyJ: 1, ArrowDown: 1 }

/** What `event` does on an AI sort step. Unset for keys it leaves to the browser. */
export const aiAction = (event: KeyboardEvent): AiAction | undefined => {
  const enter = event.code === "Enter" || event.code === "NumpadEnter"
  if (event.altKey || event.isComposing) {
    return undefined
  }
  if (event.ctrlKey || event.metaKey) {
    return enter && !event.shiftKey ? { kind: "all" } : undefined
  }
  if (event.shiftKey) {
    return Object.hasOwn(WORD, event.code) ? { kind: "word", step: WORD[event.code]! } : undefined
  }
  if (enter) {
    return { kind: "go" }
  }
  if (event.code === "Escape") {
    return { kind: "back" }
  }
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1]
  if (digit !== undefined) {
    return { kind: "keep", index: Number(digit) - 1 }
  }
  return event.code === "KeyE" || event.code === "KeyI" ? { kind: "edit" } : undefined
}
