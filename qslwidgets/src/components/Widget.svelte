<script lang="ts">
  import type { Extractor, ActionType } from "../library/types.js";
  import ImageLabeler from "./ImageLabeler.svelte";
  import ImageStackLabeler from "./ImageStackLabeler.svelte";
  import BatchImageLabeler from "./BatchImageLabeler.svelte";
  import MediaIndex from "./MediaIndex.svelte";
  import VideoLabeler from "./VideoLabeler.svelte";
  import TimeSeriesLabeler from "./TimeSeriesLabeler.svelte";
  import VideoSegmentLabeler from "./VideoSegmentLabeler.svelte";
  import ImagePreloader from "./ImagePreloader.svelte";
  import ImageGroupLabeler from "./ImageGroupLabeler.svelte";
  import Labeler from "./Labeler.svelte";
  import { createStores } from "../library/instanceStores.js";
  export let extract: Extractor;
  const stores = createStores();
  const viewState = extract("viewState");
  const urls = extract("urls");
  const type = extract("type");
  const config = extract("config");
  const labels = extract("labels");
  const maxCanvasSize = extract("maxCanvasSize");
  const buttons = extract("buttons");
  const states = extract("states");
  const progress = extract("progress");
  const mode = extract("mode");
  const action = extract("action");
  const idx = extract("idx");
  const indexState = extract("indexState");
  const createAction = (name: ActionType) => () => action.set(name);
  const message = extract("message");
  const viewHeight = extract("maxViewHeight");
  const preload = extract("preload");
  const message2toast = () => {
    const update = $message;
    if (update) {
      stores.toast.push(update);
      message.set("", true);
    }
  };
  $: $message, message2toast();
  $: urlStrings = (($urls || []) as any[]).filter((u) => typeof u === "string");
  $: urlObjects = (($urls || []) as any[]).filter((u) => u && typeof u === "object");
  $: firstTarget = $urls?.[0];
  $: imageTarget = typeof firstTarget === "string" ||
    (firstTarget && "type" in firstTarget && firstTarget.type === "web-mercator")
    ? firstTarget
    : undefined;
</script>

<Labeler progress={$progress} mode={$mode} {stores}>
  {#if $viewState && $urls && $type && $labels && $states && $buttons && $config}
    {#if $viewState == "labeling" || $viewState == "transitioning"}
      {#if $urls.length == 1}
        {#if $type === "image" && imageTarget && !Array.isArray($labels)}
          <ImageLabeler
            itemIndex={$idx}
            transitioning={$viewState === "transitioning"}
            target={imageTarget}
            viewHeight={$viewHeight}
            bind:config={$config}
            bind:labels={$labels}
            maxCanvasSize={$maxCanvasSize}
            metadata={$states[0].metadata}
            editableConfig={$buttons.config}
            actions={{ ...$buttons, showIndex: true }}
            on:next={createAction("next")}
            on:prev={createAction("prev")}
            on:delete={createAction("delete")}
            on:ignore={createAction("ignore")}
            on:unignore={createAction("unignore")}
            on:save={createAction("save")}
            on:showIndex={createAction("index")}
          />
        {:else if $type === "image-stack" && !Array.isArray($labels) && Array.isArray(urlObjects[0]?.images)}
          <ImageStackLabeler
            itemIndex={$idx}
            transitioning={$viewState === "transitioning"}
            target={urlObjects[0]}
            viewHeight={$viewHeight}
            bind:config={$config}
            bind:labels={$labels}
            maxCanvasSize={$maxCanvasSize}
            metadata={$states[0].metadata}
            editableConfig={$buttons.config}
            actions={{ ...$buttons, showIndex: true }}
            on:next={createAction("next")}
            on:prev={createAction("prev")}
            on:delete={createAction("delete")}
            on:ignore={createAction("ignore")}
            on:unignore={createAction("unignore")}
            on:save={createAction("save")}
            on:showIndex={createAction("index")}
          />
        {:else if $type == "video" && Array.isArray($labels)}
          <VideoLabeler
            itemIndex={$idx}
            transitioning={$viewState === "transitioning"}
            target={urlStrings[0]}
            viewHeight={$viewHeight}
            bind:config={$config}
            bind:labels={$labels}
            maxCanvasSize={$maxCanvasSize}
            metadata={$states[0].metadata}
            editableConfig={$buttons.config}
            actions={{ ...$buttons, showIndex: true }}
            on:next={createAction("next")}
            on:prev={createAction("prev")}
            on:delete={createAction("delete")}
            on:ignore={createAction("ignore")}
            on:unignore={createAction("unignore")}
            on:save={createAction("save")}
            on:showIndex={createAction("index")}
          />
        {:else if $type == "video-segment-pairs" && Array.isArray($labels)}
          <VideoSegmentLabeler
            transitioning={$viewState === "transitioning"}
            target={urlObjects[0]}
            bind:config={$config}
            bind:labels={$labels}
            metadata={$states[0].metadata}
            editableConfig={$buttons.config}
            actions={{ ...$buttons, showIndex: true }}
            on:next={createAction("next")}
            on:prev={createAction("prev")}
            on:delete={createAction("delete")}
            on:ignore={createAction("ignore")}
            on:unignore={createAction("unignore")}
            on:save={createAction("save")}
            on:showIndex={createAction("index")}
          />
        {:else if $type == "time-series" && !Array.isArray($labels) && urlObjects.length == 1 && urlObjects[0] && urlObjects[0].plots}
          <TimeSeriesLabeler
            transitioning={$viewState === "transitioning"}
            target={urlObjects[0]}
            viewHeight={$viewHeight}
            metadata={$states[0].metadata}
            bind:config={$config}
            bind:labels={$labels}
            editableConfig={$buttons.config}
            actions={{ ...$buttons, showIndex: true }}
            on:next={createAction("next")}
            on:prev={createAction("prev")}
            on:delete={createAction("delete")}
            on:ignore={createAction("ignore")}
            on:unignore={createAction("unignore")}
            on:save={createAction("save")}
            on:showIndex={createAction("index")}
          />
        {:else if $type == "image-group" && urlObjects.length == 1 && !Array.isArray($labels)}
          <ImageGroupLabeler
            transitioning={$viewState === "transitioning"}
            target={urlObjects[0]}
            metadata={$states[0].metadata}
            bind:config={$config}
            bind:labels={$labels}
            editableConfig={$buttons.config}
            actions={{ ...$buttons, showIndex: true }}
            on:next={createAction("next")}
            on:prev={createAction("prev")}
            on:delete={createAction("delete")}
            on:ignore={createAction("ignore")}
            on:unignore={createAction("unignore")}
            on:save={createAction("save")}
            on:showIndex={createAction("index")}
          />
        {:else}
          <div />
        {/if}
      {:else if !Array.isArray($labels)}
        <BatchImageLabeler
          transitioning={$viewState === "transitioning"}
          targets={urlStrings}
          bind:states={$states}
          bind:config={$config}
          bind:labels={$labels}
          editableConfig={$buttons.config}
          actions={{ ...$buttons, showIndex: true }}
          on:next={createAction("next")}
          on:prev={createAction("prev")}
          on:delete={createAction("delete")}
          on:ignore={createAction("ignore")}
          on:unignore={createAction("unignore")}
          on:save={createAction("save")}
          on:showIndex={createAction("index")}
        />
      {/if}
    {:else if $viewState == "index"}
      <MediaIndex
        bind:indexState={$indexState}
        bind:idx={$idx}
        on:label={createAction("label")}
        on:sort={createAction("index")}
      />
    {:else}
      <p>Unexpected view state requested.</p>
      >
    {/if}
    {#if $preload}
      <ImagePreloader images={$preload} />
    {/if}
  {/if}
</Labeler>
