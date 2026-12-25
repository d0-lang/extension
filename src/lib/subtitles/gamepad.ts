/** Reads a gamepad, which gives no events for its buttons, so they are compared from frame to frame. */

export type PadButton =
  | "a"
  | "b"
  | "x"
  | "y"
  | "lb"
  | "rb"
  | "lt"
  | "rt"
  | "start"
  | "up"
  | "down"
  | "left"
  | "right"
  /** The left stick, pushed sideways. */
  | "stickLeft"
  | "stickRight"
  /** The right one, pushed sideways. */
  | "rightStickLeft"
  | "rightStickRight"

export type Pad = Pick<Gamepad, "index" | "mapping" | "axes"> & {
  buttons: ReadonlyArray<Pick<GamepadButton, "pressed" | "value">>
}

const STANDARD: Record<number, PadButton> = {
  0: "a",
  1: "b",
  2: "x",
  3: "y",
  4: "lb",
  5: "rb",
  9: "start",
  12: "up",
  13: "down",
  14: "left",
  15: "right",
}

/** Chromium on Linux gives a pad it does not know as the Xbox driver has it, with the D-pad as two axes. */
const LINUX: Record<number, PadButton> = { 0: "a", 1: "b", 2: "x", 3: "y", 4: "lb", 5: "rb", 7: "start" }
const LINUX_BUTTONS = 11
/** Its triggers are axes too, from -1 at rest to 1. */
const LINUX_TRIGGERS = { lt: 2, rt: 5 }
const LINUX_AXES = 8

/** Whether `pad` is in the Linux driver's order. Any other pad without the standard mapping could mean anything. */
const isLinuxOrder = (pad: Pad): boolean =>
  pad.mapping !== "standard" && pad.buttons.length === LINUX_BUTTONS && pad.axes.length === LINUX_AXES

/** Whether the buttons of `pad` are known, so it can be used. */
export const isReadable = (pad: Pad): boolean => pad.mapping === "standard" || isLinuxOrder(pad)

/** The buttons the triggers are in the standard mapping. */
const STANDARD_TRIGGERS = { lt: 6, rt: 7 }

/** How far a trigger or a stick goes to count as pressed, and how far it has to come back before it can be pressed again. */
const PULLED = 0.5
const LET_GO = 0.25

/** How far the right stick is pushed across and down, from -1 to 1. */
const rightStickOn = ({ axes, ...pad }: Pad): { x: number; y: number } => {
  const at = isLinuxOrder({ ...pad, axes }) ? 3 : pad.mapping === "standard" ? 2 : -1
  return { x: axes[at] ?? 0, y: at === -1 ? 0 : (axes[at + 1] ?? 0) }
}

/** How far a stick is pushed sideways. Pushed more up or down than that, it is not. */
const acrossOf = (x: number, y: number): number => (Math.abs(x) > Math.abs(y) ? x : 0)

/** How far each trigger of `pad` is pulled and its sticks pushed to each side, up to 1. */
const pullsOn = (pad: Pad): Array<[PadButton, number]> => {
  const pull = (name: "lt" | "rt"): number =>
    pad.mapping === "standard"
      ? (pad.buttons[STANDARD_TRIGGERS[name]]?.value ?? 0)
      : isLinuxOrder(pad)
        ? ((pad.axes[LINUX_TRIGGERS[name]] ?? -1) + 1) / 2
        : 0
  const [x = 0, y = 0] = isReadable(pad) ? pad.axes : []
  const across = acrossOf(x, y)
  const right = rightStickOn(pad)
  const rightAcross = acrossOf(right.x, right.y)
  return [
    ["lt", pull("lt")],
    ["rt", pull("rt")],
    ["stickLeft", -across],
    ["stickRight", across],
    ["rightStickLeft", -rightAcross],
    ["rightStickRight", rightAcross],
  ]
}

/**
 * The buttons pressed on `pad`. None on one whose order is not known. `held` are the ones pressed a moment ago, so a
 * trigger or a stick wavering halfway is one press.
 */
export const pressedOn = (pad: Pad, held?: ReadonlySet<PadButton>): Set<PadButton> => {
  const linux = isLinuxOrder(pad)
  const names = pad.mapping === "standard" ? STANDARD : linux ? LINUX : {}
  const pressed = new Set(
    pad.buttons.flatMap(({ pressed }, index) => {
      const name = names[index]
      return pressed && name !== undefined ? [name] : []
    }),
  )
  for (const [name, pull] of pullsOn(pad)) {
    if (pull > (held?.has(name) === true ? LET_GO : PULLED)) {
      pressed.add(name)
    }
  }
  if (linux) {
    const [across = 0, down = 0] = pad.axes.slice(6)
    if (across !== 0) {
      pressed.add(across < 0 ? "left" : "right")
    }
    if (down !== 0) {
      pressed.add(down < 0 ? "up" : "down")
    }
  }
  return pressed
}

/** Whether a button is down on `pad` that has no name here, like Select. */
export const pressesOther = (pad: Pad): boolean => {
  const names = pad.mapping === "standard" ? { ...STANDARD, 6: "lt", 7: "rt" } : LINUX
  return isReadable(pad) && pad.buttons.some(({ pressed }, index) => pressed && !Object.hasOwn(names, index))
}

/** Reads what is pressed on each pad, from one frame to the next. What one pad holds says nothing about another's. */
export const createPressReader = (): ((pads: ReadonlyArray<Pad>) => Set<PadButton>) => {
  /** By the pad's own index, as the list closes up when one disconnects. */
  let held = new Map<number, Set<PadButton>>()
  return (pads) => {
    held = new Map(pads.map((pad) => [pad.index, pressedOn(pad, held.get(pad.index))]))
    return new Set([...held.values()].flatMap((pressed) => [...pressed]))
  }
}

/** A stick at rest is rarely at exactly 0. */
const STICK_REST = 0.2

/** How far the right stick is pushed down, or up when negative. Pushed more sideways than that, it is neither. */
export const stickOn = (pad: Pad): number => {
  const { x, y } = rightStickOn(pad)
  return Math.abs(y) < STICK_REST || acrossOf(x, y) !== 0 ? 0 : y
}

/** A held left or right repeats after this long, and then this often. */
const REPEAT_AFTER_MS = 400
const REPEAT_EVERY_MS = 130

/** A frame this late, like the first or one after the tab was hidden, would scroll by all the time since. */
const MAX_FRAME_MS = 50

/** The pads that showed themselves to the page, which one does with its first press. */
export const readPads = (): Array<Gamepad> => {
  try {
    return navigator.getGamepads().filter((pad) => pad !== null)
  } catch {
    // A page can forbid gamepads in its frames.
    return []
  }
}

/** Whether a pad already showed itself to the page, which `gamepadconnected` does not say again. */
export const hasPads = (): boolean => readPads().length > 0

export type PadListener = {
  press: (button: PadButton) => void
  /** The right stick, from -1 to 1, for each frame it is pushed. */
  scroll: (amount: number, elapsedMs: number) => void
}

/** Tells `listener` what the pads do. The returned function reads them, once a frame. */
export const followPads = (
  { press, scroll }: PadListener,
  read: () => ReadonlyArray<Pad> = readPads,
): ((now: number) => void) => {
  const readPressed = createPressReader()
  let before = new Set<PadButton>()
  let repeatAt = Infinity
  let last = 0
  return (now) => {
    const pads = read()
    const pressed = readPressed(pads)
    const elapsed = Math.min(now - last, MAX_FRAME_MS)
    last = now
    const fresh = [...pressed].filter((button) => !before.has(button))
    before = pressed
    // Every window on screen sees the pad. A button pressed for another one is not a press once this one has the focus.
    if (!document.hasFocus()) {
      repeatAt = Infinity
      return
    }
    for (const button of fresh) {
      press(button)
    }
    const side = pressed.has("left") ? "left" : pressed.has("right") ? "right" : undefined
    if (side === undefined) {
      repeatAt = Infinity
    } else if (fresh.includes(side)) {
      repeatAt = now + REPEAT_AFTER_MS
    } else if (now >= repeatAt) {
      repeatAt = now + REPEAT_EVERY_MS
      press(side)
    }
    const amount = pads.map(stickOn).find((value) => value !== 0)
    if (amount !== undefined) {
      scroll(amount, elapsed)
    }
  }
}
