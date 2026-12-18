/** Sorting kept words with an AI chat: the prompt, reading its answer back, and sending the cards it makes. */
import { ankiErrorText } from "$lib/anki/connect"
import { requestLookup } from "$lib/messages"
import { wordReportLink } from "$lib/report-link"
import {
  getAiAskReport,
  getAiPromptWords,
  getAnkiEnabled,
  getServers,
  removeSeed,
  setAiAskReport,
  type CardDraft,
  type CardSeed,
} from "$lib/storage"
import { cardWords, hasMeaning, sameWord } from "../fields"
import type { Review } from "../review.svelte"
import { sendCard } from "../send"
import { readAnswer } from "./answer"
import { judge } from "./judge"
import { buildFixPrompt, buildPrompt, promptWords, type PromptWord } from "./prompt"

/** Copying the prompt and pasting the answer, asking again for bad lines, then the cards, one at a time or all. */
export type Step = "start" | "fix" | "ready" | "cards" | "done"

export type Problem = { word: PromptWord; why: string; short: string }

/** A word the AI would not make a card of, and whether the user keeps it on the list anyway. */
export type Skipped = { seed: CardSeed; note: string; keep: boolean }

/** A report to offer before a card on the AI's word is sent. `answer` sends the card, or not. */
export type ReportAsk = {
  looked: string
  from: string
  word: string
  found: boolean
  href: string
  host: string
  answer: (send: boolean) => void
}

export class AiSort {
  /** Unset outside the AI sort, where the page reviews every kept word. */
  step = $state<Step>()
  /** The words in the prompt. */
  words = $state.raw<Array<PromptWord>>([])
  /** Words without picks that did not fit in the prompt. */
  waiting = $state(0)
  problems = $state.raw<Array<Problem>>([])
  skipped = $state<Array<Skipped>>([])
  error = $state<string>()
  reading = $state(false)
  /** How far Send all is. */
  sendingAll = $state<{ done: number; of: number }>()
  /** Whether the card view shows the editor. */
  editing = $state(false)
  ask = $state<ReportAsk>()
  /** Cards sent by Send all. Those sent one at a time the review counts. */
  private sentAll = $state(0)
  private sentBefore = $state(0)
  /** Words already asked about, so a send that failed does not ask again. */
  private asked = new Set<string>()

  constructor(private review: Review) {
    review.beforeSend = this.beforeSend
  }

  /** The kept words the AI picked for, in the list's order. */
  aiSeeds = $derived.by(() => this.review.seeds.filter((seed) => seed.draft?.ai !== undefined))
  /** Those Send all sends. A meaning the AI wrote waits for the user, as nobody has read it yet. */
  sendable = $derived(
    this.aiSeeds.filter((seed) => seed.draft!.ai!.flag !== "own" && hasMeaning(seed, seed.draft!)),
  )
  /** Cards sent since the AI sort opened. */
  sent = $derived.by(() => this.sentAll + this.review.sent - this.sentBefore)
  prompt = $derived(buildPrompt(this.words))
  fixPrompt = $derived(buildFixPrompt(this.problems))
  /** The step shown: the cards turn into the end once the last has gone. */
  view = $derived.by(() =>
    this.step === "cards" && this.review.loaded && this.review.shown.length === 0 && !this.review.sending
      ? "done"
      : this.step,
  )

  private begin = (step: Step) => {
    this.problems = []
    this.skipped = []
    this.error = undefined
    this.sentAll = 0
    this.sentBefore = this.review.sent
    this.editing = false
    this.review.queue = undefined
    this.step = step
  }

  /** A prompt for the words without picks, up to the number Settings allows. */
  open = async () => {
    const limit = await getAiPromptWords()
    const fresh = this.review.seeds.filter((seed) => seed.draft === undefined)
    this.words = promptWords(fresh.slice(0, limit))
    this.waiting = Math.max(fresh.length - limit, 0)
    this.begin("start")
  }

  /** Back to the cards the AI picked for before. */
  check = () => this.begin("ready")

  /** Back to every kept word. */
  close = () => {
    this.ask?.answer(false)
    this.step = undefined
    this.editing = false
    this.review.queue = undefined
  }

  /** Reads the answer pasted, for the prompt's words or the ones the fix prompt repeated. */
  read = async (text: string) => {
    if (this.reading) {
      return
    }
    const words = this.step === "fix" ? this.problems.map(({ word }) => word) : this.words
    const answer = readAnswer(text)
    if (answer === undefined) {
      this.error = "No answer found here. Paste all of it, with the line that starts with id."
      return
    }
    if (!words.some(({ id }) => answer.has(id))) {
      this.error = "This answer is for other words. Paste the answer to the prompt copied here."
      return
    }
    this.error = undefined
    this.reading = true
    const problems: Array<Problem> = []
    const made: Array<Promise<void>> = []
    for (const word of words) {
      const judged = judge(word.seed, answer.get(word.id))
      if (judged.kind === "problem") {
        problems.push({ word, why: judged.why, short: judged.short })
      } else if (judged.kind === "skip") {
        this.skipped = [
          ...this.skipped.filter(({ seed }) => seed.id !== word.seed.id),
          { seed: word.seed, note: judged.note, keep: false },
        ]
      } else {
        made.push(this.keepCard(word.seed, judged.draft, judged.headword))
      }
    }
    const kept = await Promise.allSettled(made)
    this.reading = false
    if (kept.some(({ status }) => status === "rejected")) {
      this.error = "Could not keep every card. Paste the answer again."
      return
    }
    this.problems = problems
    this.step = problems.length > 0 ? "fix" : this.aiSeeds.length > 0 ? "ready" : "done"
  }

  /** Keeps the card's draft, and for a word the AI named, the dictionary's entry for it when there is one. */
  private keepCard = async (seed: CardSeed, draft: CardDraft, headword: string | undefined) => {
    if (headword === undefined) {
      return this.review.keep({ ...seed, draft })
    }
    const reply = await requestLookup(
      headword,
      { pinned: seed.lang, detected: [], lastWorked: undefined },
      undefined,
    )
    const entry =
      reply.ok && reply.lang === seed.lang
        ? reply.entries.find(({ lemma }) => sameWord(lemma, headword))
        : undefined
    const ai = { ...draft.ai!, found: entry !== undefined }
    if (entry === undefined) {
      return this.review.keep({ ...seed, draft: { ...draft, ai } })
    }
    return this.review.keep({
      ...seed,
      entries: [...seed.entries, entry],
      draft: { ...draft, entry: seed.entries.length, ai },
    })
  }

  /** Leaves the words the AI got wrong on the list, for another prompt or picking by hand. */
  leaveProblems = () => {
    this.problems = []
    this.step = this.aiSeeds.length > 0 ? "ready" : "done"
  }

  /** The AI cards one at a time, from `ids` or all of them. */
  showCards = (ids: Array<string> = this.aiSeeds.map(({ id }) => id)) => {
    this.review.queue = ids
    this.editing = false
    if (ids[0] !== undefined) {
      this.review.show(ids[0])
    }
    this.step = "cards"
  }

  sendAll = async () => {
    const cards = this.sendable
    if (cards.length === 0 || this.sendingAll !== undefined || this.review.sending) {
      return
    }
    if (!(await getAnkiEnabled())) {
      this.error = "Adding words to Anki is off in Settings."
      return
    }
    this.error = undefined
    this.sendingAll = { done: 0, of: cards.length }
    const gone = new Set<string>()
    for (const seed of cards) {
      const sent = await sendCard(seed, seed.draft!)
      if (sent.isErr()) {
        this.error = ankiErrorText(sent.error)
        break
      }
      this.sentAll++
      gone.add(seed.id)
      this.sendingAll = { done: gone.size, of: cards.length }
      if (!sent.value.removed) {
        this.error = `${cardWords(seed, seed.draft!).join(" / ")} is in Anki, but could not be taken off the list. Drop it instead of sending it again.`
        break
      }
    }
    this.sendingAll = undefined
    const rest = this.aiSeeds.filter(({ id }) => !gone.has(id)).map(({ id }) => id)
    if (this.error !== undefined && this.step === "ready") {
      return
    }
    if (rest.length > 0) {
      this.showCards(rest)
    } else {
      this.step = "done"
    }
  }

  /** Lets go of the skipped words not kept, then goes back to the list. */
  removeSkipped = async () => {
    const removed = await Promise.all(
      this.skipped.filter(({ keep }) => !keep).map(({ seed }) => removeSeed(seed.id)),
    ).then(
      () => true,
      () => false,
    )
    if (!removed) {
      this.error = "Could not remove them. Try again."
      return
    }
    this.close()
  }

  /**
   * Before a card on a word the AI named instead of the dictionary's, offers to report the word to the server it came
   * from. Settings can turn the question off, and a server without `report_url` takes no reports.
   */
  private beforeSend = async (seed: CardSeed, draft: CardDraft): Promise<boolean> => {
    const from = draft.ai?.from
    const word = draft.word
    if (
      from === undefined ||
      word === undefined ||
      this.asked.has(seed.id) ||
      !cardWords(seed, draft).some((card) => sameWord(card, word))
    ) {
      return true
    }
    if (this.ask !== undefined) {
      return false
    }
    const [askReport, servers] = await Promise.all([getAiAskReport(), getServers()])
    const reportUrl = servers[seed.server]?.reportUrl
    const url =
      askReport && reportUrl !== undefined
        ? wordReportLink(
            reportUrl,
            { word: seed.word, lang: seed.lang },
            browser.runtime.getManifest().version,
          )
        : undefined
    if (url === undefined) {
      return true
    }
    return new Promise((resolve) => {
      this.ask = {
        looked: seed.word,
        from,
        word,
        found: draft.ai?.found === true,
        href: url.href,
        host: url.host,
        answer: (send) => {
          this.ask = undefined
          if (send) {
            this.asked.add(seed.id)
          }
          resolve(send)
        },
      }
    })
  }

  /** Sends the card, and stops asking for good. */
  neverAsk = () => {
    void setAiAskReport(false)
    this.ask?.answer(true)
  }
}
