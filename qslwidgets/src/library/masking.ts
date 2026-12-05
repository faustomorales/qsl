import type {
  ImageData,
  Point,
  Dimensions,
  Bitmap,
  RLEMap,
  MaskLabel,
  StackContentLayer,
} from "./types";

// @ts-ignore
import { Image, Mask } from "../../wasmtools/Cargo.toml"

const matchedValue = 255;

export interface MaskBrushArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

type MaskEditListener = (areas: MaskBrushArea[], erase: boolean) => void;
const maskEditListeners = new WeakMap<Bitmap, Set<MaskEditListener>>();
const initialMaskEdits = new WeakMap<Bitmap, {
  previous: Bitmap | undefined;
  areas: MaskBrushArea[];
  erase: boolean;
}>();

export function beginMaskEdit(
  bitmap: Bitmap,
  previous: Bitmap | undefined,
  areas: MaskBrushArea[],
  erase: boolean,
) {
  initialMaskEdits.set(bitmap, { previous, areas, erase });
  return () => initialMaskEdits.delete(bitmap);
}

export function getInitialMaskEdit(bitmap: Bitmap) {
  return initialMaskEdits.get(bitmap);
}

export function subscribeToMaskEdits(bitmap: Bitmap, listener: MaskEditListener) {
  let listeners = maskEditListeners.get(bitmap);
  if (!listeners) {
    listeners = new Set();
    maskEditListeners.set(bitmap, listeners);
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyMaskEdit(bitmap: Bitmap, areas: MaskBrushArea[], erase: boolean) {
  const initial = initialMaskEdits.get(bitmap);
  if (initial) initial.areas = initial.areas.concat(areas);
  maskEditListeners.get(bitmap)?.forEach((listener) => listener(areas, erase));
}

// Taken from https://stackoverflow.com/a/53187807
const findLastIndex = <T>(
  array: Array<T>,
  predicate: (value: T, index: number, obj: T[]) => boolean
): number => {
  let l = array.length;
  while (l--) {
    if (predicate(array[l], l, array)) return l;
  }
  return -1;
};

const getNaturalDimensions = (
  media: HTMLImageElement | HTMLVideoElement
): Dimensions => {
  return {
    width:
      media.nodeName === "VIDEO"
        ? (media as HTMLVideoElement).videoWidth
        : (media as HTMLImageElement).naturalWidth,
    height:
      media.nodeName === "VIDEO"
        ? (media as HTMLVideoElement).videoHeight
        : (media as HTMLImageElement).naturalHeight,
  };
};

const getMaskDimensions = (base: Dimensions, maxSize: number): Dimensions => {
  const scale = maxSize / Math.max(base.width, base.height);
  return {
    width: Math.round(scale * base.width),
    height: Math.round(scale * base.height),
  };
};

const img2hsv = (
  img: HTMLImageElement | HTMLVideoElement,
  canvas: HTMLCanvasElement,
  maxSize: number,
  transform?: { size: Dimensions; layer: StackContentLayer }
): ImageData => {
  const context = canvas.getContext("2d");
  const natural = getNaturalDimensions(img);
  const baseCanvasSize = transform ? transform.size : natural;
  if (!context) {
    throw Error("Failed to get a drawing context.");
  }
  const scale = maxSize / Math.max(baseCanvasSize.width, baseCanvasSize.height);
  const dimensions = getMaskDimensions(baseCanvasSize, maxSize);
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  context.filter = getComputedStyle(img).filter;
  if (transform) {
    context.transform(
      transform.layer.transform[0][0],
      transform.layer.transform[1][0],
      transform.layer.transform[0][1],
      transform.layer.transform[1][1],
      transform.layer.transform[0][2],
      transform.layer.transform[1][2]
    );
  }
  context.drawImage(
    img,
    0,
    0,
    natural.width,
    natural.height,
    0,
    0,
    Math.round(scale * natural.width),
    Math.round(scale * natural.height)
  );
  let data: Uint8ClampedArray | undefined;
  try {
    data = context.getImageData(0, 0, canvas.width, canvas.height).data;
  } catch (e) {
    console.error(`Failed to load image, likely due to CORS issues: ${e}.`);
    data = undefined;
  }
  return new Image(data, canvas.width, canvas.height);
};

const rle2bmp = (rlemap: RLEMap): Bitmap => {
  return new Mask(
    new Uint8ClampedArray(
      rlemap.counts
        .map((length, index) =>
          Array.from(Array(length).keys()).map(() =>
            index % 2 === 0 ? matchedValue : 0
          )
        )
        .flat()
    ),
    rlemap.dimensions.width,
    rlemap.dimensions.height
  );
};

const bmp2rle = (bitmap: Bitmap): RLEMap => {
  return {
    counts: bitmap.contents().reduce(
      (memo, value) => {
        if (((memo.length - 1) % 2 == 0) == (value == matchedValue)) {
          memo[memo.length - 1] += 1;
        } else {
          memo.push(1);
        }
        return memo;
      },
      [0]
    ),
    dimensions: bitmap.dimensions(),
  };
};

const findMaskByPoint = (point: Point, masks: MaskLabel<Bitmap>[]): number => {
  return findLastIndex(
    masks,
    (mask) => mask.map.get(point.x, point.y) === matchedValue
  );
};

export {
  Image,
  Mask,
  img2hsv,
  findMaskByPoint,
  bmp2rle,
  rle2bmp,
  getMaskDimensions,
  getNaturalDimensions,
};
