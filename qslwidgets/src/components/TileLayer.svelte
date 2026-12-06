<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import type {
    ReferenceGrid,
    TileViewport,
    WebMercatorSource,
  } from "../library/types.js";
  import { mat2str } from "../library/geometry.js";
  import { identityTransform, visibleTiles } from "../library/tiles.js";

  export let source: WebMercatorSource;
  export let grid: ReferenceGrid;
  export let viewport: TileViewport | undefined;
  export let transform = identityTransform;
  export let retry = 0;

  const dispatch = createEventDispatcher<{ status: string }>();
  let failures = new Set<string>();
  $: selection = visibleTiles(source, grid, viewport, transform);
  $: dispatch("status", selection.tooMany
    ? "Zoom in to load imagery at this source’s minimum zoom."
    : failures.size ? "Some tiles could not be loaded." : "");

  function loadTile(node: HTMLImageElement, url: string) {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    const fail = () => {
      if (controller.signal.aborted) return;
      failures.add(url);
      failures = failures;
    };
    node.addEventListener("error", fail);
    void (async () => {
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (response.status === 404 || response.status === 204) return;
        if (!response.ok) throw new Error(`Tile request failed (${response.status})`);
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        node.src = objectUrl;
      } catch {
        fail();
      }
    })();
    return {
      destroy() {
        controller.abort();
        node.removeEventListener("error", fail);
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        failures.delete(url);
        failures = failures;
      },
    };
  }
</script>

<div class="layer" style:transform={mat2str(transform)} aria-hidden="true">
  {#each selection.tiles as tile (`${retry}:${tile.url}`)}
    <img
      alt=""
      draggable="false"
      use:loadTile={tile.url}
      style:left={`${tile.left}px`}
      style:top={`${tile.top}px`}
      style:width={`${tile.width}px`}
      style:height={`${tile.height}px`}
    />
  {/each}
</div>

<style>
  .layer {
    position: absolute;
    inset: 0;
    transform-origin: top left;
    pointer-events: none;
  }

  img {
    display: block;
    position: absolute;
  }

  img:not([src]) {
    visibility: hidden;
  }
</style>
