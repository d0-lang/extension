<script lang="ts">
  import KeyedSlider from "./KeyedSlider.svelte"
  import { MAX_SHIFT_MS, shiftLabel, SHIFT_STEP_MS } from "./timing"

  /**
   * The subtitles' timing in the menu. `translation` is whether it times the translation against the subtitles,
   * which the same keys do with Shift.
   */
  let {
    shiftMs,
    onShift,
    translation = false,
  }: { shiftMs: number; onShift: (ms: number) => void; translation?: boolean } = $props()

  const shift = $derived(translation ? "⇧" : "")
</script>

<KeyedSlider
  title="Timing"
  value={shiftMs}
  shown={shiftLabel(shiftMs)}
  usual={0}
  min={-MAX_SHIFT_MS}
  max={MAX_SHIFT_MS}
  step={SHIFT_STEP_MS}
  down={{ action: translation ? "translationEarlier" : "earlier", key: `${shift}G`, name: "Earlier" }}
  up={{ action: translation ? "translationLater" : "later", key: `${shift}H`, name: "Later" }}
  onChange={onShift}
/>
