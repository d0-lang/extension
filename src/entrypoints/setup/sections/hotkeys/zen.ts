import { firefoxInfo } from "$lib/firefox"

/** Whether this is Zen, which keeps Alt + D for its address bar even when a page takes the key. */
export const isZen = async (): Promise<boolean> => {
  const firefox = await firefoxInfo().catch(() => undefined)
  return firefox?.name === "Zen"
}
