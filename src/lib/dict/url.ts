import { err, ok, type Result } from "neverthrow"
import { invalidUrlError, type DictError } from "./errors"

const parseHttpUrl = (value: string): URL | undefined => {
  const url = URL.parse(value)
  return url !== null && (url.protocol === "https:" || url.protocol === "http:") ? url : undefined
}

export const isHttpUrl = (value: string): boolean => parseHttpUrl(value) !== undefined

export const isHttpsUrl = (value: string): boolean => parseHttpUrl(value)?.protocol === "https:"

/**
 * Canonical server URL, the key a server is pinned under. Keeps a subpath.
 * Spellings of one address (host case, default port, trailing slash) give one result.
 */
export const normalizeServerUrl = (value: string): Result<string, DictError> => {
  const url = parseHttpUrl(value)
  if (
    url === undefined ||
    url.username !== "" ||
    url.password !== "" ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    return err(invalidUrlError())
  }
  return ok(`${url.origin}${url.pathname.replace(/\/+$/, "")}`)
}

/** Whether `url` is on this computer. */
export const isLoopback = (url: string): boolean => {
  const host = URL.parse(url)?.hostname ?? ""
  return /^(.+\.)?localhost$/.test(host) || host === "[::1]" || /^127\.\d+\.\d+\.\d+$/.test(host)
}

/** Whether a server that moved off this computer is now someone else's to run, as far as the client can tell. */
export const leavesDevice = (from: string, to: string): boolean => isLoopback(from) && !isLoopback(to)

export const isDowngrade = (from: string, to: string): boolean =>
  from.startsWith("https:") && to.startsWith("http:")
