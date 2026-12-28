/** A kept word, with the meanings picked and the text edited for it, as the fields of a DaDict note. */
import { escapeHtml, stressedHtml } from "$lib/anki/fields"
import type { Field } from "$lib/anki/note-type"
import { isSameLemma } from "$lib/dict/entries"
import { excerptAround, placeMatch } from "$lib/dict/match"
import type { LookupEntry } from "$lib/dict/types"
import { posName } from "$lib/popover/labels"
import { unstressed } from "$lib/popover/stress"
import type { CardDraft, CardSeed } from "$lib/storage"

/** A card's sentence is cut to the clauses around the word past this, which is about two lines on a phone. */
const MAX_CARD_SENTENCE = 160

/** Marks a part of the sentence as bold, in the text the user edits. */
const BOLD = "**"

/** Where the `at`th copy of `word` starts in `text`, counted as the protocol counts them. */
const copyStart = (text: string, word: string, at: number): number | undefined => {
  let index = -1
  for (let copy = 0; copy < at; copy++) {
    index = text.indexOf(word, copy === 0 ? 0 : index + word.length)
    if (index < 0) {
      return undefined
    }
  }
  return index
}

/**
 * The spans of `sentence` to bold: the parts the entry's `match` names, around the clicked copy of `word`.
 * The clicked word alone when the entry has no `match`, like the word's own entries.
 */
export const boldSpans = (
  sentence: { text: string; at?: number },
  word: string,
  entry: LookupEntry,
): Array<[number, number]> => {
  const clicked = copyStart(sentence.text, word, sentence.at ?? 1)
  if (clicked === undefined) {
    return []
  }
  const matched = entry.match === undefined ? undefined : placeMatch(sentence.text, entry.match, clicked)
  return matched ?? [[clicked, clicked + word.length]]
}

/** The sentence as the user edits it: cut around the bold parts when long, with `**` around them. */
export const markedSentence = (text: string, spans: ReadonlyArray<[number, number]>): string => {
  const first = spans[0]?.[0] ?? 0
  const last = spans.at(-1)?.[1] ?? text.length
  const [from, to] = excerptAround(text, first, last, MAX_CARD_SENTENCE) ?? [0, text.length]
  let marked = from > 0 ? "…" : ""
  let at = from
  for (const [start, end] of spans) {
    marked += `${text.slice(at, start)}${BOLD}${text.slice(start, end)}${BOLD}`
    at = end
  }
  return marked + text.slice(at, to) + (to < text.length ? "…" : "")
}

/**
 * Letters and marks of the scripts whose letters join up, like Arabic, and the zero width joiner that joins them. By
 * script extensions, since vowel marks are shared.
 */
const JOINING =
  /(?:(?=[\p{Script_Extensions=Arabic}\p{Script_Extensions=Syriac}\p{Script_Extensions=Nko}\p{Script_Extensions=Mongolian}\p{Script_Extensions=Adlam}])[\p{L}\p{M}]|\u200D)/u
const JOINING_START = new RegExp(`^(?:${JOINING.source})+`, "u")
const JOINING_END = new RegExp(`(?:${JOINING.source})+$`, "u")

/**
 * `parts` from splitting at `**`, with each bold part grown to the whole word where its edge cuts a word whose
 * letters join. Chromium, which Anki draws cards with, does not join letters across a change of weight.
 */
const joinedParts = (parts: Array<string>): Array<string> => {
  const grown = [...parts]
  for (let index = 1; index < grown.length - 1; index += 2) {
    const before = grown[index - 1]!.match(JOINING_END)?.[0] ?? ""
    if (before !== "" && JOINING_START.test(grown[index]!)) {
      grown[index - 1] = grown[index - 1]!.slice(0, -before.length)
      grown[index] = before + grown[index]
    }
    const after = grown[index + 1]!.match(JOINING_START)?.[0] ?? ""
    if (after !== "" && JOINING_END.test(grown[index]!)) {
      grown[index + 1] = grown[index + 1]!.slice(after.length)
      grown[index] += after
    }
  }
  return grown
}

/**
 * `marked` as HTML, with each pair of `**` bolding what is between. A lone `**` stays as typed. In a script whose
 * letters join, the bold covers whole words.
 */
export const markedHtml = (marked: string): string =>
  joinedParts(marked.split(BOLD))
    .map((part, index, parts) =>
      index % 2 === 0
        ? escapeHtml(part)
        : index === parts.length - 1
          ? escapeHtml(`${BOLD}${part}`)
          : `<b>${escapeHtml(part)}</b>`,
    )
    .join("")

/** The entry the popover kept, with its only sense picked when it has one. Several wait for the user. */
export const firstDraft = (seed: CardSeed, entry: number = seed.entry): CardDraft => ({
  entry,
  senses: seed.entries[entry]?.senses.length === 1 ? [0] : [],
})

/** The sentence of the draft's entry as the user edits it, as they left it or as it starts. Empty without one. */
export const draftSentence = (seed: CardSeed, draft: CardDraft): string => {
  const entry = seed.entries[draft.entry]
  if (draft.sentence !== undefined || seed.sentence === undefined || entry === undefined) {
    return draft.sentence ?? ""
  }
  return markedSentence(seed.sentence.text, boldSpans(seed.sentence, seed.word, entry))
}

/** A sense's text as the user left it, or the server's glosses. */
export const senseText = (seed: CardSeed, draft: CardDraft, index: number): string => {
  const key = String(index)
  return draft.glosses !== undefined && Object.hasOwn(draft.glosses, key)
    ? draft.glosses[key]!
    : (seed.entries[draft.entry]?.senses[index]?.glosses.join("; ") ?? "")
}

const meaningHtml = (glosses: Array<string>): string =>
  glosses.length === 1
    ? `<p>${escapeHtml(glosses[0]!)}</p>`
    : `<ol>${glosses.map((gloss) => `<li>${escapeHtml(gloss)}</li>`).join("")}</ol>`

/** A link to the page, or its title alone for one Anki could not open, like the extension's own player. */
const sourceHtml = ({ url, title }: CardSeed["page"]): string => {
  const name = escapeHtml(title.trim() === "" ? url : title.trim())
  return /^https?:\/\//.test(url) ? `<a href="${escapeHtml(url)}">${name}</a>` : name
}

/** An entry with senses picked, and their texts as the card gets them. */
type Picked = { entry: LookupEntry; glosses: Array<string> }

/** The entries with senses picked, the drafted one first. Senses edited to nothing are left out. */
export const pickedEntries = (seed: CardSeed, draft: CardDraft): Array<Picked> => {
  const main = seed.entries[draft.entry]
  const picked: Array<Picked> = []
  if (main !== undefined) {
    picked.push({
      entry: main,
      glosses: draft.senses
        .filter((index) => index < main.senses.length)
        .map((index) => senseText(seed, draft, index).trim()),
    })
  }
  for (const [key, senses] of Object.entries(draft.also ?? {})) {
    const entry = seed.entries[Number(key)]
    if (entry !== undefined && Number(key) !== draft.entry) {
      picked.push({
        entry,
        glosses: senses
          .filter((index) => index < entry.senses.length)
          .map((index) => entry.senses[index]!.glosses.join("; ")),
      })
    }
  }
  return picked
    .map(({ entry, glosses }) => ({ entry, glosses: glosses.filter((gloss) => gloss !== "") }))
    .filter(({ glosses }) => glosses.length > 0)
}

/** The written meaning, when the card gets it. */
const ownMeaning = (draft: CardDraft): string | undefined => {
  const text = draft.own?.picked === true ? draft.own.text.trim() : ""
  return text === "" ? undefined : text
}

/** Whether the card has a meaning to send. */
export const hasMeaning = (seed: CardSeed, draft: CardDraft): boolean =>
  pickedEntries(seed, draft).length > 0 || ownMeaning(draft) !== undefined

const typed = (word: string): string => unstressed(word).normalize("NFC").toLowerCase()

/** Whether two words are the same, as typed. */
export const sameWord = (a: string, b: string): boolean => isSameLemma(typed(a), typed(b))

/** The entry for `word`: one with the same forms or none before one that only `sameWord` takes for it. */
export const entryFor = (entries: ReadonlyArray<LookupEntry>, word: string): LookupEntry | undefined =>
  entries.find(({ lemma }) => typed(lemma) === typed(word)) ??
  entries.find(({ lemma }) => sameWord(lemma, word))

/**
 * The entry whose reading, IPA, part of speech and recording the card gets: the first with senses picked. With only
 * the written meaning, the drafted entry, unless the card is on another word than its lemma.
 */
export const leadEntry = (seed: CardSeed, draft: CardDraft): LookupEntry | undefined => {
  const first = pickedEntries(seed, draft)[0]?.entry
  if (first !== undefined) {
    return first
  }
  const entry = seed.entries[draft.entry]
  return entry !== undefined && (draft.word === undefined || sameWord(draft.word, entry.lemma))
    ? entry
    : undefined
}

/** The card's words: each picked entry's lemma once, or the word the written meaning is for. */
export const cardWords = (seed: CardSeed, draft: CardDraft): Array<string> => {
  const lemmas = [...new Set(pickedEntries(seed, draft).map(({ entry }) => entry.lemma))]
  if (lemmas.length > 0) {
    return lemmas
  }
  const word = draft.word ?? seed.entries[draft.entry]?.lemma
  return word === undefined ? [] : [word]
}

/** Every field but `Audio`, which Anki fills when it stores the recording. Unset for an entry the seed lacks. */
export const noteFields = (
  seed: CardSeed,
  draft: CardDraft,
  ipa: boolean,
): Record<Exclude<Field, "Audio">, string> | undefined => {
  if (seed.entries[draft.entry] === undefined) {
    return undefined
  }
  const picked = pickedEntries(seed, draft)
  const words = cardWords(seed, draft)
  // On a card with two words, like a pun, each meaning says which word it is for.
  const glosses = picked.flatMap(({ entry, glosses }) =>
    words.length > 1 ? glosses.map((gloss) => `${unstressed(entry.lemma)}: ${gloss}`) : glosses,
  )
  const own = ownMeaning(draft)
  if (own !== undefined) {
    glosses.push(own)
  }
  const lead = leadEntry(seed, draft)
  const reading = lead?.pron?.reading
  const parts = [
    ...new Set(
      (picked.length > 0 ? picked.map(({ entry }) => entry) : lead === undefined ? [] : [lead]).map(
        ({ pos }) => posName(pos),
      ),
    ),
  ]
  return {
    Word: words.map(stressedHtml).join(" / "),
    Reading:
      lead === undefined || reading === undefined || reading === lead.lemma ? "" : stressedHtml(reading),
    Pronunciation: ipa ? escapeHtml(lead?.pron?.ipa?.[0] ?? "") : "",
    "Part of speech": escapeHtml(parts.filter((part) => part !== "").join(", ")),
    Meaning: glosses.length === 0 ? "" : meaningHtml(glosses),
    Sentence: markedHtml(draftSentence(seed, draft).trim()),
    Source: sourceHtml(seed.page),
  }
}
