/** The padding under the last line, which is nothing to scroll to. */
const PADDING_PX = 8

/** Marks a scroller with `data-more` while there is more below what it shows, which fades its end. */
export const fadeMore = (scroller: HTMLElement): (() => void) => {
  const measure = () =>
    scroller.toggleAttribute(
      "data-more",
      // The scroll position is not rounded, so the end can be up to a pixel off.
      scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > PADDING_PX + 1,
    )
  const sizes = new ResizeObserver(measure)
  /** What it holds can grow without it. Observing starts with a measure. */
  const watch = () => {
    sizes.disconnect()
    sizes.observe(scroller)
    for (const child of scroller.children) {
      sizes.observe(child)
    }
  }
  // Entries come and go with a split word's tabs.
  const parts = new MutationObserver(watch)
  parts.observe(scroller, { childList: true })
  watch()
  scroller.addEventListener("scroll", measure, { passive: true })
  return () => {
    sizes.disconnect()
    parts.disconnect()
    scroller.removeEventListener("scroll", measure)
  }
}
