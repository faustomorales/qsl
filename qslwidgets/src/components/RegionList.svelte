<script lang="ts">
  import type {
    Point,
    DrawingState,
    DraftLabels,
    ImageData,
    Dimensions,
    StackContentLayer,
    Config,
    Bitmap,
    LabelData,
    RegionColorMap,
  } from "../library/types.js";
  import { createEventDispatcher, tick } from "svelte";
  import {
    getDistance,
    convertCoordinates,
    snap,
  } from "../library/geometry.js";
  import { focus, computeDefaultRegionLabels } from "../library/common.js";
  import {
    Mask,
    img2hsv,
    findMaskByPoint,
    getMaskDimensions,
    getNaturalDimensions,
    beginMaskEdit,
    notifyMaskEdit,
    type MaskBrushArea,
  } from "../library/masking";
  import RegionBox from "./RegionBox.svelte";
  import RegionMask from "./RegionMask.svelte";
  import RegionPolygon from "./RegionPolygon.svelte";
  import RegionCursor from "./RegionCursor.svelte";
  export let labels: DraftLabels,
    config: Config,
    drawing: DrawingState,
    cursor: Point | undefined = undefined,
    target: HTMLImageElement | HTMLVideoElement,
    image: ImageData | null = null,
    transform: { size: Dimensions; layer: StackContentLayer } | undefined =
      undefined,
    maxCanvasSize: number,
    drawingContext: string | undefined = undefined;
  let container: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  const dispatcher = createEventDispatcher();
  let stroke: {
    drawing: DrawingState;
    target: typeof target;
    context: typeof drawingContext;
    erase: boolean;
    previous?: Point;
    map?: Bitmap;
  } | undefined;
  let suppressClick = false;

  function regionColor(
    region: { labels?: LabelData },
    colorMap: RegionColorMap | undefined,
    fallback: string,
  ) {
    if (!colorMap) return fallback;

    const { labelKey, mapping } = colorMap;
    const values = region.labels && Object.prototype.hasOwnProperty.call(region.labels, labelKey)
      ? region.labels[labelKey]
      : [];
    for (const value of values) {
      if (Object.prototype.hasOwnProperty.call(mapping, value)) {
        return mapping[value];
      }
    }
    return colorMap.default;
  }

  function endStroke() {
    stroke = undefined;
  }

  function checkStroke(
    state: DrawingState,
    media: typeof target,
    context: string | undefined,
  ) {
    if (
      stroke &&
      (stroke.drawing !== state || stroke.target !== media || stroke.context !== context)
    ) {
      endStroke();
    }
  }

  $: checkStroke(drawing, target, drawingContext);

  function addStrokePoint(point: Point) {
    checkStroke(drawing, target, drawingContext);
    if (!stroke) return;
    const previous = stroke.previous;
    const { width, height } = container.getBoundingClientRect();
    if (drawing.mode === "polygons") {
      // Keep mouse jitter from adding many vertices at the same location.
      if (previous && getDistance(previous, point, { width, height }) < 4) return;
      const region = drawing.active?.region;
      drawing = {
        ...drawing,
        active: {
          editable: true,
          region: {
            ...region,
            labels: region?.labels ?? computeDefaultRegionLabels(config),
            points: [...(region?.points ?? []), point],
          },
        },
      };
    } else if (drawing.mode === "masks") {
      const region = drawing.active?.region;
      const { width: columns, height: rows } = region
        ? region.map.dimensions()
        : getMaskDimensions(
            transform?.size ?? getNaturalDimensions(target),
            maxCanvasSize,
          );
      const map = stroke.map ??
        (region ? region.map.copy() : new Mask(undefined, columns, rows));
      const dx = Math.max(drawing.radius * columns / width, 0.5);
      const dy = Math.max(drawing.radius * rows / height, 0.5);
      const start = previous ?? point;
      const steps = Math.max(
        1,
        Math.ceil(Math.max(
          Math.abs(point.x - start.x) * columns / dx,
          Math.abs(point.y - start.y) * rows / dy,
        )),
      );
      const areas: MaskBrushArea[] = [];
      for (let step = 1; step <= steps; step++) {
        const x = (start.x + (point.x - start.x) * step / steps) * columns;
        const y = (start.y + (point.y - start.y) * step / steps) * rows;
        const left = Math.max(0, Math.floor(x - dx));
        const top = Math.max(0, Math.floor(y - dy));
        const width = Math.min(columns, Math.ceil(x + dx)) - left;
        const height = Math.min(rows, Math.ceil(y + dy)) - top;
        if (width <= 0 || height <= 0) continue;
        areas.push({ x: left, y: top, width, height });
        map.fill_inplace(
          left,
          top,
          width,
          height,
          stroke.erase ? 0 : 255,
        );
      }
      if (stroke.map) {
        if (areas.length) notifyMaskEdit(map, areas, stroke.erase);
      } else {
        // The undo snapshot shares the old bitmap. Publish a private copy before
        // editing it in place for the remainder of this stroke.
        stroke.map = map;
        const clearInitialEdit = beginMaskEdit(map, region?.map, areas, stroke.erase);
        drawing = {
          ...drawing,
          active: {
            editable: true,
            region: {
              ...region,
              labels: region?.labels ?? computeDefaultRegionLabels(config),
              map,
            },
          },
        };
        // Both overlays can reuse their current canvas during this update.
        void tick().then(clearInitialEdit);
      }
    }
    stroke.drawing = drawing;
    stroke.previous = point;
  }

  function onStrokeStart(event: PointerEvent) {
    if (event.button !== 0) return;
    suppressClick = false;
    if (stroke && event.shiftKey) {
      suppressClick = true;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (
      !event.shiftKey ||
      event.pointerType !== "mouse" ||
      drawing.mode === "boxes" ||
      (drawing.active && !drawing.active.editable) ||
      container.closest(".media-viewer.dragging")
    ) return;
    const point = convertCoordinates(
      { x: event.pageX, y: event.pageY },
      container,
    );
    if (!drawing.active) {
      if (drawing.mode === "polygons" && (event.target as Element).closest(".polygon")) return;
      if (drawing.mode === "masks" && (event.altKey || findMaskByPoint(point, labels.masks) !== -1)) return;
    }
    event.preventDefault();
    event.stopPropagation();
    suppressClick = true;
    dispatcher("strokeStart");
    stroke = { drawing, target, context: drawingContext, erase: event.altKey };
    addStrokePoint(point);
    focus(container);
  }

  function onContainerPointerMove(event: PointerEvent) {
    cursor = convertCoordinates(
      { x: event.pageX, y: event.pageY },
      container,
    );
    if (event.pointerType !== "mouse") return;
    if (!event.shiftKey) endStroke();
    if (stroke) addStrokePoint(cursor);
  }

  function onContainerPointerLeave() {
    cursor = undefined;
    if (stroke) stroke.previous = undefined;
  }

  function onWindowKeyUp(event: KeyboardEvent) {
    if (event.key === "Shift" && !event.shiftKey) endStroke();
  }

  function suppressStrokeClick(event: MouseEvent) {
    if (suppressClick && event.detail > 0) {
      suppressClick = false;
      event.stopImmediatePropagation();
    }
  }
  const getModifiedBoxPoints = (
    pt1: Point,
    click: Point,
    pt2?: Point,
  ): { pt1: Point; pt2: Point } => {
    if (!pt2) {
      return { pt1, pt2: click };
    }
    let pt3 = { x: pt1.x, y: pt2.y };
    let pt4 = { x: pt2.x, y: pt1.y };
    let [d1, d2, d3, d4] = [pt1, pt2, pt3, pt4].map((p) =>
      getDistance(click, p),
    );
    let minimum = Math.min(d1, d2, d3, d4);
    switch (minimum) {
      case d1:
        return { pt1: click, pt2 };
      case d2:
        return { pt1, pt2: click };
      case d3:
        return { pt1: { x: click.x, y: pt1.y }, pt2: { x: pt2.x, y: click.y } };
      default:
        return { pt1: { x: pt1.x, y: click.y }, pt2: { x: click.x, y: pt2.y } };
    }
  };
  const createOnRegionClick = (index: number) => (event: MouseEvent) => {
    event.stopPropagation();
    if (event.altKey) {
      onContainerClick(event);
      return;
    }
    const source = labels[drawing.mode];
    const target = source[index];
    const update = (source.slice(0, index) as any).concat(
      source.slice(index + 1),
    );
    labels = {
      ...labels,
      [drawing.mode]: update,
    };
    drawing = {
      ...drawing,
      active: {
        region: target as any,
        editable: false,
      },
    };
    focus(container);
  };
  const onContainerClick = (event: MouseEvent) => {
    if (container.closest(".media-viewer.dragging")) {
      // We need to do this because our CSS-based rule
      // in media-viewer doesn't appear to work in Chrome.
      return;
    }
    const point = convertCoordinates(
      { x: event.pageX, y: event.pageY },
      container,
    );
    if (drawing.active) {
      if (!drawing.active.editable) {
        labels = {
          ...labels,
          [drawing.mode]: [drawing.active.region].concat(labels[drawing.mode]),
        };
        drawing = { ...drawing, active: undefined };
      } else {
        if (drawing.mode === "boxes") {
          // Adding to a box.
          dispatcher("change");
          drawing = {
            ...drawing,
            active: {
              ...drawing.active,
              region: {
                ...drawing.active.region,
                labels: drawing.active.region.labels,
                ...getModifiedBoxPoints(
                  drawing.active.region.pt1,
                  point,
                  drawing.active.region.pt2,
                ),
              },
            },
          };
        } else if (drawing.mode === "polygons") {
          // Adding to a polygon.
          dispatcher("change");
          drawing = {
            ...drawing,
            active: {
              ...drawing.active,
              region: {
                ...drawing.active.region,
                points: drawing.active.region.points.concat([
                  snap(
                    point,
                    drawing.active.region,
                    container.getBoundingClientRect(),
                  ),
                ]),
              },
            },
          };
        } else if (drawing.mode === "masks") {
          // Adding to a mask.
          dispatcher("change");
          if (!image) {
            image = img2hsv(target, canvas, maxCanvasSize, transform);
          }
          const dimensions = target.getBoundingClientRect();
          drawing = {
            ...drawing,
            mode: "masks",
            active: {
              editable: true,
              region: {
                ...drawing.active.region,
                map: event.altKey
                  ? drawing.active.region.map.fill(
                      point.x,
                      point.y,
                      drawing.radius / dimensions.width,
                      drawing.radius / dimensions.height,
                      0,
                    )
                  : drawing.active.region.map.flood(
                      image,
                      point.x,
                      point.y,
                      drawing.radius / dimensions.width,
                      drawing.radius / dimensions.height,
                      drawing.threshold,
                      1_000_000,
                    ),
              },
            },
          };
        }
      }
    } else if (drawing.mode === "boxes") {
      // Creating a new box.
      dispatcher("change");
      drawing = {
        ...drawing,
        active: {
          editable: true,
          region: {
            pt1: point,
            labels: computeDefaultRegionLabels(config),
          },
        },
      };
    } else if (drawing.mode === "polygons") {
      // Creating a new polygon.
      dispatcher("change");
      drawing = {
        ...drawing,
        mode: "polygons",
        active: {
          editable: true,
          region: {
            points: [point],
            labels: computeDefaultRegionLabels(config),
          } as any,
        },
      };
    } else if (drawing.mode === "masks") {
      // Creating a new mask.
      dispatcher("change");
      const index = event.altKey ? -1 : findMaskByPoint(point, labels.masks);
      if (index > -1) {
        return createOnRegionClick(index)(event);
      }
      const dimensions = container.getBoundingClientRect();
      if (!image) {
        image = img2hsv(target, canvas, maxCanvasSize, transform);
      }
      drawing = {
        ...drawing,
        mode: "masks",
        active: {
          editable: true,
          region: {
            labels: computeDefaultRegionLabels(config),
            map: Mask.from_flood(
              image,
              point.x,
              point.y,
              drawing.radius / dimensions.width,
              drawing.radius / dimensions.height,
              drawing.threshold,
              1_000_000,
            ),
          },
        },
      };
    }
    focus(container);
  };
</script>

<svelte:window on:keyup|capture={onWindowKeyUp} on:blur={endStroke} />

<div
  class="region-list {drawing.mode}-mode {drawing.active ? 'is-drawing' : ''} "
  bind:this={container}
  on:pointerdown={onStrokeStart}
  on:click|capture={suppressStrokeClick}
  on:click={onContainerClick}
  on:pointermove={onContainerPointerMove}
  on:pointerleave={onContainerPointerLeave}
>
  <div class="inactive">
    {#each labels.masks as region}
      <RegionMask
        color={regionColor(
          region,
          config.regionColorMap,
          region.readonly ? "yellow" : "blue",
        )}
        bitmap={region.map}
      />
    {/each}
    {#each labels.polygons as region, index}
      <RegionPolygon
        color={regionColor(
          region,
          config.regionColorMap,
          region.readonly ? "yellow" : "blue",
        )}
        polygon={region}
        on:click={createOnRegionClick(index)}
      />
    {/each}
    {#each labels.boxes as region, index}
      <RegionBox
        color={regionColor(
          region,
          config.regionColorMap,
          region.readonly ? "yellow" : "blue",
        )}
        box={region}
        on:click={createOnRegionClick(index)}
      />
    {/each}
  </div>
  <div class="active">
    {#if !drawing.active}
      <div />
    {:else if drawing.mode === "polygons"}
      <RegionPolygon
        color={drawing.active.region.readonly
          ? regionColor(
              drawing.active.region,
              config.regionColorMap,
              drawing.active.region.style ? "yellow" : "red",
            )
          : "red"}
        polygon={drawing.active.region}
        candidate={drawing.active.editable && cursor && !stroke
          ? snap(
              cursor,
              drawing.active.region,
              container.getBoundingClientRect(),
            )
          : undefined}
      />
    {:else if drawing.mode === "boxes"}
      <RegionBox
        color={drawing.active.region.readonly
          ? regionColor(drawing.active.region, config.regionColorMap, "red")
          : "red"}
        box={drawing.active.region}
        candidate={drawing.active.editable ? cursor : undefined}
      />
    {:else if drawing.mode === "masks"}
      <RegionMask
        color={drawing.active.region.readonly
          ? regionColor(drawing.active.region, config.regionColorMap, "red")
          : "red"}
        bitmap={drawing.active.region.map}
      />
    {/if}
  </div>
  {#if drawing.mode === "masks" && cursor}
    <RegionCursor radius={drawing.radius} x={cursor.x} y={cursor.y} />
  {/if}
  {#if !image}
    <canvas style="display: none" bind:this={canvas} />
  {/if}
</div>

<style>
  .region-list {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
  }

  :global(.region) {
    position: absolute;
    overflow: visible;
    z-index: 1;
  }

  :global(.region rect) {
    stroke-width: calc(2px / var(--media-viewer-scale, 1));
  }

  :global(.region text) {
    font-size: calc(10pt / var(--media-viewer-scale, 1));
    transform: translate(
      calc(10px / var(--media-viewer-scale, 1)),
      calc(10px / var(--media-viewer-scale, 1))
    );
  }

  .region-list :global(.region),
  :global(.media-viewer.dragging) .region-list {
    pointer-events: none;
  }

  :global(.media-viewer:not(.dragging)) .region-list.boxes-mode,
  :global(.media-viewer:not(.dragging)) .region-list.polygons-mode {
    cursor: crosshair;
  }

  :global(.media-viewer:not(.dragging)) .region-list.masks-mode {
    cursor: none;
  }

  :global(.media-viewer:not(.dragging))
    .region-list.boxes-mode:not(.is-drawing)
    .inactive
    :global(.box),
  :global(.media-viewer:not(.dragging))
    .region-list.polygons-mode:not(.is-drawing)
    .inactive
    :global(.polygon) {
    pointer-events: auto;
  }
</style>
