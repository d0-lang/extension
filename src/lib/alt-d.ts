import { firefoxInfo } from "./firefox"

/** The first Zen that keeps Alt + D for its address bar, as `[major, minor]`. */
const FIRST_KEEPING_ZEN = [1, 25] as const

/** Whether a Zen `version`, like `1.25.1b`, keeps Alt + D. False for one it can't read. */
export const zenKeepsAltD = (version: string): boolean => {
  const [major, minor] = version.split(".").map((part) => Number.parseInt(part, 10))
  if (major === undefined || minor === undefined || Number.isNaN(major) || Number.isNaN(minor)) {
    return false
  }
  return major > FIRST_KEEPING_ZEN[0] || (major === FIRST_KEEPING_ZEN[0] && minor >= FIRST_KEEPING_ZEN[1])
}

/**
 * Whether this browser keeps Alt + D for its address bar even when a page takes the key, as Zen does since 1.25. Only
 * a setting of the browser's own changes that, which the extension cannot reach.
 */
export const needsAltDFix = async (): Promise<boolean> => {
  const firefox = await firefoxInfo().catch(() => undefined)
  return firefox?.name === "Zen" && zenKeepsAltD(firefox.version)
}
