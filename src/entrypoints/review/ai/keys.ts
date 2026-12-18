/** AI sort keys, outside the editor, which has the review's own. */

/** `go` is the step's main button: Check one by one, or Send to Anki. `all` is Send all. */
export type AiAction = { kind: "go" } | { kind: "all" } | { kind: "edit" } | { kind: "word"; step: 1 | -1 }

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
  return event.code === "KeyE" || event.code === "KeyI" ? { kind: "edit" } : undefined
}
