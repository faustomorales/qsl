# Update fine-resolution masks incrementally during a stroke

Continuous painting and erasing use one working bitmap per stroke because copying the full bitmap on every pointer move makes fine masks expensive to edit. The undo snapshot retains the pre-stroke bitmap, and the main view and minimap repaint only the brush areas on each animation frame after loading the working bitmap. This keeps the full mask resolution and one-step undo while leaving click-to-flood performance outside the stroke latency target.
