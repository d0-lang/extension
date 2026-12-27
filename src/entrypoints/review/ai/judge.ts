/** What each line of the AI's answer makes of its word: a card, a word to leave, or a line to ask for again. */
import type { CardDraft, CardSeed } from "$lib/storage"
import { entryFor } from "../fields"
import type { AnswerLine } from "./answer"
import { flatSenses } from "./prompt"

/**
 * `card` carries the draft the answer makes, and `headword` the word the AI named when the dictionary should be asked
 * for it. `skip` is a word the AI would not make a card of. `problem` says what was wrong, at length for the fix prompt
 * and in a few words for the page.
 */
export type Judged =
  | { kind: "card"; draft: CardDraft; headword?: string }
  | { kind: "skip"; note: string }
  | { kind: "problem"; why: string; short: string }

// The prompt shows a pipe as a slash, so the AI copies it as one.
const normal = (text: string): string => text.replaceAll("|", "/").replace(/\s+/g, " ").trim().toLowerCase()

const WORD_CHAR = /[\p{L}\p{M}\p{N}]/u

/** Scripts written without spaces, where a cut between any two letters is fine. */
const UNSPACED =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u

/** Whether a cut between `before` and `after` falls between words rather than inside one. */
const cutsBetween = (before: string | undefined, after: string | undefined): boolean =>
  before === undefined ||
  after === undefined ||
  !WORD_CHAR.test(before) ||
  !WORD_CHAR.test(after) ||
  UNSPACED.test(before) ||
  UNSPACED.test(after)

/** Whether `sentence` has a bold part, with each `**` paired. */
const hasBold = (sentence: string): boolean =>
  /\*\*[^*]+\*\*/.test(sentence) && (sentence.match(/\*\*/g)?.length ?? 0) % 2 === 0

/**
 * Whether the AI's sentence is the original's own words, cut where it put `…`, in their order. Only spacing and
 * case may differ, as a cut sentence may start with a capital.
 */
export const sameWords = (sentence: string, original: string): boolean => {
  const pieces = sentence
    .replaceAll("**", "")
    .split(/…|\.\.\./)
    .map(normal)
    .filter((piece) => piece !== "")
  const text = normal(original)
  let from = 0
  for (const piece of pieces) {
    let at = text.indexOf(piece, from)
    // A piece may cut only between words, so "likes" is not found in "dislikes".
    while (
      at >= 0 &&
      !(cutsBetween(text[at - 1], piece[0]) && cutsBetween(piece.at(-1), text[at + piece.length]))
    ) {
      at = text.indexOf(piece, at + 1)
    }
    if (at < 0) {
      return false
    }
    from = at + piece.length
  }
  return pieces.length > 0
}

const problem = (why: string, short: string): Judged => ({ kind: "problem", why, short })

/** The sentence the card gets, or what is wrong with it. Unset for a word with no sentence. */
const judgeSentence = (seed: CardSeed, line: AnswerLine): { sentence?: string } | Judged => {
  if (seed.sentence === undefined) {
    return {}
  }
  if (line.sentence === "") {
    return problem("no sentence", "no sentence")
  }
  if (!hasBold(line.sentence)) {
    return problem(`nothing in the sentence is between ** and **: "${line.sentence}"`, "nothing bold")
  }
  if (!sameWords(line.sentence, seed.sentence.text)) {
    return problem(
      `the sentence must be copied word for word from the original, cut only with …: "${line.sentence}"`,
      "changed the sentence",
    )
  }
  return { sentence: line.sentence }
}

/** The picked senses as a draft: the first one's entry with its senses, and the other entries' under `also`. */
const pickedDraft = (seed: CardSeed, picks: Array<{ entry: number; sense: number }>): CardDraft => {
  const entry = picks[0]!.entry
  const also: Record<string, Array<number>> = {}
  for (const pick of picks.slice(1).filter((pick) => pick.entry !== entry)) {
    also[String(pick.entry)] = [...(also[String(pick.entry)] ?? []), pick.sense]
  }
  return {
    entry,
    senses: picks.filter((pick) => pick.entry === entry).map(({ sense }) => sense),
    ...(Object.keys(also).length === 0 ? {} : { also }),
  }
}

/** The draft for a meaning the AI wrote, on the entry named `headword` when the word has one. */
const ownDraft = (seed: CardSeed, line: AnswerLine): { draft: CardDraft; headword?: string } => {
  const kept = seed.entries[seed.entry]
  const headword = line.headword.trim()
  const own = { text: line.note, picked: true }
  // The kept entry first: the AI may name the word without the forms that tell it from another.
  const named = headword === "" ? kept : entryFor(kept ? [kept, ...seed.entries] : seed.entries, headword)
  if (headword === "" || named !== undefined) {
    const entry = named === undefined ? seed.entry : seed.entries.indexOf(named)
    return { draft: { entry, senses: [], own, ai: { flag: "own" } } }
  }
  return {
    draft: {
      entry: seed.entry,
      senses: [],
      own,
      word: headword,
      ai: { flag: "own", from: kept?.lemma ?? seed.word },
    },
    headword,
  }
}

/** What `line` makes of `seed`. A missing line is a problem, as the answer may have been cut off. */
export const judge = (seed: CardSeed, line: AnswerLine | undefined): Judged => {
  if (line === undefined) {
    return problem("there is no line for this word; the answer may have been cut off", "no answer")
  }
  const flag = line.flag.toLowerCase()
  if (flag === "skip") {
    return { kind: "skip", note: line.note }
  }
  if (flag !== "ok" && flag !== "unsure" && flag !== "own") {
    return problem(
      `the line was cut off or unreadable: "${[line.id, line.meanings, line.flag].join("|")}"`,
      "line cut off",
    )
  }
  const sentence = judgeSentence(seed, line)
  if ("kind" in sentence) {
    return sentence
  }
  if (flag === "own") {
    if (line.note === "") {
      return problem("the flag is own, but note has no meaning", "no meaning written")
    }
    const { draft, headword } = ownDraft(seed, line)
    return { kind: "card", draft: { ...draft, ...sentence }, ...(headword === undefined ? {} : { headword }) }
  }
  const senses = flatSenses(seed)
  const numbers = line.meanings.split(/[\s,;]+/).filter((number) => number !== "")
  const wrong = numbers.filter((number) => !/^\d+$/.test(number) || senses[Number(number) - 1] === undefined)
  if (wrong.length > 0) {
    return problem(
      `meaning ${wrong.join(", ")} does not exist; this word has ${senses.length}`,
      `no meaning ${wrong.join(", ")}`,
    )
  }
  if (numbers.length === 0) {
    return problem("there is no meaning number", "no meaning picked")
  }
  const picks = [...new Set(numbers.map(Number))].map((number) => senses[number - 1]!)
  return {
    kind: "card",
    draft: {
      ...pickedDraft(seed, picks),
      ...sentence,
      ai: {
        flag,
        ...(flag === "unsure" && line.note !== "" ? { note: line.note } : {}),
        entry: picks[0]!.entry,
      },
    },
  }
}
