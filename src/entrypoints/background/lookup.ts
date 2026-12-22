/** Answers the content script's lookup requests. */
import { lookupWord, planLookup } from "$lib/dict"
import type { LegalReview, LookupReply, LookupRequestMessage } from "$lib/messages"
import { isSiteBlocked } from "$lib/storage"
import { legalReview } from "./legal"

/**
 * The host of the frame a message came from. A frame without one of its own, like `about:blank`, has the origin of
 * the page that made it. Unset when neither says, like for a sandboxed frame.
 */
export const senderHost = ({ url, origin }: { url?: string; origin?: string }): string | undefined =>
  URL.parse(url ?? "")?.hostname || URL.parse(origin ?? "")?.hostname || undefined

type Tab = { url?: string | undefined }

/**
 * Whether a sentence picked on `host`, a frame in `tab`, stays here: when the frame's site or the tab's is blocked, or
 * one of them is not known. The browser leaves out the address of a tab the extension may not read.
 */
export const keepsSentence = async (host: string | undefined, tab: Tab | undefined): Promise<boolean> => {
  if (host === undefined || (tab !== undefined && tab.url === undefined)) {
    return true
  }
  const page = URL.parse(tab?.url ?? "")?.hostname || host
  return (await isSiteBlocked(host)) || (page !== host && (await isSiteBlocked(page)))
}

/**
 * `host` is the frame the word was picked in, and `tab` the tab it is in.
 * A server that refused the word over changed policies is checked, and the reply says what to review. With nothing to
 * review, the servers after it are asked.
 */
export const answer = async (
  { word, hints, context }: LookupRequestMessage,
  host: string | undefined,
  tab: Tab | undefined,
): Promise<LookupReply> => {
  const [plan, siteBlocked] = await Promise.all([planLookup(word, hints), keepsSentence(host, tab)])
  if (plan.isErr()) {
    return { ok: false, languages: [], paused: [], tried: [], error: plan.error }
  }
  const { languages, paused, targets } = plan.value
  const tried = targets.map(({ key }) => key)
  let review: LegalReview | undefined
  const hasReview = async (url: string) => (review = await legalReview(url)) !== undefined
  return lookupWord(word, plan.value, context, siteBlocked, hasReview).match(
    (outcome): LookupReply => ({ ok: true, languages, paused, tried, ...outcome }),
    (error): LookupReply => ({
      ok: false,
      languages,
      paused,
      tried,
      error,
      ...(review === undefined ? {} : { review }),
    }),
  )
}
