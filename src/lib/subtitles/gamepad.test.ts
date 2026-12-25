import { afterEach, describe, expect, it, vi } from "vitest"
import { isReadable, followPads, pressedOn, pressesOther, stickOn, type Pad } from "./gamepad"

/** A browser's pad has nothing of its own, only getters on its prototype, so a copy of one is empty. */
class BrowserPad {
  #pad: Pad
  constructor(pad: Pad) {
    this.#pad = pad
  }
  get index() {
    return this.#pad.index
  }
  get mapping() {
    return this.#pad.mapping
  }
  get buttons() {
    return this.#pad.buttons
  }
  get axes() {
    return this.#pad.axes
  }
}

const pad = (
  mapping: string,
  buttons: number,
  pressed: Array<number> = [],
  axes: Array<number> = [],
  index = 0,
): Pad =>
  new BrowserPad({
    index,
    mapping: mapping as GamepadMappingType,
    buttons: Array.from({ length: buttons }, (_, button) => ({
      pressed: pressed.includes(button),
      value: pressed.includes(button) ? 1 : 0,
    })),
    axes,
  })
/** The 8 axes of a pad in the Linux driver's order, with the right stick and the D-pad. */
const linuxAxes = (stick = 0, across = 0, down = 0) => [0, 0, -1, 0, stick, -1, across, down]

describe("pressedOn", () => {
  it("reads the standard mapping", () => {
    expect([...pressedOn(pad("standard", 17, [0, 9, 14]))]).toEqual(["a", "start", "left"])
  })

  it("reads the Linux driver's order, with the D-pad on axes", () => {
    expect([...pressedOn(pad("", 11, [3, 7], linuxAxes(0, 1, -1)))]).toEqual(["y", "start", "right", "up"])
  })

  it("reads the triggers, also as the Linux driver's axes", () => {
    expect([...pressedOn(pad("standard", 17, [6, 7]))]).toEqual(["lt", "rt"])
    expect([...pressedOn(pad("", 11, [], [0, 0, -1, 0, 0, 1, 0, 0]))]).toEqual(["rt"])
    // An axis says 0 until it first moves.
    expect(pressedOn(pad("", 11, [], [0, 0, 0, 0, 0, 0, 0, 0])).size).toBe(0)
  })

  it("takes a trigger wavering halfway as one press", () => {
    const pulled = (value: number) => ({
      index: 0,
      mapping: "standard" as const,
      axes: [],
      buttons: Array.from({ length: 17 }, (_, index) => ({
        pressed: index === 7,
        value: index === 7 ? value : 0,
      })),
    })
    expect(pressedOn(pulled(0.4)).has("rt")).toBe(false)
    expect(pressedOn(pulled(0.4), new Set(["rt"])).has("rt")).toBe(true)
    expect(pressedOn(pulled(0.2), new Set(["rt"])).has("rt")).toBe(false)
  })

  it("reads the left stick pushed sideways, once until it comes back", () => {
    const stick = (x: number, y = 0) => pad("standard", 17, [], [x, y, 0, 0])
    expect([...pressedOn(stick(-0.9))]).toEqual(["stickLeft"])
    expect([...pressedOn(stick(0.9, 0.3))]).toEqual(["stickRight"])
    expect(pressedOn(stick(0.6, 0.9)).size).toBe(0)
    expect(pressedOn(stick(0.4)).size).toBe(0)
    expect(pressedOn(stick(0.4), new Set(["stickRight"])).size).toBe(1)
  })

  it("leaves a pad in an order it does not know", () => {
    expect(isReadable(pad("", 13, []))).toBe(false)
    expect(isReadable(pad("", 11, [], linuxAxes()))).toBe(true)
    expect(pressedOn(pad("", 13, [0, 1], [0, 0])).size).toBe(0)
  })
})

it("takes a stick near its rest as at rest", () => {
  expect(stickOn(pad("standard", 17, [], [0, 0, 0, 0.1]))).toBe(0)
  expect(stickOn(pad("standard", 17, [], [0, 0, 0, -1]))).toBe(-1)
  expect(stickOn(pad("", 11, [], linuxAxes(0.5)))).toBe(0.5)
})

describe("the right stick", () => {
  const stick = (x: number, y: number) => pad("standard", 17, [], [0, 0, x, y])

  it("goes sideways or scrolls, never both", () => {
    expect([...pressedOn(stick(0.9, 0.3))]).toEqual(["rightStickRight"])
    expect(stickOn(stick(0.9, 0.3))).toBe(0)
    expect(pressedOn(stick(0.6, -0.9)).size).toBe(0)
    expect(stickOn(stick(0.6, -0.9))).toBe(-0.9)
  })

  it("is read in the Linux driver's order", () => {
    expect([...pressedOn(pad("", 11, [], [0, 0, -1, -1, 0, -1, 0, 0]))]).toEqual(["rightStickLeft"])
  })
})

describe("pressesOther", () => {
  it("finds a button without a name, also while another is held", () => {
    expect(pressesOther(pad("standard", 17, [0, 8]))).toBe(true)
    expect(pressesOther(pad("standard", 17, [0, 7]))).toBe(false)
    expect(pressesOther(pad("", 11, [6], linuxAxes()))).toBe(true)
    expect(pressesOther(pad("", 17, [8]))).toBe(false)
  })
})

describe("followPads", () => {
  let focused = true
  vi.stubGlobal("document", { hasFocus: () => focused })
  afterEach(() => {
    focused = true
  })

  const follow = () => {
    let pressed: Array<number> = []
    const press = vi.fn()
    const frame = followPads({ press, scroll: () => {} }, () => [pad("standard", 17, pressed, [0, 0, 0, 0])])
    const at = (now: number, ...buttons: Array<number>) => {
      pressed = buttons
      frame(now)
      return press.mock.calls.length
    }
    return { at, press }
  }

  it("presses once for a held button, and again after it is let go", () => {
    const { at } = follow()
    expect(at(0, 0)).toBe(1)
    expect(at(1000, 0)).toBe(1)
    expect(at(1016)).toBe(1)
    expect(at(1032, 0)).toBe(2)
  })

  it("scrolls by one frame at most, however late it comes", () => {
    const scroll = vi.fn()
    followPads({ press: () => {}, scroll }, () => [pad("standard", 17, [], [0, 0, 0, 1])])(90_000)
    expect(scroll).toHaveBeenCalledWith(1, 50)
  })

  it("repeats a held left or right", () => {
    const { at } = follow()
    expect(at(0, 14)).toBe(1)
    expect(at(300, 14)).toBe(1)
    expect(at(400, 14)).toBe(2)
    expect(at(450, 14)).toBe(2)
    expect(at(530, 14)).toBe(3)
  })

  it("leaves presses meant for another window", () => {
    const { at } = follow()
    focused = false
    expect(at(0, 0)).toBe(0)
    focused = true
    expect(at(16, 0)).toBe(0)
  })

  it("keeps one pad's held trigger from another's that rests halfway", () => {
    const press = vi.fn()
    // An axis says 0 until it first moves, which reads as half a pull.
    const resting = pad("", 11, [], [0, 0, 0, 0, 0, 0, 0, 0], 1)
    let pulled: Array<number> = []
    const frame = followPads({ press, scroll: () => {} }, () => [resting, pad("standard", 17, pulled)])
    for (const [now, buttons] of [[7], [], [7]].entries()) {
      pulled = buttons
      frame(now * 16)
    }
    expect(press.mock.calls).toEqual([["rt"], ["rt"]])
  })

  it("drops what a pad held when it disconnects", () => {
    const press = vi.fn()
    const pulling = pad("standard", 17, [7])
    const other = (value: number) => pad("", 11, [], [0, 0, 0, 0, 0, value, 0, 0], 1)
    let pads = [pulling, other(0)]
    const frame = followPads({ press, scroll: () => {} }, () => pads)
    frame(0)
    pads = [other(0)]
    frame(16)
    pads = [other(1)]
    frame(32)
    expect(press.mock.calls).toEqual([["rt"], ["rt"]])
  })
})
