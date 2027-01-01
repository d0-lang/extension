/** The lines under a headword that say which of its forms was looked up. */
import type { EntryForm, LookupEntry } from "$lib/dict/types"

/** Forms on one line, with what is true of all of them after the last. */
export type FormLine = { forms: Array<EntryForm>; labels: Array<string>; gloss: string | undefined }

/** An entry's labels that no form of it has: those of the headword (`f`, `inan`). */
export const headwordLabels = ({ labels = [], forms = [] }: LookupEntry): Array<string> =>
  labels.filter((label) => !forms.some((form) => form.labels?.includes(label)))

const isWorthShowing = (form: EntryForm, showIpa: boolean, showLabels: boolean): boolean =>
  // NFC, so only marks a text leaves out are left (`руки́`, `لَيْسَتْ`, not `Mütter`).
  /\p{M}/u.test(form.text.normalize("NFC")) ||
  (form.gloss ?? "") !== "" ||
  (form.pron?.audio ?? []).length > 0 ||
  (form.pron?.reading ?? form.text) !== form.text ||
  (showIpa && (form.pron?.ipa ?? []).length > 0) ||
  (showLabels && (form.labels ?? []).length > 0)

/**
 * The entry's forms by line. Forms the dictionary gives the same labels share one, since it does not say which of
 * them is which. A form that would only repeat the word on the page is left out.
 */
export const formLines = (
  { forms = [] }: LookupEntry,
  showIpa: boolean,
  showLabels: boolean,
): Array<FormLine> => {
  const lines: Array<FormLine> = []
  for (const form of forms.filter((one) => isWorthShowing(one, showIpa, showLabels))) {
    const labels = showLabels ? (form.labels ?? []) : []
    const same = lines.find(
      (line) => line.gloss === form.gloss && line.labels.join("\n") === labels.join("\n"),
    )
    if (same === undefined) {
      lines.push({ forms: [form], labels, gloss: form.gloss })
    } else {
      same.forms.push(form)
    }
  }
  return lines
}
