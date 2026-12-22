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

/** Whether a sentence picked on `host`, a frame of a page on `page`, stays here: when either is blocked or `host` is unknown. */
export const keepsSentence = async (host: string | undefined, page: string | undefined): Promise<boolean> =>
  host === undefined ||
  (await isSiteBlocked(host)) ||
  (page !== undefined && page !== host && (await isSiteBlocked(page)))

/**
 * `host` is the frame the word was picked in, and `page` the one in the tab's address.
 * A server that refused the word over changed policies is checked, and the reply says what to review. With nothing to
 * review, the servers after it are asked.
 */
export const answer = async (
  { word, hints, context }: LookupRequestMessage,
  host: string | undefined,
  page: string | undefined,
): Promise<LookupReply> => {
  const [plan, siteBlocked] = await Promise.all([planLookup(word, hints), keepsSentence(host, page)])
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
