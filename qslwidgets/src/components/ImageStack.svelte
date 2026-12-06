<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import type { ImageStackTarget, StackContentState, TileViewport } from "../library/types.js";
  import { project, mat2str } from "../library/geometry.js";
  import { createContentLoader } from "../library/common.js";
  import TileLayer from "./TileLayer.svelte";
  import { identityTransform } from "../library/tiles.js";
  export let viewport: TileViewport | undefined = undefined;
  export let retry = 0;
  export let transform: number[][] | undefined = undefined;
  export let clipToBounds = false;
  export let stack: ImageStackTarget,
    selected = [0],
    element: HTMLImageElement | undefined = undefined;

  const dispatcher = createEventDispatcher();
  $: ({
    callbacks: loadCallbacks,
    state: loadState,
    promise: loadPromise,
  } = createContentLoader({
    targets: stack.referenceGrid ? [] : stack.images,
    load: async (event, image) => {
      const target = event.currentTarget as HTMLImageElement;
      return {
        size: [
          { x: 0, y: 0 },
          { x: target.naturalWidth, y: 0 },
          { x: target.naturalWidth, y: target.naturalHeight },
          { x: 0, y: target.naturalHeight },
        ]
          .map((point) => project(image!.transform ?? identityTransform, point))
          .reduce(
            (size, point) => ({
              width: Math.max(size.width, point.x),
              height: Math.max(size.height, point.y),
            }),
            { width: 0, height: 0 }
          ),
        transform: image!.transform ?? identityTransform,
      };
    },
  }));
  $: layers = $loadState?.mediaState?.states;
  $: size = stack.referenceGrid ?? layers?.reduce(
    (prev, { size }) => ({
      width: Math.max(prev.width, size.width),
      height: Math.max(prev.height, size.height),
    }),
    { width: 0, height: 9 },
  );
  $: if (!stack.referenceGrid && layers && size) {
    const content: StackContentState = { size, layers };
    dispatcher("load", content);
  }
  $: if ($loadState?.loadState === "error") dispatcher("error");
</script>

<div
  class="stack-container"
  class:clip-to-bounds={!!stack.referenceGrid || clipToBounds}
  style:width={`${size?.width ?? 0}px`}
  style:height={`${size?.height ?? 0}px`}
>
  {#each stack.images as image, imagei}
    {#if imagei == selected[0]}
      {#if typeof image.target === "string"}
        <img
          class="stack-image selected"
          bind:this={element}
          src={image.target}
          style:transform={mat2str(transform ?? image.transform ?? identityTransform)}
          alt={image.alt || `image ${imagei}`}
          on:load={() => dispatcher("status", "")}
          on:error={() => dispatcher("status", "The image could not be loaded.")}
        />
      {:else if stack.referenceGrid}
        <TileLayer source={image.target} grid={stack.referenceGrid}
          transform={transform ?? image.transform ?? identityTransform} {viewport} {retry}
          on:status />
      {/if}
    {/if}
  {/each}
  <!-- A reused image with the same src does not fire another load event, so key
       by the promise to create fresh img elements for each stack load. -->
  {#if !stack.referenceGrid}
    {#key loadPromise}
      {#each stack.images as image, imagei}
        {#if typeof image.target === "string"}
          <img
            class="stack-image unselected"
            src={image.target}
            on:load={loadCallbacks[imagei].load}
            on:error={loadCallbacks[imagei].error}
            alt="Hidden placeholder for background loading"
          />
        {/if}
      {/each}
    {/key}
  {/if}
</div>

<style>
  .stack-container {
    position: relative;
  }
  .clip-to-bounds { overflow: hidden; }
  .stack-image {
    position: absolute;
    display: block;
    transform-origin: top left;
  }
  .stack-image.unselected {
    visibility: hidden;
  }
</style>
