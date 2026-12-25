import type { AnchorRect } from "../page/pick"

const GAP_PX = 6
const MARGIN_PX = 8
const MAX_HEIGHT_PX = 360
/** Share of the viewport height the popover may take, so a small screen keeps more of the page in view. */
const MAX_HEIGHT_SHARE = 0.5
/** Larger text takes a larger share, for about as many lines, up to this one. */
const MAX_LARGE_SHARE = 0.7
/** Below this much room on its side, the popover covers the word rather than shrinking further. */
const MIN_ROOM_PX = 120

export type Side = "below" | "above"

type Size = { width: number; height: number }

const clamp = (value: number, size: number, viewport: number): number =>
  Math.max(MARGIN_PX, Math.min(value, viewport - size - MARGIN_PX))

/** Height the popover can take on `side` of the anchor without leaving the viewport. */
export const roomOn = (side: Side, anchor: AnchorRect, viewport: Size): number =>
  side === "below" ? viewport.height - anchor.bottom - GAP_PX - MARGIN_PX : anchor.top - GAP_PX - MARGIN_PX

const heightCap = (viewport: Size, scale: number): number =>
  Math.min(MAX_HEIGHT_PX * scale, viewport.height * Math.min(MAX_HEIGHT_SHARE * scale, MAX_LARGE_SHARE))

/** Below the anchor if `size` fits there, otherwise the roomier side. `scale` is the text size setting. */
export const pickSide = (anchor: AnchorRect, size: Size, viewport: Size, scale = 1): Side => {
  const roomBelow = roomOn("below", anchor, viewport)
  return Math.min(size.height, heightCap(viewport, scale)) <= roomBelow ||
    roomBelow >= roomOn("above", anchor, viewport)
    ? "below"
    : "above"
}

/**
 * Below the anchor if it fits, otherwise on the roomier side, always inside the viewport.
 * `size.height` is the height the content wants. `maxHeight` keeps the popover off the anchor, so the rest scrolls.
 * A `lockedSide` keeps the popover there, so its edge next to the anchor stays put while it changes size.
 * `scale` is the text size setting, which lets larger text take more height.
 */
export const placePopover = (
  anchor: AnchorRect,
  size: Size,
  viewport: Size,
  lockedSide?: Side,
  scale = 1,
): { top: number; left: number; side: Side; maxHeight: number } => {
  const side = lockedSide ?? pickSide(anchor, size, viewport, scale)
  const room = Math.max(roomOn(side, anchor, viewport), MIN_ROOM_PX * scale)
  const maxHeight = Math.min(heightCap(viewport, scale), room)
  const height = Math.min(size.height, maxHeight)
  const top = side === "below" ? anchor.bottom + GAP_PX : anchor.top - GAP_PX - height
  return {
    // On whole pixels: Firefox draws text that slides between them, and it would hop to one as the slide ends.
    top: Math.round(clamp(top, height, viewport.height)),
    left: Math.round(clamp(anchor.left, size.width, viewport.width)),
    side,
    maxHeight,
  }
}
