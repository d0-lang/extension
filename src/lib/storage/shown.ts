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

export const getShownIpa = (): Promise<Shown> => read("showIpa", "ipaOff")

export const setShownIpa = async ({ on, off }: Shown): Promise<void> => {
  await browser.storage.local.set({ showIpa: on, ipaOff: off })
}

export const getShownLabels = (): Promise<Shown> => read("showLabels", "labelsOff")

export const setShownLabels = async ({ on, off }: Shown): Promise<void> => {
  await browser.storage.local.set({ showLabels: on, labelsOff: off })
}
