/** What the popup can switch for the site in the current tab. */
import {
  blockedSitesOf,
  contextSending,
  getServerByLang,
  getServers,
  sentenceServers,
  withoutWww,
  type BoundServer,
} from "$lib/storage"
import { getSubtitleSwitch, switchedSiteOf, type SwitchedSite } from "$lib/subtitle-sites"

export type SiteSwitches = {
  host: string
  /** What the switches are for: the host without `www.`, or the blocked entry it falls under. */
  name: string
  /** The blocked entries it falls under, which switching sentences on removes. */
  blocks: Array<string>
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
  const [servers, serverByLang, blocks, on] = await Promise.all([
    getServers(),
    getServerByLang(),
    blockedSitesOf(host),
    site === undefined ? undefined : getSubtitleSwitch(site),
  ])
  const sentences = blockingDecides(sentenceServers(servers, serverByLang)) ? blocks.length === 0 : undefined
  const subtitles = site === undefined || on === undefined ? undefined : { site, on }
  return sentences === undefined && subtitles === undefined
    ? undefined
    : {
        host,
        name: (sentences === undefined ? undefined : blocks[0]) ?? withoutWww(host),
        blocks,
        sentences,
        subtitles,
      }
}
