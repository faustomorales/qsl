<script lang="ts">
  import { createEventDispatcher, onDestroy } from "svelte";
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
  } from "../library/types.js";
  import { createContentLoader, createDraftStore } from "../library/common.js";
  import LabelPanelEntry from "./LabelPanelEntry.svelte";
  import LabelerLayout from "./LabelerLayout.svelte";
  import ControlMenu from "./ControlMenu.svelte";
  import MediaViewer from "./MediaViewer.svelte";
  import RegionList from "./RegionList.svelte";
  import Metadata from "./Metadata.svelte";
  import ImageStack from "./ImageStack.svelte";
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
  let image: HTMLImageElement;
  let tileStatus = "";
  let retry = 0;
  $: selectedSource = target?.images[selected[0]]?.target;
  $: tiledLayer = typeof selectedSource === "object";
  $: size = target?.referenceGrid ?? $loadState?.mediaState?.states[0]?.size;
  $: mediaLoadState = transitioning ? "loading" : target?.referenceGrid ? "loaded" : $loadState?.loadState ?? "empty";
  $: layer = target?.referenceGrid
    ? {
        size: target.referenceGrid,
        transform: target.images[selected[0]]?.transform ?? identityTransform,
      }
    : $loadState?.mediaState?.states[0]?.layers[selected[0]];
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
  $: target, labels, draft.reset(labels);
  $: ({ state: loadState, callbacks: loadCallbacks } = createContentLoader({
    targets: [target && !target.referenceGrid ? "image stack" : undefined],
    load: async (event: { detail: StackContentState }) => event.detail,
  }));
  let layout: "horizontal" | "vertical";
  $: selected = target ? [0] : [];
  // If our enhancements or selected image change.
  let { enhancements } = getStores();
  $: $enhancements, selected, invalidateImage();
  $: {
    layout =
      config.layout ??
      (size && size.width <= size.height ? "horizontal" : "vertical");
  }
</script>

<LabelerLayout {layout}>
  <svelte:fragment slot="content">
    {#if target}
      <MediaViewer
        bind:annotationsHidden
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
        />
        <ImageStack slot="mini" stack={target} let:viewport {viewport} {selected} {retry} />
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
          drawingContext={`${itemIndex}:${annotationsHidden}`}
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
      disabled={mediaLoadState === "loading"}
      {editableConfig}
      {navigation}
      actions={{ ...actions, undo: $history > 0 }}
    >
      <div slot="pre-button controls">
        <hr />
        <Metadata metadata={target?.images[selected[0]].metadata} />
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
          disabled={false}
          selected={selected.map((s) => s.toString())}
          shortcut={undefined}
          editableConfig={false}
          on:change={(updated) =>
            (selected = [parseInt(updated.detail.selected[0])])}
        />
      </div>
    </ControlMenu>
  </svelte:fragment>
</LabelerLayout>
