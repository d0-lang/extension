/** What the popup can switch for the site in the current tab. */
import {
  blockedSitesOf,
  contextSending,
  getPrivateLookups,
  getPrivateWindows,
  getServerByLang,
  getServers,
  pairsOn,
  sentenceServers,
  trustedServers,
  withoutWww,
  type BoundServer,
  type PrivateLookups,
} from "$lib/storage"
import { getSubtitleSwitch, switchedSiteOf, type SwitchedSite } from "$lib/subtitle-sites"

export type SiteSwitches = {
  host: string
  /** What the switches are for: the host without `www.`, or the blocked entry it falls under. */
  name: string
  /** The blocked entries it falls under, which switching sentences on removes. */
  blocks: Array<string>
  /** Whether servers get sentences from here. Unset when blocking the site would not decide it, or `isPrivate` says it. */
  sentences: boolean | undefined
  /** Whether words from here stay with the `trusted` servers. Unset when blocking the site would not decide it. */
  isPrivate: { on: boolean; trusted: Array<string> } | undefined
  /** Unset for a site whose subtitles have no switch of their own. */
  subtitles: { site: SwitchedSite; on: boolean } | undefined
}

/**
 * Whether blocking a site keeps every sentence on it: a server gets some, and none gets them from private places, which
 * the ones set to all sites do unless every server gets the word only.
 */
const blockingDecides = (servers: ReadonlyArray<BoundServer>, lookups: PrivateLookups): boolean => {
  const sending = servers.map(contextSending)
  return lookups === "every"
    ? sending.some((choice) => choice !== "none")
    : sending.includes("unblocked") && !sending.includes("all")
}

/**
 * What can be switched for the site in `tab`. Unset for a page that is not on a site, and when nothing can be. In an
 * incognito window that counts as private, blocking the site changes nothing.
 */
export const readSite = async (
  tab: { url?: string | undefined; incognito?: boolean } | undefined,
): Promise<SiteSwitches | undefined> => {
  const page = URL.parse(tab?.url ?? "")
  if (page === null || !["http:", "https:"].includes(page.protocol)) {
    return undefined
  }
  const host = page.hostname
  const site = switchedSiteOf(host)
  const [servers, serverByLang, blocks, lookups, windows, on] = await Promise.all([
    getServers(),
    getServerByLang(),
    blockedSitesOf(host),
    getPrivateLookups(),
    getPrivateWindows(),
    site === undefined ? undefined : getSubtitleSwitch(site),
  ])
  const decided = tab?.incognito === true && windows
  const trusted = lookups === "trusted" ? trustedServers(servers, serverByLang) : []
  const others = Object.values(servers).filter(
    (server) => !trusted.includes(server) && pairsOn(serverByLang, server.url).length > 0,
  )
  const isPrivate =
    !decided && trusted.length > 0 && others.length > 0
      ? { on: blocks.length > 0, trusted: trusted.map(({ name }) => name) }
      : undefined
  const sentences =
    !decided && isPrivate === undefined && blockingDecides(sentenceServers(servers, serverByLang), lookups)
      ? blocks.length === 0
      : undefined
  const subtitles = site === undefined || on === undefined ? undefined : { site, on }
  return sentences === undefined && isPrivate === undefined && subtitles === undefined
    ? undefined
    : {
        host,
        name:
          (sentences === undefined && isPrivate === undefined ? undefined : blocks[0]) ?? withoutWww(host),
        blocks,
        sentences,
        isPrivate,
        subtitles,
      }
}
