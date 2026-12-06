# QSL: Quick and Simple Labeler

![QSL Screenshot](https://raw.githubusercontent.com/faustomorales/qsl/main/docs/screenshot.png)

QSL is a simple, open-source media labeling tool that you can use as a Jupyter widget. More information available at [https://qsl.robinbay.com](https://qsl.robinbay.com). It supports:

- Bounding box, polygon, and segmentation mask labeling for images and videos (with support for video segments).
- Point and range-based time-series labeling.
- Automatic keyboard shortcuts for labels.
- Loading images stored locally, on the web, or in cloud storage (currently only AWS S3).
- Pre-loading images in a queue to speed up labeling.

Please note that that QSL is still under development and there are likely to be major bugs, breaking changes, etc. Bug reports and contributions are welcome!

Get started by installing using `pip install qsl`. Label a folder of images and save the labels to JSON using the standalone interface using `qsl label labels.json images/*.jpg`. Check out the [Colab Notebook](https://colab.research.google.com/drive/1FUFt3fDs7BYpGI1E2z44L-zSRdoDtF8O?usp=sharing) for an example of how to use the Jupyter Widget.

## Examples

Each example below demonstrates different ways to label media using the tool. At the top of each are the arguments used to produce the example.

- To use the example with the Jupyter Widget, use `qsl.MediaLabeler(**params)`
- To use the example with the command-line application, use `open("project.json", "w").write(json.dumps(params))` and then run `qsl label project.json`.

### Images

```python
import qsl

params = dict(
    config={
        "image": [
            {"name": "Location", "multiple": False, "options": [{"name": "Indoor"}, {"name": "Outdoor"}]},
            {"name": "Flags", "multiple": True, "freeform": True},
            {"name": "Type", "multiple": False, "options": [{"name": "Cat"}, {"name": "Dog"}]},
        ],
        "regions": [
            {"name": "Type", "multiple": False, "options": [{"name": "Eye"}, {"name": "Nose"}]}
        ]
    },
    items=[
        {"target": "https://picsum.photos/id/1025/500/500", "defaults": {"image": {"Type": ["Dog"]}}},
    ],
)
qsl.MediaLabeler(**params)
```

![image labeling demo](https://github.com/faustomorales/qsl/releases/download/example-files/images.gif)

### Videos

```python
import qsl

params = dict(
    config={
        "image": [
            {"name": "Location", "multiple": False, "options": [{"name": "Indoor"}, {"name": "Outdoor"}]},
            {"name": "Flags", "multiple": True, "freeform": True},
        ],
        "regions": [
            {"name": "Type", "multiple": False, "options": [{"name": "Eye"}, {"name": "Nose"}]}
        ]
    },
    items=[
        {
            "target": "http://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
            "type": "video",
        }
    ],
)
qsl.MediaLabeler(**params)
```

![video labeling demo](https://github.com/faustomorales/qsl/releases/download/example-files/videos.gif)

### Image Batches

```python
import qsl

params = dict(
    config={
        "image": [
            {"name": "Type", "multiple": False, "options": [{"name": "Cat"}, {"name": "Dog"}]},
            {"name": "Location", "multiple": False, "options": [{"name": "Indoor"}, {"name": "Outdoor"}]},
            {"name": "Flags", "multiple": True, "freeform": True},
        ],
        "regions": [
            {"name": "Type", "multiple": False, "options": [{"name": "Eye"}, {"name": "Nose"}]}
        ]
    },
    items=[
        {"target": "https://picsum.photos/id/1025/500/500", "defaults": {"image": {"Type": ["Dog"]}}},
        {"target": "https://picsum.photos/id/1062/500/500", "metadata": {"source": "picsum"}},
        {"target": "https://picsum.photos/id/1074/500/500"},
        {"target": "https://picsum.photos/id/219/500/500"},
        {"target": "https://picsum.photos/id/215/500/500"},
        {"target": "https://picsum.photos/id/216/500/500"},
        {"target": "https://picsum.photos/id/217/500/500"},
        {"target": "https://picsum.photos/id/218/500/500"},
    ],
    batchSize=2
)
qsl.MediaLabeler(**params)
```

![image batch labeling demo](https://github.com/faustomorales/qsl/releases/download/example-files/image-batches.gif)

### Time Series

```python
import qsl
import numpy as np

x = np.linspace(0, 2 * np.pi, 100)
params = dict(
    config={
        "image": [
            {"name": "Peaks", "multiple": True},
            {"name": "A or B", "freeform": True},
        ]
    },
    items=[
        {
            "target": {
                "plots": [
                    {
                        "x": {"name": "time", "values": x},
                        "y": {
                            "lines": [
                                {
                                    "name": "value",
                                    "values": np.sin(x),
                                    "color": "green",
                                    "dot": {"labelKey": "Peaks"},
                                }
                            ]
                        },
                        "areas": [
                            {
                                "x1": 0,
                                "x2": np.pi,
                                "label": "a",
                                "labelKey": "A or B",
                                "labelVal": "a",
                            },
                            {
                                "x1": np.pi,
                                "x2": 2 * np.pi,
                                "label": "b",
                                "labelKey": "A or B",
                                "labelVal": "b",
                            },
                        ],
                    }
                ],
            },
            "type": "time-series",
        }
    ],
)
qsl.MediaLabeler(**params)
```

![time series labeling demo](https://github.com/faustomorales/qsl/releases/download/example-files/time-series.gif)

### Stacked Image

To enable **Edit alignment** for a layer, give it a nonempty string `id` that
is unique within the stack. Select the layer, enter alignment mode, and drag the
image against the fixed regions. **Done** adds the change to the label draft,
and **Save** persists it. **Reset alignment** restores the supplied alignment
when confirmed with **Done**.

Saved offsets are measured in stack pixels. For example,
`"alignmentCorrections": {"image3.45ccw.jpg": {"dx": 12, "dy": -4}}` moves the layer
right 12 pixels and up 4 pixels. Keep layer IDs stable when changing display
names or layer order.

```python
params = dict(
    items=[
        {
            "type": "image-stack",
            "target": {
                "images": [
                    {
                        "name": image["name"],
                        "id": image["name"],
                        "shortcut": str(index + 1),
                        "target": image["filepath"],
                        "transform": cv2.getRotationMatrix2D(
                            center=(0, 0), angle=image["angle"], scale=1
                        ),
                    }
                    for index, image in enumerate(qsl.testing.files.ROTATED_TEST_IMAGES)
                ]
            },
        }
    ],
    config={
        "image": [
            {
                "name": "Type",
                "multiple": False,
                "options": [{"name": "Cat"}, {"name": "Dog"}],
            },
            {
                "name": "Location",
                "multiple": False,
                "options": [{"name": "Indoor"}, {"name": "Outdoor"}],
            },
            {"name": "Flags", "multiple": True, "freeform": True},
        ],
        "regions": [
            {
                "name": "Type",
                "multiple": False,
                "options": [{"name": "Eye"}, {"name": "Nose"}],
            }
        ],
    },
)
qsl.MediaLabeler(**params)
```

Each image in a stack can optionally specify a single-character `shortcut` to
select that image while the widget is focused. The shortcut appears next to the
image name. Choose distinct shortcuts that do not conflict with label shortcuts;
label shortcuts may also be assigned automatically. Shortcuts are inactive while
typing in a text field. You can switch images while drawing a region and continue
the same draft on the new image. Flood fill samples the currently selected image.

## API

### Jupyter Widget

`qsl.MediaLabeler` accepts the following arguments:

- `config` [required]: The configuration to use for labeling. It has the following properties.
  - `layout` (optional) fixes the image and stacked-image labeling layout to `"horizontal"` or `"vertical"`. Omit it to switch automatically based on image orientation.
  - `image` [required]: The labeling configuration at the image-level for images, the frame-level for vidos, and the time-series level of time series targets. It is a list of objects, each of which have the following properties:
    - `name` [required]: The name for the label entry.
    - `displayName`: The displayed name for the label entry in the UI. Defaults to the same value as `name`.
    - `multiple`: Whether the user can supply multiple labels for this label entry. Defaults to `false`.
    - `freeform`: Whether the user can write in their own labels for this entry. Defaults to `false`.
    - `required`: Whether the user is required to provide a label for this entry.
    - `options`: A list of options that the user can select from -- each option has the following properties.
      - `name` [required]: The name for the option.
      - `displayName`: The displayed name for the option. Defaults to the same value as `name`.
      - `shortcut`: A single-character that will be used as a keyboard shortcut for this option. If not set, `qsl` will try to generate one on-the-fly.
  - `regions` [required]: The labeling configuration at the region-level for images and video frames. It has no effect of `time-series` targets. It is a list of objects with the same structure as that of the `image` key.
  - `regionColorMap` (optional) assigns display colors to masks, polygons, and boxes by region label. For example, `{"labelKey": "condition", "default": "#64748b", "mapping": {"healthy": "#16a34a", "damaged": "#dc2626"}}`.
    - `labelKey` is the region label's `name`. Mapping keys are stored label values, such as option names. When a region has several values, the first mapped value in stored order wins. Missing and unmatched values use `default`.
    - Each mapped value and the default is a CSS color. It tints masks and colors the outlines and label text of polygons and boxes. Active editable regions use red. An explicit readonly polygon `style` takes precedence for the colors it specifies.
- `items` [required]: A list of items to label, each of which have the following properties.
  - `jsonpath`: The location in which to save labels. If neither this property nor the top-level `jsonpath` parameters are set, you must get the labels from `labeler.items`.
  - `type` [optional, default=`image`]: The type of the labeling target. Options include `image`, `image-stack`, `video`, and `time-series`.
  - `metadata`: Arbitrary metadata about the target that will be shown alongside the media and in the media index. Provided as an object of string keys and values (non-string values are not supported).
  - `target` [optional]: The content to actually label. The permitted types depend on the `type` of the target.
    - If `type` is `video`, `target` can be:
      - A string filepath to a video.
      - A string URL to a video (e.g., `https://example.com/my-video.mp4`)
      - A string URL to an S3 resource (e.g., `s3://my-bucket/my-video.mp4`)
      - A string representing a base64-encoded file (e.g., `data:image/png;charset=utf-8;base64,...`)
    - If `type` is `image`, `target` can be any of the image types (filepath, URL, base64-encoded file). In addition it can also be:
      - A `numpy` array with shape `(height, width, 3)`. The final axis should be color in BGR order (i.e., OpenCV order).
      - A [Web Mercator tile source](#web-mercator-tile-sources).
    - An `image-stack` can include ordinary images and [Web Mercator tile sources](#web-mercator-tile-sources).
    - If `type` is `time-series`, the only permitted type is an object with the following keys:
      - `plots` [required]: A list of objects representing plots, each of which has the following properties:
        - `x` [required]: An object with properties:
          - `name` [required]: The name used for the x-axis.
          - `values` [required]: An array of numerical values.
        - `y` [required]: An object with properties:
          - `lines` [required]: An array of objects, each with properties:
            - `name` [required]: The name for this line, used for drawing a legend.
            - `values` [required]: An array of numerical values for this line. It must be the same length as `x.values`.
            - `color` [optional]: A string representing a color for the line. Defaults to `blue`.
            - `dot` [optional]: An object with the following properties, used to configure what happens when a user clicks on a data point.
              - `labelKey` [required]: The image-level label to which clicked values should be applied. If a user clicks a data point, the x-coordinate for the clicked dot will be set as the label in `labelKey`. If that label has `"multiple": True`, then it is appended to a list of values. If it is `"multiple": False`, then the clicked dot x-coordinate will replace the value in `labelKey`.
        - `areas` [optional]: A list of clickable areas to draw onto the plot, each of which should have the following properties:
          - `x1` [required]: The starting x-coordinate for the area.
          - `x2` [required]: The ending x-coordinate for the area.
          - `labelKey` [required]: The label entry to which this area will write when the user clicks on it.
          - `labelVal` [required]: The value to which the label entry will be assigned when the user clicks on it.
          - `label` [required]: The text label that will appear on the area.
  - `labels`: Labels for the target. When the user labels the item in the interface, this property will be modified.
    - For images, it has the following properties:
      - `image`: Image-level labels for the image of the form `{[name]: [...labels]}` where `name` corresponds to the `name` of the corresponding entry in the `config.image` array.
      - `polygons`: Polygon labels for the image of the form:
        - `points` [required]: A list of `{x: float, y: float}` values. `x` and `y` represent percentage of width and height, respectively.
        - `labels`: An object of the same form as the `image` key above.
        - `readonly` [optional]: Set to `true` to lock the polygon's points and labels against edits in the labeling interface.
        - `style` [optional]: Inline CSS declarations for a readonly polygon's SVG group, for example `"color: gold; stroke-width: 2px; stroke-dasharray: 6 3;"`. Use `color` for both the outline and label text, or `stroke` to set the outline color independently. The browser interprets the CSS directly. The style also applies while the polygon is selected.
      - `boxes`: Rectilinear bounding box labels for the image of the form:
        - `pt1` [required]: The top-left point as an `{x: float, y: float}` object.
        - `pt2` [required]: The bottom-right point. Same format as `pt1`.
        - `labels`: An object of the same form as the `image` key above.
      - `masks`: Segmentation masks of the form:
        - `dimensions` [required]: The dimensions of the segmentation mask as a `width: int, height: int` object.
        - `counts` [required]: A COCO-style run-length-encoded mask.
    - For videos, it is an array of objects representing frame labels. Each object has the form:
      - `timestamp` [required]: The timestamp in the video for the labeled frame.
      - `end`: The end timstamp, for cases where the user is labeling a range of frames. They can do this by alt-clicking on the playbar to select an end frame.
      - `labels`: Same as the image `labels` property, but for the timestamped frame (i.e., an object with `image`, `polygons`, `boxes`, and `masks`).
  - `defaults`: The default labels that will appear with given item. Useful for cases where you want to present a default case to the user that they can simply accept and move on. Has the same structure as `defaults`.
- `allowConfigChange`: Whether allow the user to change the labeling configuration from within the interface. Defaults to true.
- `maxCanvasSize`: The maximum size for drawing segmentation maps. Defaults to 512. Images larger than this size will be downsampled for segmentation map purposes.
- `maxViewHeight`: The maximum view size for the UI. Defaults to 512. You will be able to pan/zoom around larger images.
- `mode`: The style in which to present the UI. Choose between "light" or "dark". Defaults to "light".
- `batchSize`: For images, the maximum number of images to show for labeling simultaneously. Any value greater than 1 is incompatible with any configuration that includes `regions`. Videos and time series will still be labeled one at a time.
- `jsonpath`: The location in which to save labels and configuration for this labeler. If neither this property nor the top-level `jsonpath` parameters are set, you must get the labels from `labeler.items`. Note that if the file at this path conflicts with any of the settings provided as arguments, the settings in the file will be used instead.

### Command Line Application

You can launch the same labeling interface from the command line using `qsl label <project-json-file> <...files>`. If the project file does not exist, it will be created. The files you provide will be added. If the project file already exists, files that aren't already on the list will be added. You can edit the project file to modify the settings that cannot be changed from within the UI (i.e., `allowConfigChange`, `maxCanvasSize`, `maxViewHeight`, `mode`, and `batchSize`).


## Web Mercator tile sources

Use a raster XYZ or TMS URL template to fetch tiles as the user pans or zooms. Set `scheme` to `"tms"` for tiles with rows numbered from the south. The default is `"xyz"`, with rows numbered from the north. Each item declares a `referenceGrid` with EPSG:3857 bounds in meters, ordered west, south, east, north, and a width and height in reference pixels. The reference grid sets the extent and dimensions of saved regions for either scheme.

```python
tiles = {
    "type": "web-mercator",
    "url": "https://imagery.example.com/{z}/{x}/{y}.png",
    "scheme": "xyz",
    "tileSize": 256,
    "minZoom": 0,
    "maxZoom": 19,
}
grid = {
    "bounds": [-8238000, 4969000, -8236000, 4971000],
    "width": 1024,
    "height": 1024,
}
image = {"type": "image", "target": {**tiles, "referenceGrid": grid}}
stack = {
    "type": "image-stack",
    "target": {
        "referenceGrid": grid,
        "images": [
            {"name": "Basemap", "target": tiles},
            {
                "name": "Survey image",
                "target": "survey.png",
                "transform": [[1, 0, 12], [0, 1, -8]],
            },
        ],
    },
}
```

Stack transforms map layer pixels into grid pixels and default to identity. For tiled layers, the untransformed image uses the grid's northwest corner as its origin. A tiled layer can also supply a transform to correct its alignment. Tiled items open individually when ordinary image batching is enabled.

Each stack layer can declare its own scheme. For example, a private TMS layer can use `{"url": "s3://my-bucket/tiles/{z}/{x}/{y}.png", "scheme": "tms"}` alongside its other tile-source fields. Open a saved project with `qsl label review.json`. If your launcher already flips TMS rows, remove that adapter when using the `scheme` field.

Both the standalone app and Jupyter widget can load browser-accessible HTTP(S) tiles. Tile servers on a different origin must allow cross-origin requests. For private tiles in the standalone app, install the S3 dependencies (`boto3` and `botocore`), configure AWS credentials for the Python process, and use a template such as `s3://my-bucket/tiles/{z}/{x}/{y}.png`. QSL serves those tiles through its local app. A 404 appears as blank imagery. Other request failures can be retried from the viewer. Flood fill is available on ordinary image layers.

## Development
Run `mise install` to install the development tools, including Rust with its WebAssembly target. If mise is not activated in your shell, prefix the commands below with `mise exec --`.

1. Create a local development environment using `make init`
2. Run widget development with live re-building using `make develop`
3. Run a Jupyter Lab instance using `make lab`. Changes to the JavaScript/TypeScript require a full refresh to take effect.
