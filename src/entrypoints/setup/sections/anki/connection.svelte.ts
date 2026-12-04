import type { ResultAsync } from "neverthrow"
import { deckNames, requestPermission, type AnkiError } from "$lib/anki/connect"
import { ensureNoteType } from "$lib/anki/note-type"
import { getAnkiTarget, setAnkiKey } from "$lib/storage"

/**
 * `checking` until Anki first answers. `key` waits for the user to enter the API key of the add-on at `url`, which
 * asked for it.
 */
export type AnkiStatus =
  | { kind: "checking" }
  | { kind: "connected"; decks: Array<string> }
  | { kind: "key"; url: string }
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
    await this.settle(run, target.url, deckNames(target))
  }

  /**
   * Asks Anki for access, which may show a dialog there, then adds the note type if it is missing.
   * A key, when given, is stored first for the address that asked for it. If another tab changed the address since,
   * the key is dropped and the new address checked instead, as it was meant for the old one.
   */
  connect = async (key?: string): Promise<void> => {
    const run = ++this.runs
    this.busy = true
    if (key !== undefined) {
      const askedBy = this.status.kind === "key" ? this.status.url : undefined
      const current = await getAnkiTarget()
      if (askedBy !== current.url) {
        await this.settle(run, current.url, deckNames(current))
        return
      }
      await setAnkiKey(askedBy, key.trim() === "" ? undefined : key.trim())
    }
    const target = await getAnkiTarget()
    const granted = await requestPermission(target.url)
    if (run !== this.runs) {
      return
    }
    if (granted.isOk() && granted.value.needsKey && target.key === undefined) {
      this.status = { kind: "key", url: target.url }
      this.busy = false
      return
    }
    await this.settle(
      run,
      target.url,
      granted.asyncAndThen(() => ensureNoteType(target)).andThen(() => deckNames(target)),
    )
  }

  /** Shows what `decks` from `url` gives, unless a newer request started meanwhile. */
  private settle = async (
    run: number,
    url: string,
    decks: ResultAsync<Array<string>, AnkiError>,
  ): Promise<void> => {
    const result = await decks
    if (run !== this.runs) {
      return
    }
    this.busy = false
    this.status = result.match(
      (names): AnkiStatus => ({ kind: "connected", decks: names }),
      (error): AnkiStatus => (error.kind === "key" ? { kind: "key", url } : { kind: "error", error }),
    )
  }
}
