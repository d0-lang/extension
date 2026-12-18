/** What a report on the AI's word should say, for the user to paste into the server's report form. */
import { unstressed } from "$lib/popover/stress"
import type { ReportAsk } from "./sort.svelte"

/** Plain lines with a label each, the sentence and the AI's meaning among them when the card has them. */
export const reportDetails = (ask: Omit<ReportAsk, "answer">): string =>
  [
    `Looked up: ${ask.looked}`,
    ...(ask.sentence === undefined ? [] : [`Sentence: ${ask.sentence}`]),
    `The dictionary gave: ${unstressed(ask.from)}`,
    `The word here is: ${unstressed(ask.word)}${ask.found ? "" : " (missing from the dictionary)"}`,
    ...(ask.meaning === undefined ? [] : [`Meaning: ${ask.meaning}`]),
  ].join("\n")
