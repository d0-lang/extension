/** The sites whose clickable subtitles have a switch of their own, by their pages' hosts. */
import {
  getSiteSubtitles,
  getYoutubeCaptions,
  setSiteSubtitles,
  setYoutubeCaptions,
  type SubtitleSite,
} from "./storage"

export type SwitchedSite = SubtitleSite | "youtube"

export const SUBTITLE_HOSTS: Record<SwitchedSite, RegExp> = {
  youtube: /^(?:(?:www|m)\.youtube\.com|www\.youtube-nocookie\.com)$/u,
  ard: /(?:^|\.)(?:ardmediathek|tagesschau)\.de$/u,
  zdf: /(?:^|\.)zdf\.de$/u,
  arte: /(?:^|\.)arte\.tv$/u,
  rtve: /(?:^|\.)rtve\.es$/u,
  // NHK ONE is at web.nhk, NHK+ was at plus.nhk.jp, and NHK's older pages are at nhk.or.jp.
  nhk: /(?:^|\.)(?:web\.nhk|nhk\.jp|nhk\.or\.jp)$/u,
  dw: /^learngerman\.dw\.com$/u,
}

/** The site `hostname` is, when its subtitles have their own switch. */
export const switchedSiteOf = (hostname: string): SwitchedSite | undefined =>
  (Object.keys(SUBTITLE_HOSTS) as Array<SwitchedSite>).find((site) => SUBTITLE_HOSTS[site].test(hostname))

export const getSubtitleSwitch = (site: SwitchedSite): Promise<boolean> =>
  site === "youtube" ? getYoutubeCaptions() : getSiteSubtitles(site)

export const setSubtitleSwitch = (site: SwitchedSite, on: boolean): Promise<void> =>
  site === "youtube" ? setYoutubeCaptions(on) : setSiteSubtitles(site, on)
