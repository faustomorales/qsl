<script lang="ts">
  import type { ArbitraryMetadata } from "../library/types.js";
  export let metadata: ArbitraryMetadata | undefined = {};
</script>

{#if metadata && Object.keys(metadata).length > 0}
  <div tabindex="0" class="metadata">
    {#each Object.entries(metadata) as [key, value]}
      <div class="entry">
        <span class="key">{key}</span>
        {#if value !== null && typeof value === "object"}
          <pre class="value">{JSON.stringify(value, null, 2)}</pre>
        {:else}
          <span class="value">{String(value)}</span>
        {/if}
      </div>
    {/each}
  </div>
{/if}

<style>
  .metadata {
    border-color: var(--border-color);
    display: flex;
    flex-wrap: wrap;
    position: relative;
  }
  .entry {
    padding: 10px;
    display: flex;
    flex-direction: row;
    min-width: 0;
  }
  .key {
    text-align: right;
    font-weight: bold;
    padding-right: 5px;
  }
  .value {
    text-align: left;
    padding-left: 5px;
    overflow-wrap: anywhere;
  }
  pre.value {
    margin: 0;
    white-space: pre-wrap;
  }
</style>
