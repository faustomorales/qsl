<script lang="ts">
  export let text: string;
  export let ariaHidden: boolean | undefined = undefined;
</script>

<span class="tooltip" aria-hidden={ariaHidden}>{text}</span>

<style>
  :global(.tooltip-trigger) > .tooltip {
    --tooltip-color: var(--color2);
    position: absolute;
    z-index: 1;
    bottom: 100%;
    left: 50%;
    margin-bottom: 10px;
    transform: translateX(-50%);
    padding: 8px;
    border-radius: 6px;
    background-color: var(--tooltip-color);
    color: var(--text-color);
    font: inherit;
    font-size: 10pt;
    text-align: center;
    text-transform: none;
    white-space: nowrap;
    visibility: hidden;
    opacity: 0;
    transition: opacity 0.3s, visibility 0.3s;
  }

  :global(.tooltip-trigger:disabled) > .tooltip {
    --tooltip-color: var(--disabled-color);
  }

  :global(.tooltip-trigger:hover) > .tooltip,
  :global(label.tooltip-trigger:has(input:focus-visible)) > .tooltip {
    visibility: visible;
    opacity: 1;
    transition: opacity 0.3s ease 0.5s, visibility 0.3s ease 0.5s;
  }

  .tooltip::after {
    content: "";
    position: absolute;
    top: 100%;
    left: 50%;
    margin-left: -5px;
    border: 5px solid transparent;
    border-top-color: var(--tooltip-color);
  }
</style>
