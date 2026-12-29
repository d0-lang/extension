/** Which languages a word can be in, going by the script it is written in. */

/** Scripts that `Intl` names as one, though they are several to a letter. */
const COMBINED: Record<string, Array<string>> = {
  Jpan: ["Hani", "Hira", "Kana"],
  Kana: ["Hani", "Hira", "Kana"],
  Kore: ["Hang", "Hani"],
  Hans: ["Hani"],
  Hant: ["Hani"],
}

/** Scripts a language is written in besides the one `Intl` takes for it, from CLDR. Latin is never needed. */
const OTHER_SCRIPTS: Record<string, Array<string>> = {
  arc: ["Hebr", "Syrc"],
  az: ["Arab", "Cyrl"],
  bs: ["Cyrl"],
  gag: ["Cyrl"],
  ha: ["Arab"],
  kk: ["Arab"],
  ks: ["Deva"],
  ku: ["Arab", "Cyrl"],
  ky: ["Arab"],
  mn: ["Mong"],
  ms: ["Arab"],
  pa: ["Arab"],
  pi: ["Deva", "Khmr", "Mymr", "Sinh", "Thai"],
  pnt: ["Cyrl"],
  ro: ["Cyrl"],
  rom: ["Cyrl"],
  sat: ["Beng", "Deva", "Orya"],
  sd: ["Deva"],
  sr: ["Cyrl"],
  tg: ["Arab"],
  tk: ["Arab", "Cyrl"],
  tly: ["Arab", "Cyrl"],
  tt: ["Arab"],
  ttt: ["Cyrl"],
  ug: ["Cyrl"],
  uz: ["Arab", "Cyrl"],
}

/** A script in a code, like `Latn` in `sr-Latn`. Read off the code, as `Intl` adds one to a code like `sh` itself. */
const NAMED_SCRIPT = /[-_][a-z]{4}(?:[-_]|$)/iu

/** Latin is left out, as words in it turn up in every language, like "CD" in Japanese. */
const TELLING_LETTERS = /[^\P{L}\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/gu

/** A Greek letter with no other beside it, as in "TNFα" and "β線", which is a symbol in any language. */
const GREEK_SYMBOL = /(?<!\p{Script=Greek})\p{Script=Greek}(?!\p{Script=Greek})/gu

/** Matches text in the scripts of the language `code`. Unset when its script is not known. */
const scriptsOf = (code: string): RegExp | undefined => {
  try {
    const { language, script } = new Intl.Locale(code).maximize()
    if (script === undefined) {
      return undefined
    }
    const others = NAMED_SCRIPT.test(code) ? [] : (OTHER_SCRIPTS[language] ?? [])
    const names = [...(COMBINED[script] ?? [script]), ...others]
    return new RegExp(`^[${names.map((name) => `\\p{scx=${name}}`).join("")}]*$`, "u")
  } catch {
    // Not a language tag, or a script this browser has no letters for.
    return undefined
  }
}

/** Whether `word` can be in the language `code`. Only a script the language does not use rules it out. */
export const canWrite = (code: string, word: string): boolean => {
  const letters = (word.replace(GREEK_SYMBOL, "").match(TELLING_LETTERS) ?? []).join("")
  return letters === "" || scriptsOf(code)?.test(letters) !== false
}

const RIGHT_TO_LEFT =
  /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}\p{Script=Hanifi_Rohingya}\p{Script=Mandaic}\p{Script=Mende_Kikakui}\p{Script=Samaritan}\p{Script=Yezidi}]/u

/** Whether `text` is written from right to left, by its first letter that has a script of its own. */
export const isRightToLeft = (text: string): boolean =>
  RIGHT_TO_LEFT.test(/[^\P{L}\p{Script=Common}\p{Script=Inherited}]/u.exec(text)?.[0] ?? "")

/** Whether `text` has letters of the Arabic script, which Persian and Urdu use too. */
export const isArabic = (text: string): boolean => /\p{Script=Arabic}/u.test(text)
