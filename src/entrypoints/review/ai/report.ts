/** What a report on the AI's word should say, for the user to copy into the server's report form piece by piece. */
import { unstressed } from "$lib/popover/stress"
import type { ReportAsk } from "./sort.svelte"

/** One piece of a report, as a form might ask for it. */
export type ReportDetail = { label: string; value: string }

/** The word looked up, its sentence, the dictionary's word, the AI's, and its meaning. Those the card lacks are left out. */
export const reportDetails = (ask: Omit<ReportAsk, "answer">): Array<ReportDetail> => [
  { label: "Looked up", value: ask.looked },
  ...(ask.sentence === undefined ? [] : [{ label: "Sentence", value: ask.sentence }]),
  { label: "The dictionary gave", value: unstressed(ask.from) },
  {
    label: ask.found ? "The word here is" : "The word here is, missing from the dictionary",
    value: unstressed(ask.word),
  },
  ...(ask.meaning === undefined ? [] : [{ label: "Meaning", value: ask.meaning }]),
]
