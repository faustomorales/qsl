# Store image stack alignment corrections by layer ID

An image stack declares the transforms that place its layers in shared stack
coordinates. Users sometimes need to refine that alignment while labeling.
Saving over the supplied transform would mix user edits into the target
definition and could change the target identity used by project merges.

Save translation offsets in `labels.alignmentCorrections`, keyed by a
nonempty, unique layer ID. An explicit ID survives display-name and order
changes on the same stack item. Layers without a unique ID display their
supplied alignment and have alignment editing disabled.

Apply each offset after the supplied transform so that it moves the layer along
the stack axes. The reference grid, or the bounds calculated from the supplied
transforms for an ordinary stack, defines where regions belong throughout
editing and after save. Shifted imagery can be clipped at those bounds.
