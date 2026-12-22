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
  const observer = new ResizeObserver(measure)
  observer.observe(scroller)
  // What it holds can grow without it, like another tab's entries.
  for (const child of scroller.children) {
    observer.observe(child)
  }
  scroller.addEventListener("scroll", measure, { passive: true })
  return () => {
    observer.disconnect()
    scroller.removeEventListener("scroll", measure)
  }
}
