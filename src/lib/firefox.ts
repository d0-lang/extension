/**
 * Firefox's name and version, from `runtime.getBrowserInfo`. Unset in Chrome, which does not have it. Zen says it is
 * Firefox there, with its own version apart as `zen`.
 */
export const firefoxInfo = async (): Promise<{ name: string; version: string; zen?: string } | undefined> => {
  const runtime = browser.runtime as {
    getBrowserInfo?: () => Promise<{ name: string; version: string; zen?: { version?: unknown } }>
  }
  if (runtime.getBrowserInfo === undefined) {
    return undefined
  }
  const { name, version, zen } = await runtime.getBrowserInfo()
  return { name, version, zen: typeof zen?.version === "string" ? zen.version : undefined }
}
