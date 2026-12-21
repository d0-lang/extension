/** What a lookup refused over changed policies brings up, and accepting them from the popover. */
import type { LegalDocument } from "$lib/dict"
import type { AcceptLegalMessage, LegalReview } from "$lib/messages"
import { acceptServerLegal, getServerIssues, getStoredServer } from "$lib/storage"
import { checkOneServer } from "./check"

/** The protocol's limit on metadata fetches a refused lookup starts, for each server. */
const RECHECK_MS = 5 * 60_000

const recheckKey = (url: string) => `legalRecheck:${url}`

/** Whether a refusal from `url` may fetch its metadata now. Kept in session storage, as the worker does not stay up. */
const mayRecheck = async (url: string): Promise<boolean> => {
  const key = recheckKey(url)
  const { [key]: last } = await browser.storage.session.get(key)
  if (typeof last === "number" && Date.now() - last < RECHECK_MS) {
    return false
  }
  await browser.storage.session.set({ [key]: Date.now() })
  return true
}

/**
 * After `url` refused a lookup over its policies: fetch its signed metadata, which pauses it when the policies did
 * change, and say what changed. Unset when the metadata shows no change, the fetch fails, or it ran too recently.
 */
export const legalReview = async (url: string): Promise<LegalReview | undefined> => {
  if (!(await mayRecheck(url))) {
    return undefined
  }
  const check = await checkOneServer(url)
  if (check.isErr() || check.value?.kind !== "legal") {
    return undefined
  }
  // The check may have followed a move, so the server is read at the address it stored.
  const [server, issues] = await Promise.all([getStoredServer(check.value.url), getServerIssues()])
  const issue = issues[check.value.url]
  if (server === undefined || issue?.kind !== "legal") {
    return undefined
  }
  const { pending } = issue
  const accepted = server.legal
  const documents: Array<LegalDocument> =
    pending === undefined || accepted === undefined || accepted === null
      ? []
      : [
          ...(accepted.privacyHash === pending.privacyHash ? [] : (["privacy"] as const)),
          ...(accepted.tosHash === pending.tosHash ? [] : (["tos"] as const)),
        ]
  return {
    url: server.url,
    serverName: server.name,
    documents,
    pending: documents.length === 0 ? undefined : pending,
  }
}

/** Accept the policies the popover showed, if they are still the ones waiting. */
export const acceptFromPopover = async ({
  url,
  privacyHash,
  tosHash,
}: AcceptLegalMessage): Promise<boolean> => {
  const issue = (await getServerIssues())[url]
  if (issue?.kind !== "legal" || issue.pending === undefined) {
    return false
  }
  if (issue.pending.privacyHash !== privacyHash || issue.pending.tosHash !== tosHash) {
    return false
  }
  return acceptServerLegal(url, issue.pending).unwrapOr(false)
}
