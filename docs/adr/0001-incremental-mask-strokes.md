# Update fine-resolution masks incrementally during a stroke

Continuous painting and erasing use one working bitmap per stroke because copying the full bitmap on every pointer move makes fine masks expensive to edit. The undo snapshot retains the pre-stroke bitmap, and the main view and minimap reuse their canvases across strokes when they already display the pre-stroke bitmap, repainting only the brush areas on each animation frame. This keeps the full mask resolution and one-step undo while leaving click-to-flood performance outside the stroke latency target.

Large overlays use small canvas tiles in both views. Updating a single very tall canvas still caused browser rasterization stalls at native zoom, even with partial brush updates. Tiles are allocated only where there is paint so sparse masks keep their full resolution without requiring a full-sized canvas.
