/** What a German ordinal follows: `am 17. Oktober`, `im 14. und 15. Jahrhundert`, `der 1. FC`, `seinem 50. Geburtstag`. Not `eine`, as in a grade: `eine 3.` */
const AFTER_ARTICLE =
  /(?:^|[^\p{L}\p{N}])(?:am|an|im|ins?|vom|zu[mr]|beim|de[rnms]|die|das|(?:jed|dies)e[rnms]?|ein(?:e[rnms])?|(?:[mds]ein|ihr|unse?r|eue?r)(?:e[rnms]?)?)\s+(?:\d{1,3}\.\s*(?:,|[-–]|und|oder|bis)\s*)*\d{1,3}\.\s*$/iu

const NUMBER = /(?:^|[^\p{L}\p{N}.])\d{1,3}\.\s*$/u

/** What a number counts with no article before it: `Köln, 5. September`, `Ende 19. Jahrhundert`. */
const COUNTED =
  /^(?:Januar|Jänner|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jahrhundert)/u

/**
 * Whether `before` ends in an ordinal of `after`, and not in the end of a sentence. The browser ends one at every
 * dot with a capital after it, as every German noun has. Other languages write months small. Before the first answer
 * on a page its language is unset, and may be German.
 */
export const isOrdinal = (before: string, after: string, locale: string | undefined): boolean =>
  (locale === undefined || locale.split("-")[0] === "de") &&
  (AFTER_ARTICLE.test(before) || (NUMBER.test(before) && COUNTED.test(after)))
