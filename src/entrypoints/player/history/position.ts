/** Where the player's video was left: picked up when it opens again, and saved as it plays. */
import { findWatched, resumeAt, saveWatched } from "./watched"

/** How often the position is saved while the video plays. */
const SAVE_MS = 5000

/**
 * Starts `element` where `video` was left, unless the viewer has moved it already, then saves where it is as it
 * plays, pauses and ends. `onResume` gets the time it picked up at. Returns the stop, which saves once more.
 */
export const followPosition = (
  element: HTMLVideoElement,
  video: { url: string; name: string; size: number },
  onResume: (seconds: number) => void,
): (() => void) => {
  // Until the stored position is in, as saving before then would replace it with the start.
  let ready = false
  let saved = 0
  let stopped = false

  const save = () => {
    // The element may have moved on to the next video's address already.
    if (!ready || element.src !== video.url || !Number.isFinite(element.duration) || element.duration <= 0) {
      return
    }
    saved = Date.now()
    void saveWatched({
      name: video.name,
      size: video.size,
      position: element.currentTime,
      duration: element.duration,
      at: saved,
    }).catch(() => {})
  }

  const metadata = new Promise<void>((loaded) => {
    if (element.readyState >= HTMLMediaElement.HAVE_METADATA) {
      loaded()
    } else {
      element.addEventListener("loadedmetadata", () => loaded(), { once: true })
    }
  })
  void Promise.all([findWatched(video).catch(() => undefined), metadata]).then(([watched]) => {
    if (stopped) {
      return
    }
    const at = watched === undefined ? undefined : resumeAt(watched)
    // A second or so in is only the autoplay, not the viewer's own seek.
    if (at !== undefined && element.currentTime < 1) {
      element.currentTime = at
      onResume(at)
    }
    ready = true
  })

  const onTime = () => {
    if (Date.now() - saved >= SAVE_MS) {
      save()
    }
  }
  const events: Array<[string, () => void]> = [
    ["timeupdate", onTime],
    ["pause", save],
    ["ended", save],
    ["seeked", save],
  ]
  for (const [type, listener] of events) {
    element.addEventListener(type, listener)
  }
  window.addEventListener("pagehide", save)
  return () => {
    save()
    stopped = true
    for (const [type, listener] of events) {
      element.removeEventListener(type, listener)
    }
    window.removeEventListener("pagehide", save)
  }
}
