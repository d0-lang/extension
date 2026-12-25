import { expect, it } from "vitest"
import { padName } from "./name"

it("keeps only the name a pad goes by", () => {
  expect(padName("2dc8-310b-8BitDo Ultimate 2 Wireless")).toBe("8BitDo Ultimate 2 Wireless")
  expect(padName("Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)")).toBe(
    "Xbox 360 Controller",
  )
  expect(padName("Wireless Controller (Vendor: 054c Product: 0ce6)")).toBe("Wireless Controller")
  expect(padName("Xbox 360 Controller (XInput STANDARD GAMEPAD)")).toBe("Xbox 360 Controller")
  expect(padName("xinput")).toBe("xinput")
  expect(padName("")).toBe("Gamepad")
})
