/** Marks a scroller with `data-more` while there is more below what it shows, which fades its end. */
export const fadeMore = (scroller: HTMLElement): (() => void) => {
  const measure = () =>
    scroller.toggleAttribute(
      "data-more",
      // Heights are rounded and the scroll position is not, so the end can be up to a pixel off.
      scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1,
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
