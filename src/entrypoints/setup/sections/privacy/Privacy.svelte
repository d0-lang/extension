<script lang="ts">
  import SectionTitle from "../../layout/SectionTitle.svelte"
  import PrivatePlaces from "./PrivatePlaces.svelte"
  import ServerSentences from "./ServerSentences.svelte"
</script>

<section class="flex max-w-2xl flex-col gap-6">
  <div class="flex flex-col gap-1">
    <SectionTitle title="Privacy" />
    <p class="text-muted-foreground mt-2 text-sm">
      Servers answer better with the whole sentence. Choose who gets it, and what stays private.
    </p>
  </div>
  <ServerSentences />
  <PrivatePlaces />
</section>
