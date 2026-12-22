import { fileURLToPath } from "node:url"
import { svelte } from "@sveltejs/vite-plugin-svelte"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

// Language names come in the runtime's language, which the tests expect to be English.
process.env.LC_ALL = "en_US.UTF-8"

export default defineConfig({
  // For Svelte components the code under test draws, like icons.
  plugins: [svelte()],
  resolve: {
    alias: { $lib: fileURLToPath(new URL("./src/lib", import.meta.url)) },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.browser.test.ts", "src/**/*.speed.test.ts"],
        },
      },
      {
        // Tests that time code against a reference, run after the rest, as other files running beside them skew it.
        extends: true,
        test: {
          name: "speed",
          include: ["src/**/*.speed.test.ts"],
          sequence: { groupOrder: 1 },
        },
      },
      {
        // Tests that need real layout, like where text lands on screen.
        extends: true,
        test: {
          name: "browser",
          include: ["src/**/*.browser.test.ts"],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
})
