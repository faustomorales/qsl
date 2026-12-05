<svelte:options immutable={true} />

<script lang="ts">
  import { onDestroy } from "svelte";
  import type { Bitmap } from "../library/types.js";
  import { createMaskCanvas, type MaskColor } from "../library/maskCanvas.js";
  import {
    getInitialMaskEdit,
    subscribeToMaskEdits,
    type MaskBrushArea,
  } from "../library/masking.js";
  export let bitmap: Bitmap, color: MaskColor;
  let container: HTMLDivElement;
  let unsubscribe: (() => void) | undefined;
  let frame: number | undefined;
  let flushEdits: (() => void) | undefined;
  let rendered: {
    bitmap: Bitmap;
    container: HTMLDivElement;
    tint: MaskColor;
    draw: ReturnType<typeof createMaskCanvas>;
  } | undefined;

  function stopRendering() {
    unsubscribe?.();
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    flushEdits = undefined;
  }

  function render(map: Bitmap, element: HTMLDivElement, tint: MaskColor) {
    if (!element) return;
    const initial = getInitialMaskEdit(map);
    const reuse = initial?.previous &&
      rendered?.bitmap === initial.previous &&
      rendered.container === element &&
      rendered.tint === tint;
    if (reuse) flushEdits?.();
    stopRendering();
    const draw = reuse
      ? rendered!.draw
      : createMaskCanvas(element, map, tint, Boolean(initial && !initial.previous));
    rendered = { bitmap: map, container: element, tint, draw };
    const pending: { areas: MaskBrushArea[]; erase: boolean }[] = [];
    const flush = () => {
      for (const edit of pending) draw(edit.areas, edit.erase);
      pending.length = 0;
    };
    flushEdits = flush;
    const queueEdit = (areas: MaskBrushArea[], erase: boolean) => {
      pending.push({ areas, erase });
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        flush();
      });
    };
    if (initial && (!initial.previous || reuse)) queueEdit(initial.areas, initial.erase);
    unsubscribe = subscribeToMaskEdits(map, queueEdit);
  }

  $: render(bitmap, container, color);
  onDestroy(stopRendering);
</script>

<div class="region mask" bind:this={container}></div>

<style>
  .mask {
    width: 100%;
    height: 100%;
    top: 0;
  }
</style>
