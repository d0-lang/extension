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
  az: ["Arab", "Cyrl"],
  bs: ["Cyrl"],
  ha: ["Arab"],
  kk: ["Arab"],
  ku: ["Arab", "Cyrl"],
  ky: ["Arab"],
  mn: ["Mong"],
  ms: ["Arab"],
  pa: ["Arab"],
  ro: ["Cyrl"],
  sd: ["Deva"],
  sr: ["Cyrl"],
  tg: ["Arab"],
  tk: ["Arab", "Cyrl"],
  tt: ["Arab"],
  ug: ["Cyrl"],
  uz: ["Arab", "Cyrl"],
}

/** A script in a code, like `Latn` in `sr-Latn`. Read off the code, as `Intl` adds one to a code like `sh` itself. */
const NAMED_SCRIPT = /[-_][a-z]{4}(?:[-_]|$)/iu

/** Latin is left out, as words in it turn up in every language, like "CD" in Japanese. */
const TELLING_LETTERS = /[^\P{L}\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/gu

/** A Greek letter on its own or next to Latin ones, as in "TNFα" and "μm", which is a symbol in any language. */
const GREEK_SYMBOL = /^\P{L}*\p{Script=Greek}\P{L}*$|\p{Script=Latin}/u

/** The letters of `word` that tell its language. */
const tellingLetters = (word: string): string => {
  const letters = (word.match(TELLING_LETTERS) ?? []).join("")
  return GREEK_SYMBOL.test(word) ? letters.replace(/\p{Script=Greek}/gu, "") : letters
}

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
  const letters = tellingLetters(word)
  return letters === "" || scriptsOf(code)?.test(letters) !== false
}
