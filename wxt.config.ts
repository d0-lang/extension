import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { defineConfig } from "wxt"
import tailwindcss from "@tailwindcss/vite"

/**
 * The first 7 characters of the commit the build is made from, or empty when nothing says. The
 * release workflow writes it to `BUILD_COMMIT` before zipping, so a build from the sources zip,
 * which has no `.git`, names the same commit as the build that was uploaded.
 */
const buildCommit = (): string => {
  try {
    return readFileSync("BUILD_COMMIT", "utf8").trim().slice(0, 7)
  } catch {}
  try {
    const head = execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
    return head.trim().slice(0, 7)
  } catch {
    return ""
  }
}

// See https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: "src",
  modules: ["@wxt-dev/module-svelte"],
  hooks: {
    // The player's pitch library is one file that is both its module and its audio worklet, so it ships as it is.
    "build:publicAssets": (_, files) => {
      files.push({
        absoluteSrc: resolve("node_modules/signalsmith-stretch/SignalsmithStretch.mjs"),
        relativeDest: "signalsmith-stretch.js",
      })
    },
  },
  alias: {
    $lib: "src/lib",
  },
  vite: () => ({
    plugins: [tailwindcss()],
    define: { "import.meta.env.BUILD_COMMIT": JSON.stringify(buildCommit()) },
  }),
  manifest: ({ browser }) => ({
    // Says what it does, as the stores show only the name in search. Chrome's listing title is this name.
    name: "DaDict – Pop-up Dictionary & Subtitles",
    short_name: "DaDict",
    description: "Look up words on any page using dictionary servers you choose.",
    permissions: ["storage", "contextMenus", "notifications", "alarms"],
    host_permissions: ["<all_urls>"],
    // The player's pitch library is WebAssembly, which the default policy does not run. In this shape for Firefox
    // too: WXT makes it the string MV2 takes, and fails in dev on one already a string.
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    },
    // WXT builds `marks.content.css` but leaves a style-only content script out of the manifest.
    content_scripts: [
      {
        matches: ["<all_urls>"],
        all_frames: true,
        match_about_blank: true,
        css: ["content-scripts/marks.css"],
      },
    ],
    ...(browser === "firefox" && {
      browser_specific_settings: {
        gecko: {
          id: "dadict@dadict.extension",
          // Firefox added `data_collection_permissions` in 140.
          strict_min_version: "140.0",
          // Looked-up words from the page are sent to the servers the user binds.
          data_collection_permissions: { required: ["websiteContent"] },
        },
        // Android added it in 142.
        gecko_android: { strict_min_version: "142.0" },
      },
    }),
  }),
})
