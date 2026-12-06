import assert from "node:assert/strict";
import { test } from "node:test";
import { identityTransform, visibleTiles } from "./tiles.ts";
import type { ReferenceGrid, TileViewport, WebMercatorSource } from "./types.js";

const limit = 20037508.342789244;
const grid: ReferenceGrid = {
  bounds: [-limit, -limit, limit, limit],
  width: 2048,
  height: 2048,
};
const source: WebMercatorSource = {
  type: "web-mercator",
  url: "https://example.test/{z}/{x}/{y}.png",
  tileSize: 256,
  minZoom: 0,
  maxZoom: 10,
};

test("omitting scheme uses XYZ, and TMS flips only the requested row", () => {
  const viewport: TileViewport = {
    min: { x: 300, y: 550 },
    max: { x: 400, y: 650 },
    scale: 1,
  };
  const xyz = visibleTiles(source, grid, viewport, identityTransform).tiles;
  assert.deepEqual(visibleTiles({ ...source, scheme: "xyz" }, grid, viewport, identityTransform).tiles, xyz);
  assert.deepEqual(xyz.map(({ url }) => url), ["https://example.test/3/1/2.png"]);

  const tms = visibleTiles({ ...source, scheme: "tms" }, grid, viewport, identityTransform).tiles;
  assert.deepEqual(tms, xyz.map(tile => ({ ...tile, url: "https://example.test/3/1/5.png" })));
  assert.ok(Math.abs(tms[0].top - 512) < 1e-8);
});

test("mixed XYZ and TMS layers use the same placement after pan, zoom, and alignment", () => {
  const transform = [[1, 0, 64], [0, 1, -32]];
  const tmsSource: WebMercatorSource = { ...source, scheme: "tms", url: "/qsl-tiles/opaque/{z}/{x}/{y}" };
  const viewport: TileViewport = {
    min: { x: 349, y: 543 },
    max: { x: 409, y: 608 },
    scale: 2,
  };
  const xyz = visibleTiles(source, grid, viewport, transform).tiles;
  const tms = visibleTiles(tmsSource, grid, viewport, transform).tiles;
  assert.deepEqual(xyz.map(({ url }) => url), ["https://example.test/4/2/4.png"]);
  assert.deepEqual(tms, xyz.map(tile => ({ ...tile, url: "/qsl-tiles/opaque/4/2/11" })));
  const [{ left, top, width, height }] = tms;
  assert.ok(Math.abs(left + 64 - 320) < 1e-8);
  assert.ok(Math.abs(top - 32 - 480) < 1e-8);
  assert.ok(Math.abs(width - 128) < 1e-8);
  assert.ok(Math.abs(height - 128) < 1e-8);
});
