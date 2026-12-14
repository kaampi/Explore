import type { TileJob } from "./landscapeTiles";

export function terrainRenderer<T extends HTMLCanvasElement | OffscreenCanvas>(
  create: (width: number, height: number) => T,
): (job: TileJob) => T;
