import { needsAltDFix } from "$lib/alt-d"
import { getOnboarding, getServerByLang, ONBOARDING_KEYS, setOnboarding, type Onboarding } from "$lib/storage"

export type StepId = "server" | "tried" | "altD" | "lookedUp" | "customized"

/** The Get started list's steps, read from what the user has done, kept current as it changes in any tab. */
export class StartProgress {
  onboarding = $state.raw<Onboarding>({
    tried: false,
    lookedUp: false,
    zenAltD: false,
    customized: false,
    closed: false,
  })
  /** Whether any language is bound to a server. */
  hasServer = $state(false)
  /** Whether the browser needs a setting changed before Alt + D reaches the popover. */
  needsAltDFix = $state(false)
  loaded = $state(false)

  /** In the sidebar and opened first, until it is done or skipped. */
  shown = $derived(this.loaded && !this.onboarding.closed)
  /** Server, sample lookup, the browser's Alt + D when it needs it, real lookup, Appearance and Subtitles. */
  steps = $derived<Array<{ id: StepId; done: boolean }>>([
    { id: "server", done: this.hasServer },
    { id: "tried", done: this.onboarding.tried },
    ...(this.needsAltDFix ? [{ id: "altD" as const, done: this.onboarding.zenAltD }] : []),
    { id: "lookedUp", done: this.onboarding.lookedUp },
    { id: "customized", done: this.onboarding.customized },
  ])
  done = $derived(this.steps.filter((step) => step.done).length)

  /** Counts the reads, so one that started earlier and lands later does not undo a newer one, like a Skip. */
  private reads = 0

  load = async () => {
    const read = ++this.reads
    const [onboarding, bound, needsFix] = await Promise.all([
      getOnboarding(),
      getServerByLang(),
      needsAltDFix(),
    ])
    if (read !== this.reads) {
      return
    }
    this.onboarding = onboarding
    this.hasServer = Object.keys(bound).length > 0
    this.needsAltDFix = needsFix
    this.loaded = true
  }

  watch = (): (() => void) => {
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && [...ONBOARDING_KEYS, "serverByLang"].some((key) => key in changes)) {
        void this.load()
      }
    }
    browser.storage.onChanged.addListener(onChanged)
    return () => browser.storage.onChanged.removeListener(onChanged)
  }

  tried = () => setOnboarding({ tried: true })

  fixedAltD = () => setOnboarding({ zenAltD: true })

  customized = () => setOnboarding({ customized: true })

  close = () => setOnboarding({ closed: true })
}
