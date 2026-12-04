<script lang="ts">
  /** A tiny popover: a word with its IPA and a label, and lines standing for its meanings. */
</script>

<div
  class="bg-popover text-popover-foreground flex w-40 flex-col gap-1.5 rounded-md border p-2.5 shadow-sm transition-transform group-hover:-translate-y-0.5 motion-reduce:transition-none"
>
  <div class="flex items-baseline gap-1.5 text-[11px] leading-none">
    <span class="text-xs font-semibold">hi</span>
    <span class="text-muted-foreground">/haɪ/</span>
    <span class="bg-muted text-muted-foreground ml-auto rounded px-1 py-0.5 text-[9px]">informal</span>
  </div>
  <div class="bg-muted-foreground/30 h-1 w-full rounded-full"></div>
  <div class="bg-muted-foreground/30 h-1 w-2/3 rounded-full"></div>
</div>
