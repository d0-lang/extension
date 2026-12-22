import { describe, expect, it } from "vitest"
import { switchedSiteOf } from "./subtitle-sites"

describe("switchedSiteOf", () => {
  it("finds the site a host is", () => {
    expect(switchedSiteOf("www.youtube.com")).toBe("youtube")
    expect(switchedSiteOf("www.ardmediathek.de")).toBe("ard")
    expect(switchedSiteOf("www.tagesschau.de")).toBe("ard")
    expect(switchedSiteOf("www.web.nhk")).toBe("nhk")
  })

  it("is unset for a site without a switch of its own", () => {
    expect(switchedSiteOf("music.youtube.com")).toBeUndefined()
    expect(switchedSiteOf("vimeo.com")).toBeUndefined()
    expect(switchedSiteOf("notzdf.de")).toBeUndefined()
  })
})
