<script lang="ts">
  import { createEventDispatcher, onMount } from "svelte";
  import type {
    Config,
    DraftState,
    LabelConfig,
    LabelData,
    ControlMenuActions,
  } from "../library/types.js";
  import { shortcutify, focus } from "../library/common.js";
  import LabelPanel from "./LabelPanel.svelte";
  import ButtonGroup from "./ButtonGroup.svelte";
  import ConfigEditor from "./ConfigEditor.svelte";
  import RangeSlider from "./RangeSlider.svelte";
  import FocusIndicator from "./FocusIndicator.svelte";
  import ClickTarget from "./ClickTarget.svelte";
  export let actions: ControlMenuActions,
    editableConfig: boolean,
    config: Config,
    disabled: boolean,
    navigation: boolean,
    draft: DraftState,
    layout: "horizontal" | "vertical" = "vertical",
    disableRegions: boolean = false,
    annotationsHidden: boolean = false,
    configShortcuts: { [key: string]: string } | undefined = undefined,
    regions: boolean = true,
    floodFill: boolean = true;
  const dispatcher = createEventDispatcher();
  $: action = (event: { detail: { name: string } }) => {
    const { name } = event.detail;
    if (name !== "undo" || !annotationsHidden) dispatcher(name);
  };
  let container: HTMLDivElement;
  $: level = draft.drawing.active
    ? "regions"
    : ("image" as "image" | "regions");
  $: state = {
    labels: draft.drawing.active?.region?.labels || draft.labels.image,
    config: shortcutify(config[level] || []),
  };
  $: valid =
    state.config
      .filter((c) => c.required)
      .every((c) => state.labels[c.name]?.length) &&
    (level === "image" ||
      draft.drawing.mode !== "boxes" ||
      (draft.drawing.active?.region.pt1 && draft.drawing.active?.region.pt2));
  let configEditorOptions = {
    open: false,
    existing: undefined,
  } as {
    open: boolean;
    existing?: { config: LabelConfig; level: "image" | "regions" };
  };
  const saveConfig = (event: {
    detail: { config: LabelConfig; level: "image" | "regions" };
  }) => {
    const level = event.detail.level;
    const levelConfig = config[level] || [];
    const index = levelConfig.findIndex(
      (c) => c.name === event.detail.config.name
    );
    const insert = index > -1 ? index : levelConfig.length;
    config = {
      ...config,
      [level]: levelConfig
        .slice(0, insert)
        .concat([event.detail.config])
        .concat(levelConfig.slice(insert + 1)),
    };
  };
  const save = (event: { detail: { labels: LabelData } }) => {
    if (annotationsHidden && draft.drawing.active) return;
    dispatcher("change");
    if (draft.drawing.active) {
      draft = {
        ...draft,
        dirty: true,
        drawing: {
          ...draft.drawing,
          active: {
            ...draft.drawing.active,
            region: {
              ...(draft.drawing.active.region as any),
              labels: event.detail.labels,
            },
          },
        },
      };
    } else {
      draft = {
        ...draft,
        dirty: true,
        labels: {
          ...draft.labels,
          image: event.detail.labels,
        },
      };
    }
  };
  $: ensureMaskMode = () => {
    if (!draft.drawing.active && draft.drawing.mode !== "masks") {
      draft = { ...draft, drawing: { ...draft.drawing, mode: "masks" } } as any;
    }
  };
  // On initial menu creation, re-focus.
  onMount(() => focus(container));
</script>

<div class="control-menu {layout}" bind:this={container}>
  <ClickTarget />
  <LabelPanel
    config={state.config}
    labels={state.labels}
    {configShortcuts}
    {editableConfig}
    disabled={disabled ||
      (level === "regions" &&
        (annotationsHidden || !!draft.drawing.active?.region.readonly))}
    on:change={save}
    on:editConfig={(event) => {
      const config = state.config.find((c) => c.name == event.detail.name);
      if (config) {
        configEditorOptions = {
          ...configEditorOptions,
          open: true,
          existing: {
            config,
            level,
          },
        };
      }
    }}
  />
  <hr />
  {#if regions && config.regions && config.regions.length > 0 && !disableRegions}
    <div class="drawing-configuration">
      <div class="drawing-mode">
        <LabelPanel
          editableConfig={false}
          on:change={(event) =>
            (draft = {
              ...draft,
              drawing: {
                ...draft.drawing,
                mode: event.detail.labels.drawingMode[0],
              },
            })}
          disabled={annotationsHidden || !!draft.drawing.active || disabled}
          labels={{ drawingMode: [draft.drawing.mode] }}
          config={[
            {
              hiderequired: true,
              required: true,
              name: "drawingMode",
              displayName: "Drawing Mode",
              options: [
                { name: "boxes", displayName: "Boxes" },
                { name: "polygons", displayName: "Polygon" },
                { name: "masks", displayName: "Mask" },
              ],
              multiple: false,
              freeform: false,
              layout: "row",
            },
          ]}
        />
      </div>
      <div class="size-threshold">
        <RangeSlider
          name="Cursor Size"
          bind:value={draft.drawing.radius}
          on:change={ensureMaskMode}
          min={1}
          max={50}
          disabled={disabled || annotationsHidden ||
            (draft.drawing.active && draft.drawing.mode !== "masks")}
          ariaLabel="segmentation mask labeling radius"
        />
      </div>
      {#if floodFill}
        <div class="flood-threshold">
          <RangeSlider
            name="Flood Fill"
            bind:value={draft.drawing.threshold}
            on:change={ensureMaskMode}
            min={-1}
            step={1}
            marks={[{ value: -1, label: "Off" }].concat(
              [20, 40, 60, 80, 100].map((value) => ({
                value,
                label: String(value),
              }))
            )}
            disabled={disabled || annotationsHidden ||
              (draft.drawing.active && draft.drawing.mode !== "masks")}
            max={100}
            ariaLabel="segmentation mask flood threshold"
          />
        </div>
      {/if}
    </div>
  {/if}
  <slot name="pre-button controls" />
  <div class="controls" inert={disabled}>
    <div class="control-group">
      {#if draft.drawing.active}
        <ButtonGroup
          on:click={({ detail: { name } }) => {
            if (annotationsHidden) return;
            if (name !== "save-region" && name !== "delete-region") {
              dispatcher(name);
              return;
            }
            dispatcher("change");
            draft = {
              ...draft,
              dirty: true,
              labels: {
                ...draft.labels,
                [draft.drawing.mode]: (name === "save-region" &&
                draft.drawing.active
                  ? [draft.drawing.active.region]
                  : []
                ).concat(draft.labels[draft.drawing.mode]),
              },
              drawing: {
                ...draft.drawing,
                active: undefined,
              },
            };
          }}
          configs={[
            {
              text: draft.drawing.active.region.readonly
                ? "Deselect"
                : "Finish",
              event: "save-region",
              disabled: disabled || annotationsHidden || !valid,
              tooltip: valid
                ? "Finish labeling region"
                : "Please fill all required fields.",
              class: "finish-region",
              shortcuts: [{ key: "Enter" }],
            },
            {
              text: "Delete",
              shortcuts: [{ key: "Delete" }, { key: "Backspace" }],
              event: "delete-region",
              tooltip: "Delete this region.",
              disabled: disabled || annotationsHidden,
            },
            {
              text: "Undo",
              event: "undo",
              tooltip: "Undo last operation",
              hidden: !actions.undo,
              disabled: disabled || annotationsHidden,
              shortcuts: [{ key: "z", ctrlKey: true }],
            },
          ]}
        />
      {:else}
        <ButtonGroup
          on:click={action}
          configs={[
            {
              text: "Save",
              event: "save",
              shortcuts: [{ key: "Enter" }],
              tooltip: valid ? "" : "Please fill all required fields.",
              disabled: !actions.save || disabled || !valid,
            },
            {
              text: actions.ignore ? "Ignore" : "Unignore",
              event: actions.ignore ? "ignore" : "unignore",
              disabled,
              hidden: !actions.ignore && !actions.unignore,
              shortcuts: [{ key: "i", ctrlKey: true }],
              tooltip: "Ignore this item.",
            },
            {
              text: "Delete",
              event: "delete",
              shortcuts: [{ key: "Backspace" }, { key: "Delete" }],
              tooltip: "Delete labels",
              disabled,
              hidden: !actions.delete,
            },
            {
              text: "Reset",
              event: "reset",
              hidden: !draft.dirty,
              disabled,
              shortcuts: [],
              tooltip: "Reset labels to current saved version.",
            },
            {
              text: "Undo",
              event: "undo",
              hidden: !actions.undo,
              shortcuts: [{ key: "z", ctrlKey: true }],
              tooltip: "Undo the last action",
              disabled: disabled || annotationsHidden,
            },
            {
              text: "Download",
              event: "download",
              hidden: !actions.download,
              shortcuts: [],
              tooltip: "Download this item.",
              disabled,
            },
          ]}
        />
      {/if}
    </div>
    {#if !draft.drawing.active}
      {#if actions.selectAll || actions.selectNone}
        <div class="control-group">
          <ButtonGroup
            on:click={({ detail: { name } }) => dispatcher(name)}
            configs={[
              {
                text: "Select All",
                event: "selectAll",
                disabled: !actions.selectAll || disabled,
                class: "select-all",
                shortcuts: [{ ctrlKey: true, key: "a" }],
                tooltip: "Select All",
                hidden: !actions.selectAll,
              },
              {
                text: "Select None",
                event: "selectNone",
                disabled: !actions.selectNone || disabled,
                hidden: !actions.selectNone,
                shortcuts: [{ ctrlKey: true, shiftKey: true, key: "a" }],
                tooltip: "Select None",
                class: "select-none",
              },
            ]}
          />
        </div>
      {/if}
      {#if actions.prev || actions.next || navigation}
        <div class="control-group">
          <ButtonGroup
            on:click={action}
            configs={[
              {
                text: "Previous",
                event: "prev",
                disabled: disabled || !actions.prev || draft.dirty,
                shortcuts: [{ key: "ArrowLeft" }],
                tooltip: draft.dirty
                  ? "Please save or delete your changes."
                  : disabled
                  ? "Navigation is disabled."
                  : actions.prev
                  ? "Go to previous item."
                  : "No previous items remaining.",
              },
              {
                text: "Next",
                event: "next",
                disabled: disabled || !actions.next || draft.dirty,
                shortcuts: [{ key: "ArrowRight" }],
                tooltip: draft.dirty
                  ? "Please save or delete your changes."
                  : disabled
                  ? "Navigation is disabled."
                  : actions.next
                  ? "Go to next item."
                  : "No items remaining.",
              },
            ]}
          />
        </div>
      {/if}
      {#if editableConfig || actions.showIndex}
        <div class="control-group">
          <ButtonGroup
            on:click={(event) => {
              if (event.detail.name == "showIndex") {
                action(event);
              } else {
                configEditorOptions = {
                  ...configEditorOptions,
                  open: true,
                  existing: undefined,
                };
              }
            }}
            configs={[
              {
                text: "Add Type",
                event: "addType",
                tooltip: "Add new label configuration",
                hidden: !editableConfig,
                shortcuts: [],
                disabled,
              },
              {
                text: "View Index",
                event: "showIndex",
                disabled,
                tooltip: "View media index",
                hidden: !actions.showIndex,
                shortcuts: [],
              },
            ]}
          />
        </div>
      {/if}
    {/if}
    <FocusIndicator />
  </div>
</div>

<ConfigEditor
  open={configEditorOptions.open}
  existing={configEditorOptions.existing}
  on:close={() =>
    (configEditorOptions = { ...configEditorOptions, open: false })}
  on:save={saveConfig}
/>

<style>
  .control-menu {
    position: relative;
  }
  hr {
    color: var(--label-color);
    margin: 10px 0 2px 0;
    border-width: 0.5px;
  }
  .controls {
    display: flex;
    column-gap: 10px;
    row-gap: 10px;
    flex-wrap: wrap;
    margin-top: 10px;
  }
  .vertical .controls {
    flex-direction: row;
    align-items: center;
  }

  .horizontal .controls {
    flex-direction: column;
  }
  .control-group {
    display: flex;
    flex-direction: row;
    align-items: center;
    column-gap: 10px;
    flex: 1 0 auto;
  }
  .control-group :global(.button-group-container) {
    flex: 1 0 auto;
  }
  .drawing-configuration {
    display: flex;
    flex-wrap: wrap;
  }
  .vertical .drawing-configuration {
    flex-direction: row;
    align-items: center;
    column-gap: 15px;
  }

  .horizontal .drawing-configuration {
    flex-direction: column;
  }

  .drawing-configuration .drawing-mode {
    flex: 1 0 0;
  }
  .drawing-configuration .size-threshold,
  .drawing-configuration .flood-threshold {
    flex: 1 0 30%;
  }
  @media (max-width: 640px) {
    .control-group {
      flex: 1 1 100%;
    }
  }
</style>
