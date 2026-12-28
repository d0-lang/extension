/** Private places: the blocked sites, and incognito windows while they count as one. */

/** Which servers a word from a private place goes to: the trusted ones while there are any, or every one. */
export type PrivateLookups = "trusted" | "every"

/** The storage keys that decide what is private, and which servers are asked there. */
export const PRIVATE_KEYS = ["contextSites", "privateWindows", "privateLookups"]

const empty = {
  privateWindows: true,
  privateLookups: "trusted" as PrivateLookups,
}

/** Whether every site in an incognito window is a private place. */
export const getPrivateWindows = async (): Promise<boolean> => {
  const { privateWindows } = await browser.storage.local.get("privateWindows")
  return typeof privateWindows === "boolean" ? privateWindows : empty.privateWindows
}

export const setPrivateWindows = async (privateWindows: boolean): Promise<void> => {
  await browser.storage.local.set({ privateWindows })
}

export const getPrivateLookups = async (): Promise<PrivateLookups> => {
  const { privateLookups } = await browser.storage.local.get("privateLookups")
  return privateLookups === "every" ? privateLookups : empty.privateLookups
}

export const setPrivateLookups = async (privateLookups: PrivateLookups): Promise<void> => {
  await browser.storage.local.set({ privateLookups })
}
