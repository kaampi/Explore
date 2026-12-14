import { expect, it } from "vitest";
import {
  LandscapeSchema,
  appendPoint,
  maxPerStroke,
  maxStrokes,
  removeAt,
  type Stroke,
} from "../../src/library/landscape";
import { WorldMapSchema, mapContext } from "../../src/library/worldMap";

const road: Stroke = { kind: "road", radius: 6, points: [[10, 20]] };

it("keeps older maps intact and excludes the painting from playable geography", () => {
  const old = WorldMapSchema.parse({
    nodes: [{ id: "wagon", name: "Vagnen", kind: "place", x: 25, y: 60 }],
    routes: [],
  });
  expect(old).not.toHaveProperty("landscape");
  for (const enabled of [true, false]) {
    const painted = { ...old, landscape: { enabled, strokes: [road] } };
    const saved = WorldMapSchema.parse(JSON.parse(JSON.stringify(painted)));
    expect(saved).toEqual(painted);
    expect(mapContext(saved)).toEqual(mapContext(old));
  }
});

it("fills gaps in a drag and removes only the newest stroke under the pointer", () => {
  const path: Stroke = { ...road, points: [...road.points] };
  appendPoint(path, [110, 20]);
  expect(path.points.at(-1)).toEqual([110, 20]);
  const cave: Stroke = { kind: "cave", radius: 40, points: [[0, 0]] };
  appendPoint(cave, [60, 20]);
  expect(cave.points).toEqual([[60, 20]]);
  const both = [path, cave];
  expect(removeAt(both, [500, 300])).toBe(both);
  const remaining = removeAt(both, [60, 20]);
  expect(remaining).toEqual([path]);
  expect(removeAt(remaining, [60, 20])).toEqual([]);
  expect(both).toHaveLength(2);
});

it("bounds imported strokes and the total amount of geometry", () => {
  const accepts = (strokes: Stroke[]) =>
    LandscapeSchema.safeParse({ enabled: true, strokes }).success;
  expect(accepts([{ ...road, points: [[1280, 960]] }])).toBe(true);
  expect(accepts([{ ...road, points: [[1281, 960]] }])).toBe(false);
  expect(accepts([{ ...road, points: [] }])).toBe(false);
  expect(accepts(Array(maxStrokes + 1).fill(road))).toBe(false);
  const full = { ...road, points: Array(maxPerStroke).fill([10, 20]) };
  expect(accepts(Array(20).fill(full))).toBe(false);
});
