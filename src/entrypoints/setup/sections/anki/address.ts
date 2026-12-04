import { DEFAULT_ANKI_URL } from "$lib/anki/connect"

/** The add-on's default port, for an address typed without one. */
const ANKI_PORT = "8765"

/** Whether requests to `url` cross a network unencrypted: plain `http` to anywhere but this computer. */
export const isPlainRemote = (url: string): boolean => {
  const parsed = URL.parse(url)
  if (parsed === null || parsed.protocol !== "http:") {
    return false
  }
  const host = parsed.hostname
  return !(host === "localhost" || host === "[::1]" || /^127\.\d+\.\d+\.\d+$/.test(host))
}

/**
 * The AnkiConnect address a typed one means, or unset when it is not one. Empty is the default address.
 * Without a scheme it is `http`, which the add-on serves, and without a port too it gets the add-on's.
 */
export const ankiAddress = (input: string): string | undefined => {
  const text = input.trim()
  if (text === "") {
    return DEFAULT_ANKI_URL
  }
  const typedScheme = text.includes("://")
  const url = URL.parse(typedScheme ? text : `http://${text}`)
  if (url === null || !["http:", "https:"].includes(url.protocol) || url.hostname === "") {
    return undefined
  }
  if (url.username !== "" || url.password !== "") {
    return undefined
  }
  // `URL` drops a port that is the scheme's own, so this reads what was typed, before any path.
  const authority = text.split(/[/?#]/, 1)[0]!
  if (!typedScheme && !/:\d+$/.test(authority)) {
    url.port = ANKI_PORT
  }
  return url.pathname === "/" ? url.origin : `${url.origin}${url.pathname.replace(/\/$/, "")}`
}
