/** What the card view says about an AI card, beside the card itself. */
import { posName } from "$lib/popover/labels"
import { unstressed } from "$lib/popover/stress"
import type { CardDraft, CardSeed } from "$lib/storage"
import { cardWords, sameWord } from "../fields"

/** `warn` is for what the AI changed, which deserves a look before sending. */
export type CardNote = { text: string; warn?: boolean }

const named = (seed: CardSeed, index: number): string => {
  const entry = seed.entries[index]
  if (entry === undefined) {
    return seed.word
  }
  const pos = posName(entry.pos)
  return pos === "" ? unstressed(entry.lemma) : `${unstressed(entry.lemma)} (${pos})`
}

/**
 * The notes for `seed`'s card: what the AI wrote, changed or was unsure of, and words also kept from other sentences
 * or already in Anki. `others` are the other AI cards, and `inAnki` the lemmas Anki has a note for.
 */
export const cardNotes = (
  seed: CardSeed,
  draft: CardDraft,
  others: ReadonlyArray<CardSeed>,
  inAnki: Record<string, boolean>,
): Array<CardNote> => {
  const ai = draft.ai
  const notes: Array<CardNote> = []
  const words = cardWords(seed, draft)
  const ownPicked = draft.own?.picked === true
  if (
    ai?.from !== undefined &&
    draft.word !== undefined &&
    words.some((word) => sameWord(word, draft.word!))
  ) {
    const word = unstressed(draft.word)
    notes.push({ text: `The AI changed the word from ${unstressed(ai.from)} to ${word}.`, warn: true })
    if (ownPicked) {
      notes.push({
        text:
          ai.found === true
            ? `The AI wrote this meaning. The dictionary has meanings for ${word} too: Edit to use one.`
            : `The AI wrote this meaning. The dictionary has nothing for ${word}.`,
        warn: true,
      })
    }
  } else if (ai?.flag === "own" && ownPicked) {
    notes.push({ text: "The AI wrote this meaning.", warn: true })
  }
  if (ai?.flag === "unsure") {
    notes.push({ text: ai.note === undefined ? "The AI is unsure." : `The AI is unsure: ${ai.note}` })
  }
  // Only while the entry is still the one the AI picked, not one the user moved to.
  if (ai?.entry !== undefined && ai.entry === draft.entry && draft.entry !== seed.entry) {
    notes.push({ text: `You kept ${named(seed, seed.entry)}. The AI picked ${named(seed, draft.entry)}.` })
  }
  const twin = others.some(
    (other) =>
      other.id !== seed.id &&
      other.lang === seed.lang &&
      other.draft !== undefined &&
      cardWords(other, other.draft).join("/") === words.join("/"),
  )
  if (twin) {
    notes.push({ text: "Also kept from another sentence. Both become cards." })
  }
  const known = words.filter((word) => inAnki[word] === true)
  if (known.length > 0) {
    notes.push({ text: `Anki already has a card for ${known.map(unstressed).join(" / ")}.` })
  }
  return notes
}
