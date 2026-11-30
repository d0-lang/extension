/** The finale's card: an outline on the page colour with a few lines of text, as the Send button's deck draws one. */

import type { Pose } from "./tween"

/** The card standing still, in px. */
export const CARD = { width: 96, height: 136 }

/** The word's line and three of the sentence, by their share of the card's width inside its padding. */
const LINES = [0.6, 1, 0.75, 1]

const SVG = "http://www.w3.org/2000/svg"

/** A closed path through `points`, with each corner rounded by `radius`. */
export const rounded = (points: ReadonlyArray<readonly [number, number]>, radius: number): string => {
  const path = points.map(([x, y], index) => {
    const [px, py] = points.at(index - 1)!
    const [nx, ny] = points[(index + 1) % points.length]!
    const toward = (ax: number, ay: number) => {
      const length = Math.hypot(ax - x, ay - y)
      return `${x + ((ax - x) / length) * radius},${y + ((ay - y) / length) * radius}`
    }
    return `${index === 0 ? "M" : "L"}${toward(px, py)}Q${x},${y} ${toward(nx, ny)}`
  })
  return `${path.join("")}Z`
}

/**
 * Adds the card to `stage`, standing at `foot`, and returns how to draw it in a pose. It is a flat outline, so it can
 * be a trapezoid, with its lines following the slanted sides. `shake` moves it off its pose for each frame.
 */
export const drawCard = (
  stage: HTMLElement,
  foot: { x: number; y: number },
  shake: () => { x: number; y: number },
) => {
  const svg = document.createElementNS(SVG, "svg")
  svg.setAttribute("aria-hidden", "true")
  Object.assign(svg.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    overflow: "visible",
    pointerEvents: "none",
  })
  const outline = document.createElementNS(SVG, "path")
  outline.setAttribute("fill", "var(--background)")
  outline.setAttribute("stroke", "var(--foreground)")
  outline.setAttribute("stroke-width", "2")
  const lines = LINES.map((_, index) => {
    const line = document.createElementNS(SVG, "line")
    line.setAttribute("stroke-linecap", "round")
    line.setAttribute("stroke", index === 0 ? "var(--link)" : "var(--muted-foreground)")
    line.setAttribute("opacity", index === 0 ? "0.9" : "0.45")
    return line
  })
  svg.append(outline, ...lines)
  stage.append(svg)

  const draw = (pose: Pose) => {
    const off = shake()
    const x = foot.x + pose.x + off.x
    const y = foot.y + pose.y + off.y
    /** Half the card's width `up` of its height from the bottom. */
    const half = (up: number) => (pose.bottom + (pose.top - pose.bottom) * up) / 2
    outline.setAttribute(
      "d",
      rounded(
        [
          [x - pose.bottom / 2, y],
          [x + pose.bottom / 2, y],
          [x + pose.top / 2, y - pose.height],
          [x - pose.top / 2, y - pose.height],
        ],
        9,
      ),
    )
    svg.style.opacity = String(pose.opacity)
    const padding = 12 * (pose.bottom / CARD.width)
    lines.forEach((line, index) => {
      const up = 1 - (21 + index * 14) / CARD.height
      const left = x - half(up) + padding
      const width = Math.max(0, (half(up) * 2 - padding * 2) * LINES[index]!)
      line.setAttribute("x1", String(left))
      line.setAttribute("x2", String(left + width))
      line.setAttribute("y1", String(y - pose.height * up))
      line.setAttribute("y2", String(y - pose.height * up))
      line.setAttribute("stroke-width", String(5 * Math.min(1, pose.height / CARD.height + 0.15)))
    })
  }
  return { draw, remove: () => svg.remove() }
}
