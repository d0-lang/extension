/**
 * Runs `update` while no other extension page or the background runs one, so reading a server key and writing it back
 * cannot drop a change made in between. Content scripts must not call it: their pages have their own locks.
 */
export const updateServers = async <T>(update: () => Promise<T>): Promise<T> =>
  // The DOM types do not unwrap the callback's promise, though the lock does.
  await navigator.locks.request("servers", update)
