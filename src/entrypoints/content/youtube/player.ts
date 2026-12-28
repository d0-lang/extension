/** Reads the YouTube player from its DOM, since its API lives in the page's own world. */
import { SUBTITLE_HOSTS } from "$lib/subtitle-sites"
import type { Host } from "$lib/subtitles/host"

/** Whether the page is YouTube or one of its embedded players. */
export const isYouTube = (hostname: string): boolean => SUBTITLE_HOSTS.youtube.test(hostname)

/** The video a page plays: `/watch?v=`, `/shorts/` or `/embed/`. */
export const videoIdOf = (url: URL): string | undefined => {
  const fromQuery = url.searchParams.get("v")
  if (fromQuery !== null && fromQuery !== "") {
    return fromQuery
  }
  return /^\/(?:shorts|embed|live)\/([\w-]+)/u.exec(url.pathname)?.[1]
}

/** The main player. Thumbnails that play on hover are players too, so the watch page's comes first. */
export const findPlayer = (): HTMLElement | null =>
  document.querySelector<HTMLElement>("#movie_player") ??
  document.querySelector<HTMLElement>(".html5-video-player")

export const videoIn = (player: HTMLElement): HTMLVideoElement | null => player.querySelector("video")

/** How far each bar reached into the player when it was last laid out. */
const lastReach = new WeakMap<HTMLElement, number>()

/** How far `bar` reaches into its player, by `measure`. */
const reachOf = (bar: HTMLElement | null, measure: (box: DOMRect) => number): number => {
  if (bar === null) {
    return 0
  }
  // Holding Space or the mouse for 2x takes the bars out this way until it ends. So does the miniplayer, which shows
  // no subtitles.
  if (bar.style.display === "none") {
    return lastReach.get(bar) ?? 0
  }
  const box = bar.getBoundingClientRect()
  const reach = box.height === 0 ? 0 : Math.max(0, measure(box))
  lastReach.set(bar, reach)
  return reach
}

/** YouTube's player, for the subtitles shown in it. */
export const YOUTUBE_HOST: Host = {
  bars: (player) => {
    const box = player.getBoundingClientRect()
    return {
      // Players without a title, like the watch page's, keep the bar empty or hidden.
      top: reachOf(player.querySelector(".ytp-chrome-top"), (title) => title.bottom - box.top),
      bottom: reachOf(player.querySelector(".ytp-chrome-bottom"), (controls) => box.bottom - controls.top),
    }
  },
  ownSubtitles: ".ytp-caption-window-container",
  // The title in fullscreen, whose box reaches well below its line of text and takes clicks on the subtitles there.
  inTheWay: ".ytp-fullscreen-metadata",
  ownMenu: ".ytp-contextmenu",
}

/** Whether the viewer has the CC button on. */
export const captionsOn = (player: HTMLElement): boolean =>
  player.querySelector(".ytp-subtitles-button")?.getAttribute("aria-pressed") === "true"

/** Whether the video is a 360° one, which the player turns with W, A, S and D. */
export const isSpherical = (player: HTMLElement): boolean => player.classList.contains("ytp-webgl-spherical")

export const adShowing = (player: HTMLElement): boolean => player.classList.contains("ad-showing")
