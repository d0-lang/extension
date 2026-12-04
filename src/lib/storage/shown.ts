/** What the popover shows beside each word: its IPA and its labels, each on or off as a whole and per language pair. */
import type { LanguagePair } from "./servers"

/** A part of an entry that shows while `on` is set, except in the pairs in `off`. */
export type Shown = {
  on: boolean
  off: Array<LanguagePair>
}

/** Whether `shown` is on for `lang`. A reply without a pair follows the switch as a whole. */
export const isShownIn = (shown: Shown, lang: LanguagePair | undefined): boolean =>
  shown.on && (lang === undefined || !shown.off.includes(lang))

/** On everywhere, which is also what a missing or malformed value reads as. */
const everywhere = (): Shown => ({ on: true, off: [] })

const read = async (onKey: string, offKey: string): Promise<Shown> => {
  const { [onKey]: on, [offKey]: off } = await browser.storage.local.get([onKey, offKey])
  const fallback = everywhere()
  return {
    on: typeof on === "boolean" ? on : fallback.on,
    off: Array.isArray(off)
      ? off.filter((lang): lang is LanguagePair => typeof lang === "string")
      : fallback.off,
  }
}

/**
 * Turns `lang` on or off in what is stored, so a change another tab made to another pair stays. The lock is shared by
 * the extension's pages, so two of them cannot read the same list and each write back their own.
 */
const setIn = async (onKey: string, offKey: string, lang: LanguagePair, on: boolean): Promise<void> =>
  // The DOM types do not unwrap the callback's promise, though the lock does.
  await navigator.locks.request(offKey, async () => {
    const others = (await read(onKey, offKey)).off.filter((other) => other !== lang)
    await browser.storage.local.set({ [offKey]: on ? others : [...others, lang] })
  })

/** The storage keys of what entries show, to read again when one changes. */
export const SHOWN_KEYS = ["showIpa", "ipaOff", "showLabels", "labelsOff"]

export const getShownIpa = (): Promise<Shown> => read("showIpa", "ipaOff")

/** The switch as a whole. The pairs turned off stay off for when it is on again. */
export const setShowIpa = async (showIpa: boolean): Promise<void> => {
  await browser.storage.local.set({ showIpa })
}

export const setIpaIn = (lang: LanguagePair, on: boolean): Promise<void> =>
  setIn("showIpa", "ipaOff", lang, on)

export const getShownLabels = (): Promise<Shown> => read("showLabels", "labelsOff")

/** The switch as a whole. The pairs turned off stay off for when it is on again. */
export const setShowLabels = async (showLabels: boolean): Promise<void> => {
  await browser.storage.local.set({ showLabels })
}

export const setLabelsIn = (lang: LanguagePair, on: boolean): Promise<void> =>
  setIn("showLabels", "labelsOff", lang, on)
