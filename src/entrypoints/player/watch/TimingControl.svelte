<script lang="ts">
  import KeyedSlider from "./KeyedSlider.svelte"
  import { MAX_SHIFT_MS, shiftLabel, SHIFT_STEP_MS } from "./timing"

  /** The subtitles' timing in the menu. */
  let { shiftMs, onShift }: { shiftMs: number; onShift: (ms: number) => void } = $props()
</script>

<KeyedSlider
  title="Timing"
  value={shiftMs}
  shown={shiftLabel(shiftMs)}
  usual={0}
  min={-MAX_SHIFT_MS}
  max={MAX_SHIFT_MS}
  step={SHIFT_STEP_MS}
  down={{ action: "earlier", key: "G", name: "Earlier" }}
  up={{ action: "later", key: "H", name: "Later" }}
  onChange={onShift}
/>
