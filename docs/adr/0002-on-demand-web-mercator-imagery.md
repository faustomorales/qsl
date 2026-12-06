# Load Web Mercator tiles on demand over a fixed reference grid

Image and image-stack labelers will load raster XYZ tiles on demand so users can label large areas without assembling a full-resolution image before viewing it. Each tiled item declares fixed Web Mercator bounds and a reference resolution so saved regions stay in place across viewing zoom levels and layer switches. Mixed stacks can include ordinary images and tiled layers, each using the existing stack transform model to align the whole layer to the reference grid.

## Consequences

- Each tileset declares its tile size and available zoom range. The viewer can request public HTTP tiles directly. For private S3 imagery, the standalone app will serve tiles by configured source ID and XYZ coordinates, resolving the S3 object and using AWS credentials in Python.
- Missing imagery appears blank. Credential and network failures show a layer error with a retry option. Regions and in-progress edits stay on the reference grid in either case.
- Flood fill is unavailable on tiled layers in the first version. It would require sampling imagery across tile boundaries at a defined resolution.
