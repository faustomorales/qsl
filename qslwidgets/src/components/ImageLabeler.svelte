<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import { getStores } from "../library/instanceStores.js";
  import type {
    Config,
    Labels,
    Point,
    WidgetActions,
    ArbitraryMetadata,
    ImageTarget,
  } from "../library/types.js";
  import { createContentLoader, createDraftStore } from "../library/common.js";
  import LabelerLayout from "./LabelerLayout.svelte";
  import ControlMenu from "./ControlMenu.svelte";
  import MediaViewer from "./MediaViewer.svelte";
  import RegionList from "./RegionList.svelte";
  import Metadata from "./Metadata.svelte";
  import TileLayer from "./TileLayer.svelte";
  export let target: ImageTarget | undefined,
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
  $: source = typeof target === "object" ? target : undefined;
  $: size = source?.referenceGrid ?? $loadState?.mediaState?.states[0]?.size;
  $: mediaLoadState = transitioning ? "loading" : source ? "loaded" : $loadState?.loadState ?? "empty";
  let cursor: Point | undefined = undefined;
  let { draft, history } = createDraftStore();
  const invalidateImage = () => {
    if ($draft.image) {
      $draft.image.free();
      draft.set({ ...$draft, image: null });
    }
  };
  // If our enhancements change.
  let { enhancements } = getStores();
  $: $enhancements, invalidateImage();
  $: target, labels, draft.reset(labels);
  $: ({ callbacks: loadCallbacks, state: loadState } = createContentLoader({
    targets: [typeof target === "string" ? target : undefined],
    load: async (event: { currentTarget: HTMLElement }) => {
      const target = event.currentTarget as HTMLImageElement;
      return {
        size: {
          width: target.naturalWidth,
          height: target.naturalHeight,
        },
      };
    },
  }));
  let layout: "horizontal" | "vertical";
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
        tiled={!!source}
        {viewHeight}
        loadState={mediaLoadState}
      >
        <svelte:fragment slot="main" let:viewport>
          {#if source}
            <div
              class="tile-surface"
              style:width={`${source.referenceGrid.width}px`}
              style:height={`${source.referenceGrid.height}px`}
            >
              <TileLayer {source} grid={source.referenceGrid} {viewport} {retry}
                on:status={(event) => (tileStatus = event.detail)} />
            </div>
          {:else if typeof target === "string"}
            <img src={target} alt="labeling target image: {target}"
              on:load={loadCallbacks[0].load} on:error={loadCallbacks[0].error}
              bind:this={image} />
          {/if}
        </svelte:fragment>
        <svelte:fragment slot="mini" let:viewport>
          {#if source}
            <div
              class="tile-surface"
              style:width={`${source.referenceGrid.width}px`}
              style:height={`${source.referenceGrid.height}px`}
            >
              <TileLayer {source} grid={source.referenceGrid} {viewport} {retry} />
            </div>
          {:else if typeof target === "string"}
            <img src={target} alt="minimap for {target}" />
          {/if}
        </svelte:fragment>
        <svelte:fragment slot="media-status">
          {#if source && tileStatus}
            <div role="status">
              {tileStatus}
              <button type="button" on:click={() => (retry += 1)}>Retry tiles</button>
            </div>
          {/if}
        </svelte:fragment>
        <RegionList
          slot="regions"
          target={source ? undefined : image}
          drawingSurface={source}
          {size}
          drawingContext={`${itemIndex}:${target}:${annotationsHidden}`}
          on:change={draft.snapshot}
          on:strokeStart={() => draft.snapshot(true)}
          {maxCanvasSize}
          {config}
          bind:image={$draft.image}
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
      floodFill={!source}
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
    />
  </svelte:fragment>
</LabelerLayout>

<style>
  .tile-surface {
    position: relative;
    overflow: hidden;
  }
</style>
