import dataUrl from "@fontsource-variable/roboto/files/roboto-cyrillic-wght-normal.woff2?inline"

/** In the `font-family` of the popover's styles. */
const FAMILY = "Dict Cyrillic"

/** Cyrillic and U+0301. Not the space, which would set the line height and the spaces of all other text too. */
const RANGE = "U+0301, U+0400-045F, U+0490-0491"

let isRegistered = false

/**
 * Adds the popover's font for Cyrillic to the document, once. Many system fonts put the stress mark U+0301 after the
 * letter instead of over it. A shadow root ignores `@font-face`, and a page's policy can block a font from a URL but
 * not one from bytes.
 */
export const registerCyrillicFont = (): void => {
  if (isRegistered) {
    return
  }
  isRegistered = true
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (char) => char.charCodeAt(0))
  document.fonts.add(new FontFace(FAMILY, bytes, { weight: "100 900", unicodeRange: RANGE }))
}
