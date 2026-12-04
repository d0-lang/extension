import { getOnboarding, getServerByLang, ONBOARDING_KEYS, setOnboarding, type Onboarding } from "$lib/storage"

/** The Get started list's steps, read from what the user has done, kept current as it changes in any tab. */
export class StartProgress {
  onboarding = $state.raw<Onboarding>({
    tried: false,
    lookedUp: false,
    customized: false,
    closed: false,
  })
  /** Whether any language is bound to a server. */
  hasServer = $state(false)
  loaded = $state(false)

  /** In the sidebar and opened first, until it is done or skipped. */
  shown = $derived(this.loaded && !this.onboarding.closed)
  /** Server, sample lookup, real lookup, Appearance and Subtitles. */
  steps = $derived([
    this.hasServer,
    this.onboarding.tried,
    this.onboarding.lookedUp,
    this.onboarding.customized,
  ])
  done = $derived(this.steps.filter(Boolean).length)

  /** Counts the reads, so one that started earlier and lands later does not undo a newer one, like a Skip. */
  private reads = 0

  load = async () => {
    const read = ++this.reads
    const [onboarding, bound] = await Promise.all([getOnboarding(), getServerByLang()])
    if (read !== this.reads) {
      return
    }
    this.onboarding = onboarding
    this.hasServer = Object.keys(bound).length > 0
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

  customized = () => setOnboarding({ customized: true })

  close = () => setOnboarding({ closed: true })
}
