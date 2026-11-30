/** The lines drawn around the finale's card: the ground it stands on, the blast as it leaves, and the speed lines. */

/** How the ground falls away as the card takes off, which the speed lines' floor follows. */
export type Fall = { reach: number; timing: KeyframeAnimationOptions }

/** A line that fades in from its top, as the speed lines and the blast draw it. */
const dash = (left: number, top: number, length: number, near = true) => {
  const line = document.createElement("div")
  Object.assign(line.style, {
    position: "absolute",
    left: `${left}px`,
    top: `${top}px`,
    width: near ? "2.5px" : "1.5px",
    height: `${length}px`,
    borderRadius: "2px",
    background: "linear-gradient(to bottom, transparent, var(--foreground) 70%)",
    transformOrigin: "50% 0",
    pointerEvents: "none",
  })
  return line
}

/** Adds the line the card stands on, `width` wide around `x`. Returns how to throw it down as the card takes off. */
export const ground = (stage: HTMLElement, x: number, y: number, width = 180) => {
  const line = document.createElement("div")
  Object.assign(line.style, {
    position: "absolute",
    left: `${x - width / 2}px`,
    top: `${y + 1}px`,
    width: `${width}px`,
    height: "2px",
    borderRadius: "1px",
    background: "var(--muted-foreground)",
    pointerEvents: "none",
  })
  stage.append(line)
  line.animate(
    [
      { transform: "scaleX(0)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    {
      duration: 220,
      easing: "ease-out",
    },
  )
  // The view follows the card up, so the ground drops half the stage.
  const fall: Fall = {
    reach: stage.clientHeight * 0.5,
    timing: { duration: 260, easing: "cubic-bezier(0.2, 0.6, 0.4, 1)" },
  }
  return (): Fall => {
    line.animate(
      [
        { transform: "none", opacity: 1 },
        { transform: `translateY(${fall.reach}px)`, opacity: 0 },
      ],
      {
        ...fall.timing,
        fill: "forwards",
      },
    ).onfinish = () => line.remove()
    return fall
  }
}

/** The blast under the card as it leaves: short lines thrown out sideways and down from where it stood. */
export const blast = (stage: HTMLElement, x: number, y: number) => {
  for (let index = 0; index < 10; index++) {
    // Spread over the lower half unevenly, so it does not read as a clock face.
    const angle = 180 * (0.04 + (0.92 * (index + Math.random() * 0.8)) / 10) - 90
    const reach = 50 + Math.random() * 70
    const line = dash(x, y, 16 + (index % 3) * 8)
    stage.prepend(line)
    line.animate(
      [
        { transform: `rotate(${angle}deg) translateY(0) scaleY(0.3)`, opacity: 1 },
        {
          transform: `rotate(${angle}deg) translateY(${reach * 0.6}px) scaleY(1)`,
          opacity: 0.9,
          offset: 0.35,
        },
        { transform: `rotate(${angle}deg) translateY(${reach}px) scaleY(0.2)`, opacity: 0 },
      ],
      {
        duration: 260 + Math.random() * 120,
        delay: Math.random() * 30,
        easing: "cubic-bezier(0.1, 0.8, 0.3, 1)",
        fill: "both",
      },
    ).onfinish = () => line.remove()
  }
}

/** How fast the speed lines go, in px per ms, after the take-off has settled. */
const CRUISE = { near: [1.1, 1.45], far: [0.65, 0.9] }

/** How long the take-off's extra speed takes to settle. */
const SETTLE_MS = 600

/**
 * The world rushing past while the card holds still: long lines falling in a wide band around `x`, behind the card.
 * The thin faint ones are slower, as if further away. They start at full tilt, faster than they settle to, as the
 * take-off is the fastest moment. None shows below `floor` until the ground has fallen past. Returns a stop, which
 * fades them out.
 */
export const rush = (stage: HTMLElement, x: number, floor: number, fall: Fall, signal: AbortSignal) => {
  const layer = document.createElement("div")
  Object.assign(layer.style, { position: "absolute", inset: "0", pointerEvents: "none" })
  const height = stage.clientHeight
  const lines = Array.from({ length: 26 }, () => {
    const near = Math.random() < 0.45
    const length = (near ? 120 : 70) + Math.random() * 140
    const line = dash(x + (Math.random() - 0.5) * 360, 0, length, near)
    line.style.opacity = near ? "0.7" : "0.3"
    line.style.transform = "translateY(-400px)"
    layer.append(line)
    const [slow, fast] = near ? CRUISE.near : CRUISE.far
    // Its bottom end anywhere from above the view down to the floor.
    const y = -length - 200 + Math.random() * (floor + 200)
    return { line, length, speed: slow! + Math.random() * (fast! - slow!), y }
  })
  stage.prepend(layer)
  // The clip's bottom edge falls with the ground.
  const below = height - floor
  layer.animate(
    [
      { clipPath: `inset(-400px -400px ${below}px)` },
      { clipPath: `inset(-400px -400px ${below - fall.reach}px)` },
    ],
    fall.timing,
  )

  // One loop moves them all: three times cruising speed at the blast, settling. A line off the bottom comes back in
  // at the top.
  const start = performance.now()
  let last = start
  let going = true
  const step = (now: number) => {
    if (!going || signal.aborted) {
      return
    }
    const elapsed = Math.min(50, now - last)
    last = now
    const settled = Math.min(1, (now - start) / SETTLE_MS)
    const boost = 1 + 2 * (1 - settled) ** 2
    for (const line of lines) {
      line.y += line.speed * boost * elapsed
      if (line.y > height) {
        line.y = -line.length - Math.random() * 120
      }
      line.line.style.transform = `translateY(${line.y}px)`
    }
    requestAnimationFrame(step)
  }
  requestAnimationFrame(step)

  return () => {
    layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: "forwards" }).onfinish = () => {
      going = false
      layer.remove()
    }
  }
}
