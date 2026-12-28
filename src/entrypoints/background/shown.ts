/** Keeps the lookup each tab's popover shows, for the report page, and ticks the first one off in Get started. */
import type { ShownLookupMessage } from "$lib/messages"
import { getServerByLang, markLookedUp, setLastLookup } from "$lib/storage"

/**
 * Stores `word`, `lang` and `server`, never the sentence or the page.
 * Nothing is stored without a tab, or once `lang` is no longer bound to `server`.
 */
export const rememberShown = async (
  { word, lang, server }: ShownLookupMessage,
  tab: { id?: number | undefined; incognito?: boolean } | undefined,
) => {
  const bound = (await getServerByLang())[lang]?.includes(server) === true
  if (tab?.id !== undefined && bound) {
    await Promise.all([setLastLookup(tab.id, { word, lang, server }, tab.incognito), markLookedUp()])
  }
}
