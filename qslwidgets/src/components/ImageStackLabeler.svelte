<script lang="ts">
  import { createEventDispatcher, onDestroy, tick } from "svelte";
  import { getStores } from "../library/instanceStores.js";
  import type {
    Config,
    Labels,
    Point,
    WidgetActions,
    ArbitraryMetadata,
    ImageStackTarget,
    ImageData,
    StackContentState,
    AlignmentCorrection,
  } from "../library/types.js";
  import { createContentLoader, createDraftStore } from "../library/common.js";
  import LabelPanelEntry from "./LabelPanelEntry.svelte";
  import LabelerLayout from "./LabelerLayout.svelte";
  import ControlMenu from "./ControlMenu.svelte";
  import MediaViewer from "./MediaViewer.svelte";
  import RegionList from "./RegionList.svelte";
  import Metadata from "./Metadata.svelte";
  import ImageStack from "./ImageStack.svelte";
  import Tooltip from "./Tooltip.svelte";
  import { identityTransform } from "../library/tiles.js";
  export let target: ImageStackTarget | undefined,
    config: Config,
    labels: Labels,
    metadata: ArbitraryMetadata = {},
    navigation: boolean = false,
    editableConfig: boolean = false,
    maxCanvasSize: number = 512,
    transitioning: boolean = false,
    viewHeight: number = 384,
    itemIndex: number | undefined = undefined,
    actions: WidgetActions = {};
  const dispatcher = createEventDispatcher();
  let annotationsHidden = false;
  let image: HTMLImageElement | undefined;
  let tileStatus = "";
  let retry = 0;
  const missingIdTooltip = "Provide layer ID to support alignment correction.";
  let editButton: HTMLButtonElement | undefined;
  let doneButton: HTMLButtonElement | undefined;
  let preview: AlignmentCorrection | undefined;
  let pointer: {
    id: number;
    x: number;
    y: number;
    start: AlignmentCorrection;
  } | undefined;
  $: selectedLayer = target?.images[selected[0]];
  $: selectedSource = selectedLayer?.target;
  $: id = selectedLayer?.id;
  $: layerId = typeof id === "string" && id.trim() &&
    target?.images.filter((candidate) => candidate.id === id).length === 1
      ? id
      : undefined;
  $: corrections = $draft.labels.alignmentCorrections;
  $: storedCorrection = layerId && corrections && Object.prototype.hasOwnProperty.call(corrections, layerId)
    ? corrections[layerId]
    : undefined;
  $: draftCorrection = storedCorrection &&
    Number.isFinite(storedCorrection.dx) && Number.isFinite(storedCorrection.dy)
    ? storedCorrection
    : undefined;
  $: correction = preview ?? draftCorrection;
  $: baseTransform = selectedLayer?.transform ?? identityTransform;
  $: transform = correction
    ? [
        [baseTransform[0][0], baseTransform[0][1], baseTransform[0][2] + correction.dx],
        [baseTransform[1][0], baseTransform[1][1], baseTransform[1][2] + correction.dy],
      ]
    : baseTransform;
  $: tiledLayer = typeof selectedSource === "object";
  $: size = target?.referenceGrid ?? $loadState?.mediaState?.states[0]?.size;
  $: mediaLoadState = transitioning ? "loading" : target?.referenceGrid ? "loaded" : $loadState?.loadState ?? "empty";
  $: layerSize = target?.referenceGrid ?? $loadState?.mediaState?.states[0]?.layers[selected[0]]?.size;
  $: layer = layerSize && { size: layerSize, transform };
  $: selectedSource, (tileStatus = "");
  // Flood fill samples the selected image, so its cache stays outside draft history.
  let floodImage: ImageData | null = null;
  let cursor: Point | undefined = undefined;
  let { draft, history } = createDraftStore();
  const invalidateImage = () => {
    floodImage?.free();
    floodImage = null;
  };
  onDestroy(invalidateImage);
  $: target, labels, itemIndex, transitioning, cancelAlignment();
  $: target, labels, draft.reset(labels);
  $: ({ state: loadState, callbacks: loadCallbacks } = createContentLoader({
    targets: [target && !target.referenceGrid ? "image stack" : undefined],
    load: async (event: { detail: StackContentState }) => event.detail,
  }));
  let layout: "horizontal" | "vertical";
  $: selected = target ? [0] : [];
  let { enhancements } = getStores();
  $: $enhancements, selected, transform, invalidateImage();
  $: {
    layout =
      config.layout ??
      (size && size.width <= size.height ? "horizontal" : "vertical");
  }

  async function startAlignment() {
    if (!layerId || !selectedSource || mediaLoadState !== "loaded") return;
    preview = draftCorrection ?? { dx: 0, dy: 0 };
    await tick();
    doneButton?.focus({ preventScroll: true });
  }

  function cancelAlignment() {
    preview = undefined;
    pointer = undefined;
  }

  async function closeAlignment() {
    cancelAlignment();
    await tick();
    editButton?.focus({ preventScroll: true });
  }

  function finishAlignment() {
    if (layerId && preview &&
      (preview.dx !== (draftCorrection?.dx ?? 0) ||
        preview.dy !== (draftCorrection?.dy ?? 0))) {
      const updated = { ...corrections, [layerId]: preview };
      if (preview.dx === 0 && preview.dy === 0) delete updated[layerId];
      draft.snapshot(true);
      $draft.dirty = true;
      $draft.labels.alignmentCorrections = Object.keys(updated).length ? updated : undefined;
    }
    void closeAlignment();
  }

  function startDrag(event: PointerEvent) {
    if (!preview || pointer || event.button !== 0) return;
    const surface = event.currentTarget as HTMLElement;
    surface.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, start: preview };
  }

  function moveLayer(event: PointerEvent, zoom: number, rotation: number) {
    if (!preview || pointer?.id !== event.pointerId || !zoom) return;
    const x = (event.clientX - pointer.x) / zoom;
    const y = (event.clientY - pointer.y) / zoom;
    // Undo the viewer rotation to measure the drag along the stack axes.
    const angle = rotation * Math.PI / 180;
    const cos = Math.round(Math.cos(angle));
    const sin = Math.round(Math.sin(angle));
    preview = { dx: preview.dx + cos * x + sin * y, dy: preview.dy - sin * x + cos * y };
    pointer = { ...pointer, x: event.clientX, y: event.clientY };
  }

  function endDrag(event: PointerEvent) {
    if (pointer?.id !== event.pointerId) return;
    if (event.type !== "pointerup") preview = pointer.start;
    pointer = undefined;
  }
</script>

<LabelerLayout {layout}>
  <svelte:fragment slot="content">
    {#if target}
      <MediaViewer
        bind:annotationsHidden
        alignLayer={!!preview}
        annotationItem={itemIndex ?? target}
        {size}
        tiled={!!target.referenceGrid}
        {viewHeight}
        loadState={mediaLoadState}
      >
        <ImageStack
          slot="main"
          stack={target}
          bind:element={image}
          on:load={loadCallbacks[0].load}
          on:error={loadCallbacks[0].error}
          on:status={(event) => (tileStatus = event.detail)}
          let:viewport
          {viewport}
          {selected}
          {retry}
          {transform}
          clipToBounds={!!correction}
        />
        <ImageStack slot="mini" stack={target} let:viewport {viewport} {selected} {retry}
          {transform} clipToBounds={!!correction} />
        <svelte:fragment slot="alignment" let:zoom let:rotation>
          {#if preview}
            <div
              class="alignment-surface"
              role="region"
              aria-label="Drag to align the selected image"
              on:pointerdown|stopPropagation={startDrag}
              on:pointermove={(event) => moveLayer(event, zoom, rotation)}
              on:pointerup={endDrag}
              on:pointercancel={endDrag}
              on:lostpointercapture={endDrag}
            ></div>
          {/if}
        </svelte:fragment>
        <svelte:fragment slot="media-status">
          {#if target.referenceGrid && tileStatus}
            <div role="status">
              {tileStatus}
              {#if tiledLayer}
                <button type="button" on:click={() => (retry += 1)}>Retry tiles</button>
              {/if}
            </div>
          {/if}
        </svelte:fragment>
        <RegionList
          slot="regions"
          target={tiledLayer ? undefined : image}
          {size}
          drawingSurface={target}
          drawingContext={`${itemIndex}:${annotationsHidden}:${!!preview}`}
          on:change={draft.snapshot}
          on:strokeStart={() => draft.snapshot(true)}
          {maxCanvasSize}
          {config}
          transform={size && layer ? { size, layer } : undefined}
          bind:image={floodImage}
          bind:drawing={$draft.drawing}
          bind:labels={$draft.labels}
          bind:cursor
        />
      </MediaViewer>
    {/if}
    <Metadata {metadata} />
    <Metadata metadata={$draft.drawing.active?.region.metadata} />
  </svelte:fragment>
  <svelte:fragment slot="control">
    <ControlMenu
      {annotationsHidden}
      floodFill={!tiledLayer}
      bind:config
      bind:draft={$draft}
      on:change={draft.snapshot}
      on:next
      on:prev
      on:delete
      on:ignore
      on:unignore
      on:showIndex
      on:undo={() => history.undo()}
      {layout}
      on:save={() => {
        labels = draft.export(size && { width: size.width, height: size.height });
        dispatcher("save");
      }}
      on:reset={() => draft.reset(labels)}
      disabled={mediaLoadState === "loading" || !!preview}
      editableConfig={editableConfig && !preview}
      {navigation}
      actions={{ ...actions, undo: $history > 0 }}
    >
      <div slot="pre-button controls">
        <hr />
        <Metadata metadata={selectedLayer?.metadata} />
        <LabelPanelEntry
          config={{
            required: true,
            name: "Selected Image",
            options: target
              ? target.images.map((image, imagei) => ({
                  name: imagei.toString(),
                  displayName: image.name,
                  shortcut: image.shortcut,
                }))
              : [],
            multiple: false,
            freeform: false,
          }}
          disabled={!!preview}
          selected={selected.map((s) => s.toString())}
          shortcut={undefined}
          editableConfig={false}
          on:change={(updated) =>
            (selected = [parseInt(updated.detail.selected[0])])}
        />
        {#if target}
          <div class="alignment-controls">
            {#if preview}
              <button type="button" bind:this={doneButton} on:click={finishAlignment}>Done</button>
              <button type="button" on:click={closeAlignment}>Cancel</button>
              <button type="button" disabled={!preview.dx && !preview.dy}
                on:click={() => (preview = { dx: 0, dy: 0 })}>Reset alignment</button>
            {:else}
              <span class="tooltip-trigger" tabindex={layerId ? undefined : 0}
                aria-label={layerId ? undefined : missingIdTooltip}>
                <button type="button" bind:this={editButton}
                  disabled={!layerId || mediaLoadState !== "loaded"}
                  on:keydown|stopPropagation
                  on:click={startAlignment}>Edit alignment</button>
                {#if !layerId}<Tooltip text={missingIdTooltip} ariaHidden={true} />{/if}
              </span>
            {/if}
          </div>
        {/if}
      </div>
    </ControlMenu>
  </svelte:fragment>
</LabelerLayout>

<style>
  .alignment-surface {
    position: absolute;
    inset: 0;
    z-index: 5;
    cursor: grab;
    touch-action: none;
  }
  .alignment-surface:active { cursor: grabbing; }
  .alignment-controls {
    position: relative;
    z-index: 1;
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-block: 0.5rem;
  }
  .tooltip-trigger { position: relative; }
  .tooltip-trigger:focus-visible > :global(.tooltip) {
    visibility: visible;
    opacity: 1;
  }
</style>
