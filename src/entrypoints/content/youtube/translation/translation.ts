/** The translation shown with YouTube's subtitles: a track the creator made in another language. */
import { CAPTION_TRACKS_EVENT, type CaptionTracks, type CreatorTrack } from "$lib/captions"
import { listenWhileValid } from "$lib/listen"
import { getYoutubeTranslations, setYoutubeTranslation, type YoutubeTranslations } from "$lib/storage"
import { fromThrowable } from "neverthrow"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import type { Track } from "../track"
import type { Choice } from "./button"
import { fetchTrack } from "./fetch"
import { offered, trackIn } from "./offer"

/** For videos watched earlier in the tab, like the subtitles keep. */
const MAX_VIDEOS = 20

type Loaded = { state: "loading" } | { state: "loaded"; track: Track } | { state: "failed" }

const parseJson = fromThrowable((text: string): unknown => JSON.parse(text))

const isCaptionTracks = (value: unknown): value is CaptionTracks =>
  typeof value === "object" &&
  value !== null &&
  "videoId" in value &&
  typeof value.videoId === "string" &&
  "tracks" in value &&
  Array.isArray(value.tracks) &&
  value.tracks.every(
    (track: unknown) =>
      typeof track === "object" &&
      track !== null &&
      "lang" in track &&
      typeof track.lang === "string" &&
      "name" in track &&
      typeof track.name === "string" &&
      "label" in track &&
      typeof track.label === "string",
  ) &&
  (!("channelId" in value) || value.channelId === undefined || typeof value.channelId === "string")

/** Drops the oldest of `map` past `max`, as a re-added key moves to the end. */
const trim = <K, V>(map: Map<K, V>, max: number) => {
  for (const oldest of map.keys()) {
    if (map.size <= max) {
      break
    }
    map.delete(oldest)
  }
}

/** Follows the creator's tracks the page's world reports, and loads the one picked for a video's channel. */
export const youtubeTranslation = (ctx: ContentScriptContext) => {
  const listed = new Map<string, CaptionTracks>()
  const loaded = new Map<string, Loaded>()
  let saved: YoutubeTranslations = {}
  /** Picks on videos whose channel is not known, which last as long as the page. */
  const unsaved = new Map<string, string | undefined>()

  const load = async () => {
    saved = await getYoutubeTranslations()
  }
  void load()
  listenWhileValid(ctx, browser.storage.onChanged, (changes) => {
    if ("youtubeTranslations" in changes) {
      void load()
    }
  })

  window.addEventListener(
    CAPTION_TRACKS_EVENT,
    (event) => {
      const detail = event instanceof CustomEvent && typeof event.detail === "string" ? event.detail : ""
      const tracks = parseJson(detail).unwrapOr(undefined)
      if (isCaptionTracks(tracks)) {
        listed.delete(tracks.videoId)
        listed.set(tracks.videoId, tracks)
        trim(listed, MAX_VIDEOS)
      }
    },
    { signal: ctx.signal },
  )

  const keyOf = (videoId: string, { lang, name }: CreatorTrack) => `${videoId} ${lang} ${name}`

  const pickedLang = (videoId: string): string | undefined => {
    const channel = listed.get(videoId)?.channelId
    return channel === undefined ? unsaved.get(videoId) : saved[channel]
  }

  /** What the menu offers with the subtitles `main`, and which of it shows. */
  const choiceFor = (main: Track): Choice => {
    const offer = offered(listed.get(main.videoId)?.tracks ?? [], main.lang)
    return {
      offer,
      picked: trackIn(offer, pickedLang(main.videoId)),
      failed: (track) => loaded.get(keyOf(main.videoId, track))?.state === "failed",
    }
  }

  return {
    choiceFor,
    /** The translation to show with `main`, which starts loading the first time it is asked for. */
    trackFor: (main: Track): Track | undefined => {
      const { picked } = choiceFor(main)
      if (picked === undefined) {
        return undefined
      }
      const key = keyOf(main.videoId, picked)
      const found = loaded.get(key)
      if (found === undefined) {
        loaded.set(key, { state: "loading" })
        trim(loaded, MAX_VIDEOS)
        void fetchTrack(main, picked).match(
          (track) => loaded.set(key, { state: "loaded", track }),
          () => loaded.set(key, { state: "failed" }),
        )
      }
      return found?.state === "loaded" ? found.track : undefined
    },
    /** Shows `track` with `main`, or none, and keeps it for the channel's next videos. */
    pick: (main: Track, track: CreatorTrack | undefined) => {
      if (track !== undefined && loaded.get(keyOf(main.videoId, track))?.state === "failed") {
        // Picked again to try again.
        loaded.delete(keyOf(main.videoId, track))
      }
      const channel = listed.get(main.videoId)?.channelId
      if (channel === undefined) {
        unsaved.set(main.videoId, track?.lang)
        trim(unsaved, MAX_VIDEOS)
        return
      }
      // Shown now rather than once storage tells of the change.
      const { [channel]: _old, ...rest } = saved
      saved = track === undefined ? rest : { ...rest, [channel]: track.lang }
      void setYoutubeTranslation(channel, track?.lang)
    },
  }
}
