import type { ResultAsync } from "neverthrow"
import { deckNames, requestPermission, type AnkiError } from "$lib/anki/connect"
import { ensureNoteType } from "$lib/anki/note-type"
import { getAnkiTarget, setAnkiKey } from "$lib/storage"

/** `checking` until Anki first answers. `key` waits for the user to enter the add-on's API key. */
export type AnkiStatus =
  | { kind: "checking" }
  | { kind: "connected"; decks: Array<string> }
  | { kind: "key" }
  | { kind: "error"; error: AnkiError }

/** Whether Anki answers this settings page, and its decks once it does. */
export class AnkiConnection {
  status = $state<AnkiStatus>({ kind: "checking" })
  busy = $state(false)

  /** Counts the requests, so one for an address since changed does not land over a newer one. */
  private runs = 0

  /** Reads the decks with the stored key. Asks nothing of the user. */
  check = async (): Promise<void> => {
    const run = ++this.runs
    const target = await getAnkiTarget()
    await this.settle(run, deckNames(target))
  }

  /**
   * Asks Anki for access, which may show a dialog there, then adds the note type if it is missing.
   * A key, when given, is stored first.
   */
  connect = async (key?: string): Promise<void> => {
    const run = ++this.runs
    this.busy = true
    if (key !== undefined) {
      // Bound to the address read now, so a key meant for one changed meanwhile is not sent to the new one.
      await setAnkiKey((await getAnkiTarget()).url, key.trim() === "" ? undefined : key.trim())
    }
    const target = await getAnkiTarget()
    const granted = await requestPermission(target.url)
    if (run !== this.runs) {
      return
    }
    if (granted.isOk() && granted.value.needsKey && target.key === undefined) {
      this.status = { kind: "key" }
      this.busy = false
      return
    }
    await this.settle(
      run,
      granted.asyncAndThen(() => ensureNoteType(target)).andThen(() => deckNames(target)),
    )
  }

  /** Shows what `decks` gives, unless a newer request started meanwhile. */
  private settle = async (run: number, decks: ResultAsync<Array<string>, AnkiError>): Promise<void> => {
    const result = await decks
    if (run !== this.runs) {
      return
    }
    this.busy = false
    this.status = result.match(
      (names): AnkiStatus => ({ kind: "connected", decks: names }),
      (error): AnkiStatus => (error.kind === "key" ? { kind: "key" } : { kind: "error", error }),
    )
  }
}
