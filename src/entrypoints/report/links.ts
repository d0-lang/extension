/**
 * The report page's links. Neither carries the sentence around the word or the page the user is on:
 * a link is built only from the fields named here.
 */
import { wordReportLink } from "$lib/report-link"
import type { LastLookup, Servers } from "$lib/storage"

/** The report form for this repo, which opens the issue here without a GitHub account (d0-lang/report). */
const PAGE_ISSUE_FORM = "https://report.dadict.com/extension/page"

/** The "wrong or missing meaning" choice: what it opens, and the word and host it names. */
export type WordReport = { href: string; word: string; host: string }

/** Unset before the tab's first answered lookup, or when the server that answered it has no `report_url`. */
export const wordReport = (
  lookup: LastLookup | undefined,
  servers: Servers,
  version: string,
): WordReport | undefined => {
  if (lookup === undefined) {
    return undefined
  }
  const reportUrl = servers[lookup.server]?.reportUrl
  const url = reportUrl === undefined ? undefined : wordReportLink(reportUrl, lookup, version)
  return url === undefined ? undefined : { href: url.href, word: lookup.word, host: url.host }
}

/** The version as a page report names it: `0.6.0 (a1b2c3d)`, or just `0.6.0` when the commit is not known. */
export const buildName = (version: string, commit: string | undefined): string =>
  commit ? `${version} (${commit})` : version

/** The "Doesn't work on a page" form, with the browser and the extension version filled in. */
export const pageIssueLink = (browserName: string | undefined, version: string): string => {
  const url = new URL(PAGE_ISSUE_FORM)
  if (browserName !== undefined) {
    url.searchParams.set("browser", browserName)
  }
  url.searchParams.set("version", version)
  return url.href
}
