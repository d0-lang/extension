/** Sorting kept words with an AI chat: the prompt, reading its answer back, and sending the cards it makes. */
import { ankiErrorText } from "$lib/anki/connect"
import type { LookupEntry } from "$lib/dict/types"
import { requestLookup } from "$lib/messages"
import { wordReportLink } from "$lib/report-link"
import {
  getAiAskReport,
  getAiPromptWords,
  getAnkiEnabled,
  getServerByLang,
  getServerIssues,
  getServers,
  routeKey,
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

/**
 * Copying the prompt and pasting the answer, asking again for bad lines, removing the words the AI skipped, then the
 * cards, one at a time or all.
 */
export type Step = "start" | "fix" | "skipped" | "ready" | "cards" | "done"

export type Problem = { word: PromptWord; why: string; short: string }

/** A word the AI would not make a card of, and whether the user keeps it on the list anyway. */
export type Skipped = { seed: CardSeed; note: string; keep: boolean }

/**
 * A report to offer before a card on the AI's word is sent. The link carries only the word, so `sentence` and `meaning`
 * are shown for the user to paste into the form. `answer` sends the card, or not.
 */
export type ReportAsk = {
  looked: string
  from: string
  word: string
  found: boolean
  sentence?: string
  meaning?: string
  href: string
  host: string
  answer: (send: boolean) => void
}

/**
 * The entry for `headword` from the language's default server, asked alone. Unset when that is not the server the
 * word came from, or it cannot answer now, so the word goes to no other server. Unset too when that server got the
 * word only as the user picked it in a private place.
 */
export const lookUpHeadword = async (seed: CardSeed, headword: string): Promise<LookupEntry | undefined> => {
  const [serverByLang, servers, issues] = await Promise.all([
    getServerByLang(),
    getServers(),
    getServerIssues(),
  ])
  const server = serverByLang[seed.lang]?.[0]
  if (
    server !== seed.server ||
    seed.released === true ||
    issues[server] !== undefined ||
    servers[server]?.languages.includes(seed.lang) !== true
  ) {
    return undefined
  }
  const reply = await requestLookup(
    headword,
    {
      pinned: routeKey({ lang: seed.lang, url: server }),
      detected: [],
      lastWorked: undefined,
      // The AI's word is for this server alone, even if it goes away meanwhile.
      strict: true,
    },
    undefined,
  )
  return reply.ok && reply.lang === seed.lang && reply.server === server
    ? reply.entries.find(({ lemma }) => sameWord(lemma, headword))
    : undefined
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
  /** The skipped word the keys are on. */
  picked = $state(0)
  /** How many skipped words Remove lets go of. */
  removing = $derived.by(() => this.skipped.filter(({ keep }) => !keep).length)
  #error = $state<string>()
  /** Counts each time `error` is set, so an action that ends clears only the error it kept up, not a newer one. */
  errorSets = 0
  get error(): string | undefined {
    return this.#error
  }
  set error(error: string | undefined) {
    this.#error = error
    this.errorSets++
  }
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
  /** Words Anki took that could not leave the list. Send all leaves them, as it would add a second card. */
  private stuck = $state.raw(new Set<string>())
  /** Bumped as the AI sort opens or closes, so work started before does not change the page after. */
  private session = 0

  constructor(private review: Review) {
    review.beforeSend = this.beforeSend
  }

  /** The kept words the AI picked for, in the list's order. */
  aiSeeds = $derived.by(() => this.review.seeds.filter((seed) => seed.draft?.ai !== undefined))
  /** Those Send all sends. A meaning the AI wrote waits for the user, as nobody has read it yet. */
  sendable = $derived(
    this.aiSeeds.filter(
      (seed) => seed.draft!.ai!.flag !== "own" && !this.stuck.has(seed.id) && hasMeaning(seed, seed.draft!),
    ),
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
  /** Whether the end has nothing left on the list, so the page plays the finale. */
  allSent = $derived.by(() => this.view === "done" && this.sent > 0 && this.review.seeds.length === 0)
  /** Whether Send all got to the end, rather than a card sent by itself. */
  sentTogether = $derived.by(() => this.step === "done" && this.sentAll > 0)

  private begin = (step: Step) => {
    this.session++
    this.problems = []
    this.skipped = []
    this.picked = 0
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
    this.session++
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
    this.reading = true
    const session = this.session
    const sets = this.errorSets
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
        made.push(this.keepCard(word.seed, judged.draft, judged.headword, session))
      }
    }
    const kept = await Promise.allSettled(made)
    this.reading = false
    if (session !== this.session) {
      return
    }
    // The last error stays up while the answer is read.
    if (this.errorSets === sets) {
      this.error = undefined
    }
    if (kept.some(({ status }) => status === "rejected")) {
      this.error = "Could not keep every card. Paste the answer again."
      return
    }
    this.problems = problems
    this.step = problems.length > 0 ? "fix" : this.afterFixes()
  }

  /**
   * Keeps the card's draft, and for a word the AI named, the dictionary's entry for it. Nothing is kept once the AI sort
   * has closed, or for a word let go or given a draft since the prompt, by hand or by another tab's answer.
   */
  private keepCard = async (
    seed: CardSeed,
    draft: CardDraft,
    headword: string | undefined,
    session: number,
  ) => {
    const entry = headword === undefined ? undefined : await lookUpHeadword(seed, headword)
    const now = this.review.seeds.find(({ id }) => id === seed.id)
    // The prompt only asks about words without a draft.
    if (session !== this.session || now === undefined || now.draft !== undefined) {
      return
    }
    if (headword === undefined) {
      return this.review.keep({ ...now, draft })
    }
    const ai = { ...draft.ai!, found: entry !== undefined }
    if (entry === undefined) {
      return this.review.keep({ ...now, draft: { ...draft, ai } })
    }
    return this.review.keep({
      ...now,
      entries: [...now.entries, entry],
      draft: { ...draft, entry: now.entries.length, ai },
    })
  }

  /** Leaves the words the AI got wrong on the list, for another prompt or picking by hand. */
  leaveProblems = () => {
    this.problems = []
    this.step = this.afterFixes()
  }

  // The skipped words come first, so the end of the cards is the end of the AI sort.
  private afterFixes = (): Step =>
    this.skipped.length > 0 ? "skipped" : this.aiSeeds.length > 0 ? "ready" : "done"

  /** The AI cards one at a time, from `ids` or all of them. */
  showCards = (ids: Array<string> = this.aiSeeds.map(({ id }) => id)) => {
    this.review.queue = ids
    this.editing = false
    if (ids[0] !== undefined) {
      this.review.show(ids[0])
    }
    this.step = "cards"
  }

  /** Sends the cards one after another. A single send cannot start meanwhile, as the review counts as sending. */
  sendAll = async () => {
    const cards = this.sendable
    if (cards.length === 0 || this.sendingAll !== undefined || this.review.sending) {
      return
    }
    const session = this.session
    this.review.sending = true
    this.sendingAll = { done: 0, of: cards.length }
    // The last error stays up while the cards go.
    const sets = this.errorSets
    let error: string | undefined
    const gone = new Set<string>()
    // Once the user leaves the AI sort, the rest stay on the list, and a card already going does not count toward a new one.
    const here = () => session === this.session
    try {
      for (const seed of cards) {
        // The switch may be turned off while earlier cards go.
        const enabled = await getAnkiEnabled()
        if (!here()) {
          break
        }
        if (!enabled) {
          error = "Adding words to Anki is off in Settings."
          break
        }
        const sent = await sendCard(seed, seed.draft!)
        if (sent.isOk() && !sent.value.removed) {
          this.stuck = new Set([...this.stuck, seed.id])
        }
        if (!here()) {
          break
        }
        if (sent.isErr()) {
          error = ankiErrorText(sent.error)
          break
        }
        this.sentAll++
        gone.add(seed.id)
        this.sendingAll = { done: gone.size, of: cards.length }
        if (!sent.value.removed) {
          error = `${cardWords(seed, seed.draft!).join(" / ")} is in Anki, but could not be taken off the list. Drop it instead of sending it again.`
          break
        }
      }
    } catch {
      error = "Could not send every card. Try again."
    } finally {
      this.sendingAll = undefined
      this.review.sending = false
      // Success clears only the error it kept up, not a newer one.
      if (here() && (error !== undefined || this.errorSets === sets)) {
        this.error = error
      }
    }
    // The user may have left the AI sort while the cards went.
    if (session !== this.session || (error !== undefined && this.step === "ready")) {
      return
    }
    const rest = this.aiSeeds.filter(({ id }) => !gone.has(id)).map(({ id }) => id)
    if (rest.length > 0) {
      this.showCards(rest)
    } else {
      this.step = "done"
    }
  }

  /** Moves the keys to the next skipped word, or the one before. They stop at either end. */
  movePick = (step: 1 | -1) => {
    this.picked = Math.min(Math.max(this.picked + step, 0), this.skipped.length - 1)
  }

  /** Flips Keep on the skipped word the keys are on. */
  toggleKeep = () => {
    const skipped = this.skipped[this.picked]
    if (skipped !== undefined) {
      skipped.keep = !skipped.keep
    }
  }

  /** Lets go of the skipped words not kept, then goes on to the cards, or back to the list without any. */
  removeSkipped = async () => {
    const session = this.session
    // Not a word picked by hand since the prompt, in this tab or another.
    const untouched = new Set(
      this.review.seeds.filter(({ draft }) => draft === undefined).map(({ id }) => id),
    )
    const ids = new Set(
      this.skipped.filter(({ keep, seed }) => !keep && untouched.has(seed.id)).map(({ seed }) => seed.id),
    )
    const removed = await Promise.all([...ids].map(removeSeed)).then(
      () => true,
      () => false,
    )
    if (!removed) {
      if (session === this.session) {
        this.error = "Could not remove them. Try again."
      }
      return
    }
    // Gone from the list before it shows, or the editor shows them for a moment.
    this.review.forget(ids)
    // The user may have left the AI sort, or opened it again, meanwhile.
    if (session !== this.session) {
      return
    }
    this.skipped = []
    if (this.aiSeeds.length > 0) {
      this.step = "ready"
    } else {
      this.close()
    }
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
    const session = this.session
    const [askReport, servers] = await Promise.all([getAiAskReport(), getServers()])
    // Closing the AI sort meanwhile cancels the send, as it would cancel the question.
    if (session !== this.session) {
      return false
    }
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
        ...(seed.sentence === undefined ? {} : { sentence: seed.sentence.text }),
        ...(draft.own?.picked === true && draft.own.text.trim() !== ""
          ? { meaning: draft.own.text.trim() }
          : {}),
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
