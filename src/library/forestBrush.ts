import type { MapNode } from "./worldMap";
import { curvePoint, shapePath, splitEdge, type ShapePoint, type XY } from "./mapShapes";
import { simplifyRoute } from "./routeSimplify";

const cache = new WeakMap<MapNode, Uint8Array>();

// Rasterise the edited base on the same cell centres as the ordered brush strokes.
// Pairing crossings across all rings preserves cutouts and disconnected islands.
function fillContours(data: Uint8Array, rings: ShapePoint[][]) {
  const rows = Array.from({ length: 150 }, (): number[] => []);
  function edge(a: XY, b: XY) {
    const start = Math.max(0, Math.ceil(Math.min(a.y, b.y) * 150 - 0.5));
    const end = Math.min(150, Math.ceil(Math.max(a.y, b.y) * 150 - 0.5));
    for (let row = start; row < end; row++) {
      const t = ((row + 0.5) / 150 - a.y) / (b.y - a.y);
      rows[row]!.push(200 * (a.x + t * (b.x - a.x)));
    }
  }
  for (const ring of rings) {
    ring.forEach((point, i) => {
      const next = ring[(i + 1) % ring.length]!;
      if (!point.outgoing && !next.incoming) return edge(point, next);
      let prev = point;
      for (let step = 1; step <= 24; step++) {
        const current = curvePoint(point, next, step / 24);
        edge(prev, current);
        prev = current;
      }
    });
  }
  rows.forEach((cuts, y) => {
    cuts.sort((a, b) => a - b);
    const offset = (x: number) => y * 200 + Math.max(0, Math.min(200, Math.ceil(x - 0.5)));
    for (let i = 1; i < cuts.length; i += 2) data.fill(1, offset(cuts[i - 1]!), offset(cuts[i]!));
  });
}
function grid(node: MapNode) {
  const strokes = node.brush ?? [];
  const found = cache.get(node);
  if (found) return found;
  const data = new Uint8Array(200 * 150);
  if (node.brushContours) fillContours(data, node.brushContours);
  for (const s of strokes)
    for (
      let y = Math.max(0, Math.floor((s.y - s.radius) / 4));
      y < Math.min(150, Math.ceil((s.y + s.radius) / 4));
      y++
    )
      for (
        let x = Math.max(0, Math.floor((s.x - s.radius) / 4));
        x < Math.min(200, Math.ceil((s.x + s.radius) / 4));
        x++
      )
        if (Math.hypot(x * 4 + 2 - s.x, y * 4 + 2 - s.y) <= s.radius)
          data[y * 200 + x] = s.erase ? 0 : (s.height ?? 1);
  cache.set(node, data);
  return data;
}
export function brushContains(node: MapNode, x: number, y: number): boolean {
  return (
    x >= 0 &&
    y >= 0 &&
    x < 800 &&
    y < 600 &&
    (grid(node)[Math.floor(y / 4) * 200 + Math.floor(x / 4)] ?? 0) > 0
  );
}
const paths = new WeakMap<MapNode, string>();
export function brushPath(node: MapNode): string {
  if (node.brush && paths.has(node)) return paths.get(node)!;
  let path = "";
  for (let y = 2; y < 600; y += 4) {
    let start = -1;
    for (let x = 2; x <= 802; x += 4) {
      const hit = x < 800 && brushContains(node, x, y);
      if (hit && start < 0) start = x - 2;
      if (!hit && start >= 0) {
        path += `M${start} ${y - 2}h${x - 2 - start}v4H${start}Z `;
        start = -1;
      }
    }
  }
  if (node.brush) paths.set(node, path);
  return path;
}
export function brushBounds(node: MapNode): Partial<MapNode> {
  if (node.brushContours) {
    let left = 200,
      right = 0,
      top = 150,
      bottom = 0;
    grid(node).forEach((value, i) => {
      if (!value) return;
      const x = i % 200,
        y = Math.floor(i / 200);
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    });
    if (left >= right) return {};
    return {
      x: (left + right) / 4,
      y: (top + bottom) / 3,
      width: Math.min(90, (right - left) / 2),
      height: Math.min(90, ((bottom - top) * 2) / 3),
    };
  }
  const s = (node.brush ?? []).filter((s) => !s.erase);
  if (!s.length) return {};
  const left = Math.max(0, Math.min(...s.map((s) => s.x - s.radius))),
    right = Math.min(800, Math.max(...s.map((s) => s.x + s.radius))),
    top = Math.max(0, Math.min(...s.map((s) => s.y - s.radius))),
    bottom = Math.min(600, Math.max(...s.map((s) => s.y + s.radius)));
  return {
    x: (left + right) / 16,
    y: (top + bottom) / 12,
    width: Math.min(90, (right - left) / 8),
    height: Math.min(90, (bottom - top) / 6),
  };
}

export function brushHeight(node: MapNode, x: number, y: number): number {
  return x >= 0 && y >= 0 && x < 800 && y < 600
    ? (grid(node)[Math.floor(y / 4) * 200 + Math.floor(x / 4)] ?? 0)
    : 0;
}
const smoothPaths = new WeakMap<MapNode, string>();
type Point = [number, number];
function traceRings(node: MapNode) {
  const rings: Point[][] = [];
  const links = new Map<string, Point[]>(),
    key = (p: Point) => p.join(",");
  const add = (a: Point, b: Point) => {
    const k = key(a);
    if (!links.has(k)) links.set(k, []);
    links.get(k)!.push(b);
  };
  const data = grid(node),
    at = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < 200 && y < 150 && data[y * 200 + x] ? 1 : 0;
  const table: Record<number, number[][]> = {
    1: [[3, 0]],
    2: [[0, 1]],
    3: [[3, 1]],
    4: [[1, 2]],
    5: [
      [3, 0],
      [1, 2],
    ],
    6: [[0, 2]],
    7: [[3, 2]],
    8: [[2, 3]],
    9: [[2, 0]],
    10: [
      [0, 1],
      [2, 3],
    ],
    11: [[2, 1]],
    12: [[1, 3]],
    13: [[1, 0]],
    14: [[0, 3]],
  };
  for (let y = -1; y < 150; y++)
    for (let x = -1; x < 200; x++) {
      const code = at(x, y) + 2 * at(x + 1, y) + 4 * at(x + 1, y + 1) + 8 * at(x, y + 1);
      if (!code || code === 15) continue;
      const edges: Point[] = [
        [x * 4 + 4, y * 4 + 2],
        [x * 4 + 6, y * 4 + 4],
        [x * 4 + 4, y * 4 + 6],
        [x * 4 + 2, y * 4 + 4],
      ];
      for (const pair of table[code] ?? []) {
        const a = edges[pair[0]!]!,
          b = edges[pair[1]!]!;
        add(a, b);
        add(b, a);
      }
    }
  while (links.size) {
    const first = links.keys().next().value!;
    let current = first.split(",").map(Number) as Point,
      previous: Point | undefined;
    const points: Point[] = [current];
    for (let guard = 0; guard < 100000; guard++) {
      const neighbors = links.get(key(current));
      if (!neighbors?.length) break;
      const next = neighbors.find((p) => !previous || key(p) !== key(previous)) ?? neighbors[0]!;
      links.delete(key(current));
      previous = current;
      current = next;
      if (key(current) === first) break;
      points.push(current);
    }
    if (points.length < 3) continue;
    if (points.length > 24) {
      for (let pass = 0; pass < 3; pass++) {
        const next = points.map((p, i): Point => {
          const a = points[(i + points.length - 2) % points.length]!,
            b = points[(i + 2) % points.length]!;
          return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
        });
        points.splice(0, points.length, ...next);
      }
    }
    rings.push(points);
  }
  return rings;
}

// ShapeEditor uses unit coordinates, simplifyRoute expects percentages of the map.
export function editableContours(node: MapNode): ShapePoint[][] {
  if (node.brushContours && !node.brush?.length) return node.brushContours;
  return traceRings(node).map((ring) => {
    const points = ring.map(([x, y]) => ({ x: x / 8, y: y / 6 }));
    const half = Math.floor(points.length / 2);
    const first = simplifyRoute(points.slice(0, half + 1), 4.5);
    const second = simplifyRoute([...points.slice(half), points[0]!], 4.5);
    first[0]!.incoming = second.pop()!.incoming;
    second[0]!.incoming = first.pop()!.incoming;
    const reduced = [...first, ...second];
    // A round clearing can fit into just two curves. Split each half to give it four handles.
    const handles = reduced.length === 2 ? splitEdge(splitEdge(reduced, 1, 0.5), 0, 0.5) : reduced;
    const unit = (p: XY) => ({ x: p.x / 100, y: p.y / 100 });
    return handles.map((p: ShapePoint) => ({
      ...unit(p),
      ...(p.incoming ? { incoming: unit(p.incoming) } : {}),
      ...(p.outgoing ? { outgoing: unit(p.outgoing) } : {}),
      ...(p.mode ? { mode: p.mode } : {}),
    }));
  });
}
export function editContours(node: MapNode, brushContours: ShapePoint[][]): MapNode {
  const updated = { ...node, brushContours, brush: [] };
  return { ...updated, ...brushBounds(updated) };
}

export function smoothBrushPath(node: MapNode): string {
  if (node.brush && smoothPaths.has(node)) return smoothPaths.get(node)!;
  // Keep straight plot edges and sharp corners after editing a field.
  if (node.kind === "Field" && node.brushContours && !node.brush?.length) {
    const path = node.brushContours
      .map((ring) => shapePath(ring, (p) => ({ x: p.x * 800, y: p.y * 600 })))
      .join(" ");
    smoothPaths.set(node, path);
    return path;
  }
  let result = "";
  for (const points of traceRings(node)) {
    const outline = points.length > 12 ? points.filter((_, i) => i % 3 === 0) : points,
      last = outline.at(-1)!,
      start = outline[0]!;
    result += `M${(last[0] + start[0]) / 2} ${(last[1] + start[1]) / 2}`;
    outline.forEach((p, i) => {
      const n = outline[(i + 1) % outline.length]!;
      result += `Q${p[0]} ${p[1]} ${(p[0] + n[0]) / 2} ${(p[1] + n[1]) / 2}`;
    });
    result += "Z";
  }
  if (node.brush) smoothPaths.set(node, result);
  return result;
}

const bandPaths = new WeakMap<MapNode, Map<number, string>>();
export function brushBandPath(node: MapNode, band: number): string {
  let stored = node.brush ? bandPaths.get(node) : undefined;
  if (stored?.has(band)) return stored.get(band)!;
  let path = "";
  const data = grid(node);
  for (let y = 0; y < 150; y++) {
    let start = -1;
    for (let x = 0; x <= 200; x++) {
      const hit = x < 200 && (data[y * 200 + x] ?? 0) >= band;
      if (hit && start < 0) start = x;
      if (!hit && start >= 0) {
        path += `M${start * 4} ${y * 4}h${(x - start) * 4}v4H${start * 4}Z `;
        start = -1;
      }
    }
  }
  if (node.brush) {
    if (!stored) {
      stored = new Map();
      bandPaths.set(node, stored);
    }
    stored.set(band, path);
  }
  return path;
}
