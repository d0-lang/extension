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

const covers = (blocked: string, host: string): boolean => host === blocked || host.endsWith(`.${blocked}`)

/** Blocked hosts, without what `keep` rejects. */
const blockedSites = (sites: ContextSites, keep: (blocked: string) => boolean): ContextSites =>
  Object.fromEntries(Object.entries(sites).filter(([blocked, on]) => on === false && keep(blocked)))

/** The blocked entry `host` falls under: itself or a parent domain. The widest one when there are several. */
export const blockedSiteOf = async (host: string): Promise<string | undefined> =>
  Object.keys(blockedSites(await getContextSites(), (blocked) => covers(blocked, host))).sort(
    (a, b) => a.length - b.length,
  )[0]

/** Whether `host` or a parent domain of it is blocked. */
export const isSiteBlocked = async (host: string): Promise<boolean> =>
  (await blockedSiteOf(host)) !== undefined

/** Blocks `host` without `www.`. Entries it covers stay, so unblocking it later does not unblock them. */
export const blockContextSite = (host: string): Promise<void> =>
  updateSites(async () => {
    const site = host.replace(/^www\./, "")
    await browser.storage.local.set({
      contextSites: {
        ...blockedSites(await getContextSites(), () => true),
        [site]: false,
      },
    })
  })

/** Unblocks `host` up to `widest`, the entry the user was shown. One added above it meanwhile still blocks `host`. */
export const unblockSite = (host: string, widest: string): Promise<void> =>
  updateSites(async () => {
    await browser.storage.local.set({
      contextSites: blockedSites(
        await getContextSites(),
        (blocked) => !covers(blocked, host) || !covers(widest, blocked),
      ),
    })
  })

/** Unblocks this one entry. A parent domain can still block `host`. */
export const removeContextSite = (host: string): Promise<void> =>
  updateSites(async () => {
    const { [host]: _old, ...rest } = await getContextSites()
    await browser.storage.local.set({ contextSites: rest })
  })
