import type { Stroke } from "@library/landscape";
import { terrainRenderer } from "./terrain.mjs";

const px = 320;
function compile(item: Stroke) {
  const pad = item.radius + 120;
  const xs = item.points.map(([x]) => x);
  const ys = item.points.map(([, y]) => y);
  const box = [
    Math.min(...xs) - pad,
    Math.min(...ys) - pad,
    Math.max(...xs) + pad,
    Math.max(...ys) + pad,
  ] as const;
  return { ...item, box, gate: "open" };
}

export type TileJob = {
  x: number;
  y: number;
  z: number;
  px: number;
  base: "grass";
  demo: false;
  strokes: ReturnType<typeof compile>[];
};

// The canvas holds the twelve finished tiles. A drag and a zoom reuse the same pixels.
// Keep at most one tile in flight. A newer edit replaces queued work for that tile.
export function landscapeTiles(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d")!;
  const pending = new Map<number, TileJob>();
  const cache = new WeakMap<Stroke, ReturnType<typeof compile>>();
  const previous = new Map<number, TileJob>();
  let worker: Worker | undefined;
  let local: ((job: TileJob) => HTMLCanvasElement) | undefined;
  let active: TileJob | undefined;
  let timer: number | undefined;
  let stopped = false;

  function fallback() {
    worker?.terminate();
    worker = undefined;
    local = terrainRenderer((width, height) => {
      const tile = document.createElement("canvas");
      tile.width = width;
      tile.height = height;
      return tile;
    });
    active = undefined;
    draw();
  }

  function complete(image: HTMLCanvasElement | ImageBitmap) {
    if (!stopped && active) {
      const key = active.y * 1280 + active.x;
      if (pending.get(key) === active) {
        context.drawImage(image, active.x, active.y);
        pending.delete(key);
      }
      active = undefined;
      draw();
    }
    if ("close" in image) image.close();
  }

  function draw() {
    if (stopped || active) return;
    const job = pending.values().next().value;
    if (!job) {
      canvas.dataset.ready = "true";
      return;
    }
    active = job;
    if (worker) worker.postMessage(job);
    else timer = window.setTimeout(() => complete(local!(job)), 0);
  }

  try {
    if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") fallback();
    else {
      worker = new Worker(new URL("./landscape.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }: MessageEvent<ImageBitmap>) => complete(data);
      worker.onerror = (error) => {
        error.preventDefault();
        fallback();
      };
    }
  } catch {
    fallback();
  }

  return {
    paint(strokes: Stroke[]) {
      canvas.dataset.ready = "false";
      const all = strokes.map((item) => {
        const compiled = cache.get(item) ?? compile(item);
        cache.set(item, compiled);
        return compiled;
      });
      for (let y = 0; y < 960; y += px) {
        for (let x = 0; x < 1280; x += px) {
          const key = y * 1280 + x;
          const before = previous.get(key)?.strokes;
          const here = all.filter(({ box }) => {
            const [l, t, r, b] = box;
            return l <= x + px && t <= y + px && r >= x && b >= y;
          });
          if (before?.length === here.length && here.every((item, i) => item === before[i]))
            continue;
          const job: TileJob = { x, y, z: 1, px, base: "grass", demo: false, strokes: here };
          pending.set(key, job);
          previous.set(key, job);
        }
      }
      draw();
    },
    close() {
      stopped = true;
      worker?.terminate();
      window.clearTimeout(timer);
      pending.clear();
    },
  };
}
