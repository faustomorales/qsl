import type { MaskBrushArea } from "./masking.js";
import type { Bitmap } from "./types.js";

export function createMaskCanvas(
  container: HTMLElement,
  bitmap: Bitmap,
  color: string,
  blank: boolean,
) {
  const { width, height } = bitmap.dimensions();
  // Keep the browser's raster surfaces small even when the bitmap is very tall.
  const tileSize = Math.max(width, height) <= 1024 ? 1024 : 512;
  const columns = Math.ceil(width / tileSize);
  const tiles = new Map<number, CanvasRenderingContext2D>();
  container.replaceChildren();
  container.style.color = color;
  const tint = getComputedStyle(container).color;
  const opacity = 127 / 255;

  function getTile(x: number, y: number, create: boolean) {
    const key = (y / tileSize) * columns + x / tileSize;
    const existing = tiles.get(key);
    if (existing || !create) return existing;

    const canvas = document.createElement("canvas");
    canvas.width = Math.min(tileSize, width - x);
    canvas.height = Math.min(tileSize, height - y);
    canvas.style.position = "absolute";
    canvas.style.imageRendering = "pixelated";
    canvas.style.left = `${100 * x / width}%`;
    canvas.style.top = `${100 * y / height}%`;
    canvas.style.width = `${100 * canvas.width / width}%`;
    canvas.style.height = `${100 * canvas.height / height}%`;
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    context.fillStyle = tint;
    context.globalAlpha = opacity;
    tiles.set(key, context);
    container.appendChild(canvas);
    return context;
  }

  if (!blank) {
    const values = bitmap.contents();
    // Sample the browser's color conversion once for the packed pixel writes.
    const sample = document.createElement("canvas");
    sample.width = 1;
    sample.height = 1;
    const context = sample.getContext("2d");
    if (!context) throw new Error("Unable to create a mask canvas context");
    context.fillStyle = tint;
    context.globalAlpha = opacity;
    context.fillRect(0, 0, 1, 1);
    const foreground = new Uint32Array(context.getImageData(0, 0, 1, 1).data.buffer)[0];
    for (let y = 0; y < height; y += tileSize) {
      const tileHeight = Math.min(tileSize, height - y);
      for (let x = 0; x < width; x += tileSize) {
        const tileWidth = Math.min(tileSize, width - x);
        let pixels: ImageData | undefined;
        let rgba: Uint32Array | undefined;
        for (let row = 0; row < tileHeight; row++) {
          const offset = (y + row) * width + x;
          for (let column = 0; column < tileWidth; column++) {
            if (values[offset + column] !== 255) continue;
            if (!rgba) {
              pixels = new ImageData(tileWidth, tileHeight);
              rgba = new Uint32Array(pixels.data.buffer);
            }
            rgba[row * tileWidth + column] = foreground;
          }
        }
        if (pixels) getTile(x, y, true)?.putImageData(pixels, 0, 0);
      }
    }
  }

  return (areas: MaskBrushArea[], erase: boolean) => {
    for (const area of areas) {
      const right = area.x + area.width;
      const bottom = area.y + area.height;
      for (let y = Math.floor(area.y / tileSize) * tileSize; y < bottom; y += tileSize) {
        const top = Math.max(0, area.y - y);
        const height = Math.min(tileSize, bottom - y) - top;
        for (let x = Math.floor(area.x / tileSize) * tileSize; x < right; x += tileSize) {
          const context = getTile(x, y, !erase);
          if (!context) continue;
          const left = Math.max(0, area.x - x);
          const width = Math.min(tileSize, right - x) - left;
          // Clearing keeps overlapping brush dabs at the same opacity.
          context.clearRect(left, top, width, height);
          if (!erase) context.fillRect(left, top, width, height);
        }
      }
    }
  };
}
