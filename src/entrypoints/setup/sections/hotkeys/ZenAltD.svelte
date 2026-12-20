<script lang="ts">
  import { onMount } from "svelte"
  import { needsAltDFix } from "$lib/alt-d"
  import { Button } from "$lib/components/ui/button"
  import { getOnboarding, ONBOARDING_KEYS, setOnboarding } from "$lib/storage"
  import AltDGuide from "./AltDGuide.svelte"

  /** Set once the first read lands. */
  let { loaded = $bindable(false) }: { loaded?: boolean } = $props()

  /** The Alt + D guide, until it is marked done here or in Get started. */
  let shown = $state(false)
  /** Counts the reads, so one that started earlier and lands later does not bring back a guide marked done. */
  let reads = 0

  const load = async () => {
    const read = ++reads
    // A failed read still shows the list below, without the guide.
    try {
      const [needsFix, { zenAltD }] = await Promise.all([needsAltDFix(), getOnboarding()])
      if (read === reads) {
        shown = needsFix && !zenAltD
      }
    } finally {
      // Only the latest read, so one it overtook does not show the list before the guide.
      if (read === reads) {
        loaded = true
      }
    }
  }

  onMount(() => {
    void load()
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && ONBOARDING_KEYS.some((key) => key in changes)) {
        void load()
      }
    }
    browser.storage.onChanged.addListener(onChanged)
    return () => browser.storage.onChanged.removeListener(onChanged)
  })
</script>

{#if shown}
  <div class="border-warning/40 bg-warning/8 flex flex-col gap-2 rounded-lg border p-4">
    <p class="text-sm font-medium">Free up Alt + D in Zen</p>
    <AltDGuide />
    <Button class="self-start" onclick={() => void setOnboarding({ zenAltD: true })}>Done</Button>
  </div>
{/if}
