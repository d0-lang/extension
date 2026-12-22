/** Which languages a word can be in, going by the script it is written in. */

/** Scripts that `Intl` names as one, though they are several to a letter. */
const COMBINED: Record<string, Array<string>> = {
  Jpan: ["Hani", "Hira", "Kana"],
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
  tg: ["Arab"],
  tk: ["Arab", "Cyrl"],
  tt: ["Arab"],
  ug: ["Cyrl"],
  uz: ["Arab", "Cyrl"],
}

/** Latin is left out, as words in it turn up in every language, like "CD" in Japanese. */
const TELLING_LETTERS = /[^\P{L}\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/gu

/** Matches text in the scripts of the language `code`. Unset when its script is not known. */
const scriptsOf = (code: string): RegExp | undefined => {
  try {
    const locale = new Intl.Locale(code)
    const { language, script } = locale.maximize()
    if (script === undefined) {
      return undefined
    }
    const others = locale.script === undefined ? (OTHER_SCRIPTS[language] ?? []) : []
    const names = [...(COMBINED[script] ?? [script]), ...others]
    return new RegExp(`^[${names.map((name) => `\\p{scx=${name}}`).join("")}]*$`, "u")
  } catch {
    // Not a language tag, or a script this browser has no letters for.
    return undefined
  }
}

/** Whether `word` can be in the language `code`. Only a script the language does not use rules it out. */
export const canWrite = (code: string, word: string): boolean => {
  const letters = (word.match(TELLING_LETTERS) ?? []).join("")
  return letters === "" || scriptsOf(code)?.test(letters) !== false
}
