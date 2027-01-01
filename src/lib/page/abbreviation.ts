/** No part of a word may stand before an abbreviation. An article may: Italian `l'avv. Rossi`. */
const ALONE = "(?:^|[^\\p{L}\\p{N}.-])"

const endsIn = (abbreviations: string): RegExp => new RegExp(`${ALONE}(?:${abbreviations})\\.\\s*$`, "u")

/**
 * What a name or the rest of the abbreviation follows, by language. Only ones that don't end a sentence: not `usw.`,
 * `etc.`, `a.C.` or `U.S.`, nor a unit of measure (`500 г.` is grams, `г. Иркутск` a city)
 * or a word (Russian `нем.`, also `о нём`).
 */
const ABBREVIATIONS: Readonly<Record<string, RegExp>> = {
  de: endsIn(
    "[zZ]|[zZ]\\.\\s?B|[dvui]|d\\.\\s?h|u\\.\\s?a|i\\.\\s?d|bzw|ca|[vV]gl|sog|evtl|ggf|inkl|geb|lat|engl|griech|Mio|Mrd|St|[hH]l|Dr|Prof",
  ),
  en: endsIn("Mrs?|Ms|Dr|Prof|St|Mt|Av|Gen|Col|Capt|Sgt|Lt|Sen|Gov|vs|cf|ca|e\\.\\s?g|i\\.\\s?e"),
  es: endsIn("Sr(?:a|ta)?|Dra?|Dña|Prof|Avda?|EE|p\\.\\s?ej|[ads]"),
  fr: endsIn("MM?|Dr|Pr|[cC]f|av|apr"),
  it: endsIn("[sS]igg?|[dD]ott|Dr|[pP]rof|[iI]ng|[aA]vv|[cC]fr|cd|es"),
  lv: endsIn("[dD]r|[pP]rof|[sS]v|t\\.\\s?s"),
  pl: endsIn("[śŚ]w|im|ul|al|m\\.\\s?in|[kK]s|np|ang|łac|niem|fr|tzw|tj|pt|[pP]rof|[dD]r|hab|inż|W \\d{4} r"),
  ru: endsIn("ул|пос|пл|просп|пер|св|проф|акад|англ|фр|лат|греч|эст|т\\.\\s?[ек]|(?<!\\d\\s*)(?:г|т|см)"),
  uk: endsIn("вул|пл|просп|св|проф|акад|ім|див|англ|нім|фр|лат|пол|угор|рос|(?<!\\d\\s*)[мсорт]"),
}

/** What counts something in any language: `Art. 5`, `Nr. 2`, `op. 28`, `pp. 348`. Other words end a sentence there. */
const BEFORE_NUMBER = endsIn(
  "[aA]rtt?|Abs|Abb|BGBl|Bd|N[or]|[nN]r|n|núm|pp?|pág|S|str|op|ust|poz|ok|[vV]ol|[fF]ig|plkst|godz|ст|п|гл|рис|стр",
)
/** `I` alone is a word: `No. I think…`, Polish `Ok. I co?` */
const NUMBER = /^(?:\p{Nd}|(?!I(?!\p{L}))[IVX]+(?!\p{L}))/u

/** An initial in a name: `Andrew S. Tanenbaum`. `I`, `V` and `X` are numbers more often (`Carlos I.`). */
const INITIAL = /(?:\p{Lu}\p{Ll}+|(?<!\p{L})\p{Lu}\.)\s+(?![IVX])\p{Lu}\.\s*$/u
/** The same in languages that write most names so, whatever comes before: `to rakstīja K. Bērziņš`. */
const INITIAL_ANYWHERE = /(?:[^\s.!?…]|(?<!\p{L})\p{Lu}\.)\s+[(„«"]?(?![IVX])\p{Lu}\.\s*$/u
/** What a letter names, not a person: `Serie A.`, `витамин С.` */
const LETTERED =
  /^(?:seri[ea]|gr(?:ou|u|o)pp?|plan|type|class|metro|[vw]itamin|в[иі]там[иі]н|план|груп|клас)/iu
const isLettered = (before: string): boolean =>
  LETTERED.test(/(\p{L}+)\s+\p{Lu}\.\s*$/u.exec(before)?.[1] ?? "")
/** No language has neither, nor has German, where every noun looks like a first name: `Vitamin C.` */
const initialIn = (language: string | undefined): RegExp | undefined =>
  language === undefined || language === "de"
    ? undefined
    : ["lv", "pl", "ru", "uk"].includes(language)
      ? INITIAL_ANYWHERE
      : INITIAL
const NAME = /^(?:\p{Lu}\p{Ll}|\p{Lu}\.)/u

/**
 * Whether `before` ends in an abbreviation that goes on with `after`, and not in the end of a sentence. With no language
 * (before the first answer on a page) the lists are left out: one language's abbreviation is another's word (`es`, `lat`).
 */
export const isAbbreviation = (before: string, after: string, locale: string | undefined): boolean => {
  const language = locale?.split("-")[0]
  return (
    (language !== undefined && ABBREVIATIONS[language]?.test(before) === true) ||
    (BEFORE_NUMBER.test(before) && NUMBER.test(after)) ||
    (NAME.test(after) && initialIn(language)?.test(before) === true && !isLettered(before))
  )
}
