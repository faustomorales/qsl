<svelte:options immutable={true} />

<script lang="ts">
  import { onDestroy } from "svelte";
  import type { Bitmap } from "../library/types.js";
  import { renderBitmapToCanvas } from "../library/common.js";
  import { subscribeToMaskEdits, type MaskBrushArea } from "../library/masking.js";
  export let bitmap: Bitmap, color: "red" | "blue" | "yellow";
  let canvas: HTMLCanvasElement;
  let unsubscribe: (() => void) | undefined;
  let frame: number | undefined;

  function stopRendering() {
    unsubscribe?.();
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  }

  function render(map: Bitmap, element: HTMLCanvasElement, tint: typeof color) {
    stopRendering();
    if (!renderBitmapToCanvas(map, element, tint)) return;
    const context = element.getContext("2d")!;
    context.fillStyle = tint;
    const pending: { areas: MaskBrushArea[]; erase: boolean }[] = [];
    unsubscribe = subscribeToMaskEdits(map, (areas, erase) => {
      pending.push({ areas, erase });
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        for (const edit of pending) {
          for (const { x, y, width, height } of edit.areas) {
            // Clear first so overlapping paint dabs keep the same opacity.
            context.clearRect(x, y, width, height);
            if (!edit.erase) {
              context.globalAlpha = 127 / 255;
              context.fillRect(x, y, width, height);
            }
          }
        }
        pending.length = 0;
      });
    });
  }

  $: render(bitmap, canvas, color);
  onDestroy(stopRendering);
</script>

<canvas class="region mask" bind:this={canvas} />

<style>
  canvas {
    image-rendering: pixelated;
    width: 100%;
    height: 100%;
    top: 0;
  }
</style>
