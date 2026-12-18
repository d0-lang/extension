/**
 * A link to a server's report page for one word, as the protocol builds it. It carries neither the sentence around
 * the word nor the page the user is on: only the fields named here.
 */
import type { LastLookup } from "./storage"

/** The client name in `client`, as the protocol spells it: `dadict/0.6.0`. */
const CLIENT_NAME = "dadict"

/** `reportUrl` with `word`, `lang` and `client` added to the query it already has. Unset unless it is `https`. */
export const wordReportLink = (
  reportUrl: string,
  { word, lang }: Pick<LastLookup, "word" | "lang">,
  version: string,
): URL | undefined => {
  const url = URL.parse(reportUrl)
  if (url === null || url.protocol !== "https:") {
    return undefined
  }
  url.searchParams.append("word", word)
  url.searchParams.append("lang", lang)
  url.searchParams.append("client", `${CLIENT_NAME}/${version}`)
  return url
}
