import { describe, expect, it } from "vitest"
import { zenKeepsAltD } from "./alt-d"

describe("zenKeepsAltD", () => {
  it("is true from 1.25 on, beta and patch versions too", () => {
    expect(zenKeepsAltD("1.25b")).toBe(true)
    expect(zenKeepsAltD("1.25.1b")).toBe(true)
    expect(zenKeepsAltD("1.26")).toBe(true)
    expect(zenKeepsAltD("2.0")).toBe(true)
  })

  it("is false before 1.25", () => {
    expect(zenKeepsAltD("1.24.3b")).toBe(false)
    expect(zenKeepsAltD("1.9")).toBe(false)
  })

  it("is false for a version it can't read", () => {
    expect(zenKeepsAltD("")).toBe(false)
    expect(zenKeepsAltD("nightly")).toBe(false)
  })
})
