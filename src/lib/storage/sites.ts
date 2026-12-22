/** Sites blocked from sending the sentence around a word. */
import { updateSites } from "./lock"

/** Host → `false` where lookups do not send the sentence around the word. A host also covers its subdomains. Any `true` is left from older builds and ignored. */
export type ContextSites = Record<string, boolean>

const empty = {
  contextSites: {} as ContextSites,
}

export const getContextSites = async (): Promise<ContextSites> => {
  const { contextSites } = await browser.storage.local.get("contextSites")
  return contextSites !== undefined && typeof contextSites === "object" && !Array.isArray(contextSites)
    ? (contextSites as ContextSites)
    : empty.contextSites
}

/** `example.com.` is the same site as `example.com`. */
const withoutDot = (host: string): string => host.replace(/\.$/, "")

/** `host` without a leading `www.`, unless only a top-level domain would be left, as with `www.de`. */
export const withoutWww = (host: string): string => host.replace(/^www\.(?=[^.]+\.[^.])/, "")

const covers = (blocked: string, host: string): boolean =>
  `.${withoutDot(host)}`.endsWith(`.${withoutDot(blocked)}`)

/** Blocked hosts, without what `keep` rejects. */
const blockedSites = (sites: ContextSites, keep: (blocked: string) => boolean): ContextSites =>
  Object.fromEntries(Object.entries(sites).filter(([blocked, on]) => on === false && keep(blocked)))

/** The blocked entries `host` falls under: itself and its parent domains, the widest first. */
export const blockedSitesOf = async (host: string): Promise<Array<string>> =>
  Object.keys(blockedSites(await getContextSites(), (blocked) => covers(blocked, host))).sort(
    (a, b) => a.length - b.length,
  )

/** Whether `host` or a parent domain of it is blocked. */
export const isSiteBlocked = async (host: string): Promise<boolean> => (await blockedSitesOf(host)).length > 0

/** Blocks `site`. Entries it covers stay, so unblocking it later does not unblock them. */
export const blockContextSite = (site: string): Promise<void> =>
  updateSites(async () => {
    await browser.storage.local.set({
      contextSites: {
        ...blockedSites(await getContextSites(), () => true),
        [site]: false,
      },
    })
  })

/** Unblocks these entries alone. Another one can still block the same hosts. */
export const unblockSites = (entries: ReadonlyArray<string>): Promise<void> =>
  updateSites(async () => {
    await browser.storage.local.set({
      contextSites: blockedSites(await getContextSites(), (blocked) => !entries.includes(blocked)),
    })
  })
