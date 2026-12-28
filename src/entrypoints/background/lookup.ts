/** Answers the content script's lookup requests. */
import { lookupWord, planLookup } from "$lib/dict"
import type { LegalReview, LookupReply, LookupRequestMessage } from "$lib/messages"
import { getPrivateLookups, getPrivateWindows, isSiteBlocked } from "$lib/storage"
import { legalReview } from "./legal"

/**
 * The host of the frame a message came from. A frame without one of its own, like `about:blank`, has the origin of
 * the page that made it. Unset when neither says, like for a sandboxed frame.
 */
export const senderHost = ({ url, origin }: { url?: string; origin?: string }): string | undefined =>
  URL.parse(url ?? "")?.hostname || URL.parse(origin ?? "")?.hostname || undefined

type Tab = { url?: string | undefined; incognito?: boolean }

/**
 * Whether `host`, a frame in `tab`, is a private place: when the frame's site or the tab's is blocked, or one of them is
 * not known, or the window is incognito and those count. The browser leaves out the address of a tab the extension may
 * not read.
 */
export const isPrivatePlace = async (host: string | undefined, tab: Tab | undefined): Promise<boolean> => {
  if (host === undefined || (tab !== undefined && tab.url === undefined)) {
    return true
  }
  if (tab?.incognito === true && (await getPrivateWindows())) {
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
  const isPrivate = await isPrivatePlace(host, tab)
  const lookups = isPrivate ? await getPrivateLookups() : undefined
  const plan = await planLookup(word, hints, lookups === "trusted")
  if (plan.isErr()) {
    return { ok: false, languages: [], paused: [], tried: [], error: plan.error }
  }
  const { languages, paused, held, targets } = plan.value
  const tried = targets.map(({ key }) => key)
  let review: LegalReview | undefined
  const hasReview = async (url: string) => (review = await legalReview(url)) !== undefined
  // "Every server" is the word only, for the ones set to all sites too.
  const sentence = lookups === "every" ? undefined : context
  return lookupWord(word, plan.value, sentence, isPrivate, hasReview).match(
    (outcome): LookupReply => ({ ok: true, languages, paused, held, tried, ...outcome }),
    (error): LookupReply => ({
      ok: false,
      languages,
      paused,
      held,
      tried,
      error,
      ...(review === undefined ? {} : { review }),
    }),
  )
}
