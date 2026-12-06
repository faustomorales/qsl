# QSL labeling

QSL supports labeling images and video frames with regions.

## Language

**Image stack**:
A set of images aligned in a shared coordinate system. Regions belong to the stack and can be viewed over any of its images.

**Readonly polygon**:
A polygon whose points and labels are locked against edits in the labeling interface. The person supplying the polygon can specify its appearance individually.

**Polygon lasso**:
A drawing gesture that traces part or all of a polygon boundary along the cursor path. The traced points become part of the polygon draft, which the labeler can close manually.

**Mask stroke**:
A continuous brush mark on a mask that appears as the labeler paints and can be undone as a single edit.

**Region color map**:
A task-wide rule that assigns display colors from the values of a chosen region label, with a fallback color when no value matches.
