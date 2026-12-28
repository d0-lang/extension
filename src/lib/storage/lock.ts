/**
 * Runs `update` while no other extension page or the background runs one, so reading a server key and writing it back
 * cannot drop a change made in between. Content scripts must not call it: their pages have their own locks.
 */
export const updateServers = async <T>(update: () => Promise<T>): Promise<T> =>
  // The DOM types do not unwrap the callback's promise, though the lock does.
  await navigator.locks.request("servers", update)

/** As `updateServers`, for the blocked sites, which the popup and settings both change. */
export const updateSites = async <T>(update: () => Promise<T>): Promise<T> =>
  await navigator.locks.request("sites", update)

/**
 * Runs `check` once every earlier check of the server at `url` is done and saved. A check then never overwrites what one
 * with newer metadata found.
 */
export const checkInTurn = async <T>(url: string, check: () => Promise<T>): Promise<T> =>
  await navigator.locks.request(`check:${url}`, check)

/**
 * Runs `use` once everything asked for earlier on the last lookup of tab `tabId` is done, so an older lookup never
 * replaces a newer one, and a report opens on the newest.
 */
export const lastLookupInTurn = async <T>(tabId: number, use: () => Promise<T>): Promise<T> =>
  await navigator.locks.request(`lastLookup:${tabId}`, use)
