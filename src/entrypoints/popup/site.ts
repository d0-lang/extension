/** What the popup can switch for the site in the current tab. */
import {
  blockedSiteOf,
  contextSending,
  getServerByLang,
  getServers,
  sentenceServers,
  type BoundServer,
} from "$lib/storage"
import { getSubtitleSwitch, switchedSiteOf, type SwitchedSite } from "$lib/subtitle-sites"

export type SiteSwitches = {
  host: string
  /** What the switches are for: the host without `www.`, or the blocked entry it falls under. */
  name: string
  /** Whether servers get sentences from here. Unset when blocking the site would not decide it. */
  sentences: boolean | undefined
  /** Unset for a site whose subtitles have no switch of their own. */
  subtitles: { site: SwitchedSite; on: boolean } | undefined
}

/** Whether blocking a site keeps every sentence on it: a server gets some, and none gets them from all sites. */
const blockingDecides = (servers: ReadonlyArray<BoundServer>): boolean => {
  const sending = servers.map(contextSending)
  return sending.includes("unblocked") && !sending.includes("all")
}

/** Unset for a page that is not on a site, and when nothing can be switched on it. */
export const readSite = async (url: string | undefined): Promise<SiteSwitches | undefined> => {
  const page = URL.parse(url ?? "")
  if (page === null || !["http:", "https:"].includes(page.protocol)) {
    return undefined
  }
  const host = page.hostname
  const site = switchedSiteOf(host)
  const [servers, serverByLang, blocked, on] = await Promise.all([
    getServers(),
    getServerByLang(),
    blockedSiteOf(host),
    site === undefined ? undefined : getSubtitleSwitch(site),
  ])
  const sentences = blockingDecides(sentenceServers(servers, serverByLang))
    ? blocked === undefined
    : undefined
  const subtitles = site === undefined || on === undefined ? undefined : { site, on }
  return sentences === undefined && subtitles === undefined
    ? undefined
    : {
        host,
        name: (sentences === undefined ? undefined : blocked) ?? host.replace(/^www\./, ""),
        sentences,
        subtitles,
      }
}
