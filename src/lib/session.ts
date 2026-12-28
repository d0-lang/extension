/**
 * What a page remembers between lookups: the language and server the user picked, the language that last answered,
 * and recent replies.
 * All of it ends with the page, so no list of visited sites gets stored.
 */
import type { LookupContext } from "$lib/dict/api"
import { requestLookup, type LookupReply } from "$lib/messages"
import { parseRoute } from "$lib/storage/routes"
import { contextText, detectLanguages } from "./page/language"

const MAX_CACHED_REPLIES = 200

export const createSession = () => {
  /** A route key, or a pair for each of its routes. */
  let pinned: string | undefined
  /** A pair. */
  let lastWorked: string | undefined
  /** The routes the last reply says get a word from this private place only when picked for it. */
  let held: ReadonlyArray<string> = []
  const replies = new Map<string, LookupReply>()
  /** Counts the clears, so a reply asked for before one is not kept after it. */
  let clears = 0

  /**
   * `language` is the only one asked. Without it, servers rank by the pinned one and by `known`, the language the text is
   * known to be in, or else by the language detected around `element`.
   */
  const search = async (
    word: string,
    element: Element | null,
    language: string | undefined,
    context?: LookupContext,
    known?: string,
  ): Promise<LookupReply> => {
    const remembered = language === undefined ? pinned : undefined
    const release = language !== undefined && held.includes(language)
    const key = JSON.stringify([language, remembered, release, word, context, known])
    const cached = replies.get(key)
    if (cached !== undefined) {
      held = cached.held ?? []
      return cached
    }
    const clearsBefore = clears
    const reply = await requestLookup(
      word,
      {
        pinned: language ?? remembered,
        ...(remembered === undefined ? {} : { remembered: true }),
        ...(release ? { release: true } : {}),
        detected:
          language !== undefined
            ? []
            : known !== undefined
              ? [known]
              : await detectLanguages(contextText(element)),
        lastWorked,
      },
      context,
    )
    held = reply.held ?? []
    if (reply.ok && reply.lang !== undefined) {
      lastWorked = reply.lang
    }
    // A failure may be temporary, so only answers are kept. With every server paused, nothing answered.
    if (reply.ok && reply.tried.length > 0 && clears === clearsBefore) {
      replies.set(key, reply)
      for (const oldest of replies.keys()) {
        if (replies.size <= MAX_CACHED_REPLIES) {
          break
        }
        replies.delete(oldest)
      }
    }
    return reply
  }

  return {
    search,
    /** Make `language` the first asked for the rest of this page. One held back here is picked for one word only. */
    pin: (language: string): void => {
      if (!held.includes(language)) {
        pinned = language
      }
    },
    // `de_en` is read as German. Unset until a language has answered on this page.
    locale: (): string | undefined =>
      (pinned === undefined ? lastWorked : (parseRoute(pinned)?.lang ?? pinned))?.split("_")[0],
    clearReplies: () => {
      clears++
      replies.clear()
    },
  }
}
