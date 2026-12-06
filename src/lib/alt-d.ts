import { firefoxInfo } from "./firefox"

/**
 * Whether this browser keeps Alt + D for its address bar even when a page takes the key, as Zen does since 1.25. Only
 * a setting of the browser's own changes that, which the extension cannot reach.
 */
export const needsAltDFix = async (): Promise<boolean> => {
  const firefox = await firefoxInfo().catch(() => undefined)
  return firefox?.name === "Zen"
}
