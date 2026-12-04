/** YouTube's subtitles, shown by the extension in place of the player's own. */
import { ORIGINAL_ATTRIBUTE } from "$lib/captions"
import { listenWhileValid } from "$lib/listen"
import { getLookupEnabled, getYoutubeCaptions } from "$lib/storage"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { showSubtitles, type Subtitles, type SubtitlesOptions } from "$lib/subtitles/controller"
import { adShowing, captionsOn, findPlayer, videoIdOf, videoIn, YOUTUBE_HOST } from "./player"
import { watchTracks, withLines, type Track } from "./track"
import { translationButton } from "./translation/button"
import { youtubeTranslation } from "./translation/translation"

/** For videos watched earlier in the tab, because the player may not download their track again on the way back. */
const MAX_TRACKS = 20

/**
 * Shows the track the player last downloaded for the video on the page, in place of YouTube's captions.
 * It follows the CC button, hides during ads, and leaves YouTube's captions alone for tracks the hook never saw
 * and in players without the button, like the one for Shorts.
 * While on, it also has the page's world undo the audio and captions YouTube picks from the viewer's language.
 * A button before CC picks a track the creator made in another language, shown as a translation.
 */
export const showYouTubeCaptions = (ctx: ContentScriptContext, options: SubtitlesOptions): Subtitles => {
  const tracks = new Map<string, Track>()
  let href: string | undefined
  let videoId: string | undefined

  const markOriginal = async () => {
    const [youtube, lookup] = await Promise.all([getYoutubeCaptions(), getLookupEnabled()])
    document.documentElement.toggleAttribute(ORIGINAL_ATTRIBUTE, youtube && lookup)
  }
  void markOriginal()
  listenWhileValid(ctx, browser.storage.onChanged, (changes) => {
    if ("youtubeCaptions" in changes || "lookupEnabled" in changes) {
      void markOriginal()
    }
  })

  // Before the tracks are watched, which has the page's world report the creator's tracks again.
  const translation = youtubeTranslation(ctx)
  /** The subtitles the button last offered a translation for. */
  let main: Track | undefined
  const button = translationButton(ctx, (track) => {
    if (main !== undefined) {
      translation.pick(main, track)
    }
  })

  const subtitles = showSubtitles(ctx, options, {
    host: YOUTUBE_HOST,
    isOn: getYoutubeCaptions,
    keys: ["youtubeCaptions"],
    frame: ({ longLines }) => {
      // YouTube changes video without loading a new page.
      if (location.href !== href) {
        href = location.href
        videoId = videoIdOf(new URL(href))
      }
      const player = findPlayer()
      const video = player === null ? null : videoIn(player)
      const downloaded = videoId === undefined ? undefined : tracks.get(videoId)
      if (player === null || video === null || downloaded === undefined || !captionsOn(player)) {
        return undefined
      }
      const track = withLines(downloaded, longLines)
      main = track
      button.update(player, translation.choiceFor(track))
      const hint = translation.trackFor(track)
      return {
        player,
        video,
        track,
        translation: hint === undefined ? undefined : withLines(hint, longLines),
        hidden: adShowing(player),
        key: videoId,
      }
    },
  })

  watchTracks(ctx, (next) => {
    // Re-adding moves it to the end, so the oldest goes first.
    tracks.delete(next.videoId)
    tracks.set(next.videoId, next)
    for (const oldest of tracks.keys()) {
      if (tracks.size <= MAX_TRACKS) {
        break
      }
      tracks.delete(oldest)
    }
    subtitles.start()
  })

  return subtitles
}
