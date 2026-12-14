import { z } from "zod";

// One slice of v7, aligned with the 800 × 600 SVG. No routes, places or doors live here.
export const units = 1.6;
export const maxStrokes = 500;
export const maxPoints = 80000;
export const maxPerStroke = 4096;
const point = z.tuple([z.number().min(0).max(1280), z.number().min(0).max(960)]);
const stroke = z.object({
  kind: z.enum(["raise", "forest", "cave", "road"]),
  radius: z.number().min(6).max(85),
  points: z.array(point).min(1).max(maxPerStroke),
});

export const LandscapeSchema = z
  .object({
    enabled: z.boolean(),
    strokes: z.array(stroke).max(maxStrokes),
  })
  .refine((layer) => pointCount(layer.strokes) <= maxPoints, "Too many landscape points");

export type LandscapeData = z.infer<typeof LandscapeSchema>;
export type Stroke = z.infer<typeof stroke>;
export type Point = z.infer<typeof point>;

export function pointCount(strokes: Stroke[]) {
  return strokes.reduce((total, item) => total + item.points.length, 0);
}

export function appendPoint(item: Stroke, point: Point) {
  if (item.kind === "cave") {
    item.points[0] = point;
    return;
  }
  const [a, b] = item.points.at(-1)!;
  const [x, y] = point;
  const distance = Math.hypot(x - a, y - b);
  const step = Math.max(2, item.radius * 0.22);
  if (distance < step) return;
  const count = Math.ceil(distance / step);
  for (let i = 1; i <= count && item.points.length < maxPerStroke; i++) {
    item.points.push([a + ((x - a) * i) / count, b + ((y - b) * i) / count]);
  }
}

export function removeAt(strokes: Stroke[], [x, y]: Point) {
  for (let i = strokes.length - 1; i >= 0; i--) {
    const item = strokes[i]!;
    if (item.points.some(([a, b]) => Math.hypot(a - x, b - y) <= item.radius)) {
      return strokes.filter((_, index) => i !== index);
    }
  }
  return strokes;
}
