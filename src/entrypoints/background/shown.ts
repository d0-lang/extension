/** Keeps the lookup each tab's popover shows, for the report page, and ticks the first one off in Get started. */
import type { ShownLookupMessage } from "$lib/messages"
import { clearLastLookup, getServerByLang, markLookedUp, setLastLookup } from "$lib/storage"

/**
 * Stores `word`, `lang` and `server`, never the sentence or the page.
 * Without a lookup, or once its `lang` is no longer bound to its `server`, the tab's last one goes, so a report is never
 * on a word the popover no longer shows.
 */
export const rememberShown = async (
  { lookup }: ShownLookupMessage,
  tab: { id?: number | undefined; incognito?: boolean } | undefined,
) => {
  if (tab?.id === undefined) {
    return
  }
  if (lookup === undefined || (await getServerByLang())[lookup.lang]?.includes(lookup.server) !== true) {
    await clearLastLookup(tab.id)
    return
  }
  await Promise.all([setLastLookup(tab.id, lookup, tab.incognito), markLookedUp()])
}
