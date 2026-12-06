# QSL labeling

QSL supports labeling images and video frames with regions.

## Language

**Image stack**:
A set of images aligned in a shared coordinate system. Regions belong to the stack and can be viewed over any of its images.

**Layer transform**:
The mapping from a layer's own coordinates into the shared coordinate system of an **Image stack**. It can account for alignment differences between layers that cover the same area.

**Reference grid**:
The fixed extent and resolution that define where regions belong on a tiled image or **Image stack**. The grid is shared across layers and viewing zoom levels.

**Alignment correction**:
A user-defined offset that shifts an image layer in the shared coordinates of its **Image stack**, relative to where its supplied **Layer transform** places it.

**Readonly polygon**:
A polygon whose points and labels are locked against edits in the labeling interface. The person supplying the polygon can specify its appearance individually.

**Polygon lasso**:
A drawing gesture that traces part or all of a polygon boundary along the cursor path. The traced points become part of the polygon draft, which the labeler can close manually.

**Mask stroke**:
A continuous brush mark on a mask that appears as the labeler paints and can be undone as a single edit.

**Region color map**:
A task-wide rule that assigns display colors from the values of a chosen region label, with a fallback color when no value matches.
