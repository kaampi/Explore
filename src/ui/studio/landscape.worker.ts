import type { TileJob } from "./landscapeTiles";
import { terrainRenderer } from "./terrain.mjs";

const render = terrainRenderer((width, height) => new OffscreenCanvas(width, height));
self.onmessage = ({ data }: MessageEvent<TileJob>) => {
  const tile = render(data).transferToImageBitmap();
  self.postMessage(tile, { transfer: [tile] });
};
