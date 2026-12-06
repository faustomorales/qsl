import type { ReferenceGrid, TileViewport, WebMercatorSource } from "./types.js";

const halfWorld = 20037508.342789244;

export const identityTransform = [[1, 0, 0], [0, 1, 0]];

export function visibleTiles(
  source: WebMercatorSource,
  grid: ReferenceGrid,
  viewport: TileViewport | undefined,
  transform: number[][],
) {
  if (!viewport || viewport.max.x <= viewport.min.x || viewport.max.y <= viewport.min.y)
    return { tiles: [], tooMany: false };

  const [[a, b, e], [c, d, f]] = transform;
  const determinant = a * d - b * c;
  if (!Number.isFinite(determinant) || determinant === 0)
    return { tiles: [], tooMany: false };

  const [west, south, east, north] = grid.bounds;
  const metersX = (east - west) / grid.width;
  const metersY = (north - south) / grid.height;
  const corners = [viewport.min.x, viewport.max.x].flatMap(x =>
    [viewport.min.y, viewport.max.y].map(y => ({
      x: ((d * (x - e) - b * (y - f)) / determinant) * metersX + west + halfWorld,
      y: ((a * (y - f) - c * (x - e)) / determinant) * metersY + halfWorld - north,
    }))
  );
  const world = 2 * halfWorld;
  const density = viewport.scale * Math.max(
    Math.hypot(a, c) / metersX,
    Math.hypot(b, d) / metersY,
  );
  if (!Number.isFinite(density)) return { tiles: [], tooMany: false };
  let z = Math.max(
    source.minZoom,
    Math.min(source.maxZoom, Math.round(Math.log2(world * density / source.tileSize))),
  );

  function tileRange(level: number) {
    const count = 2 ** level;
    const span = world / count;
    return {
      span,
      x0: Math.max(0, Math.floor(Math.min(...corners.map(p => p.x)) / span)),
      y0: Math.max(0, Math.floor(Math.min(...corners.map(p => p.y)) / span)),
      x1: Math.min(count, Math.ceil(Math.max(...corners.map(p => p.x)) / span)),
      y1: Math.min(count, Math.ceil(Math.max(...corners.map(p => p.y)) / span)),
    };
  }

  let range = tileRange(z);
  const tileCount = () => Math.max(0, range.x1 - range.x0) * Math.max(0, range.y1 - range.y0);
  // A minimum zoom much finer than the viewport can otherwise flood the server.
  while (tileCount() > 128 && z > source.minZoom) range = tileRange(--z);
  if (tileCount() > 128) return { tiles: [], tooMany: true };
  if (!tileCount()) return { tiles: [], tooMany: false };

  const tiles = [];
  for (let y = range.y0; y < range.y1; y++) {
    // Keep placement in XYZ coordinates and flip only the requested row.
    const requestedY = source.scheme === "tms" ? 2 ** z - 1 - y : y;
    for (let x = range.x0; x < range.x1; x++) {
      const indices: Record<string, number> = { "{z}": z, "{x}": x, "{y}": requestedY };
      tiles.push({
        url: source.url.replace(/\{[zxy]\}/g, (token) => String(indices[token])),
        left: (x * range.span - halfWorld - west) / metersX,
        top: (y * range.span - halfWorld + north) / metersY,
        width: range.span / metersX,
        height: range.span / metersY,
      });
    }
  }
  return { tiles, tooMany: false };
}
