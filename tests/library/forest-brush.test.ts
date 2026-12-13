import { sketchSnap } from "../../src/library/routeSketch";
import { describe, it, expect } from "vitest";
import {
  brushContains,
  brushBounds,
  editContours,
  editableContours,
  brushHeight,
  smoothBrushPath,
} from "../../src/library/forestBrush";
import { WorldMapSchema, mapContext, type MapNode } from "../../src/library/worldMap";
const forest: MapNode = {
  id: "forest",
  name: "Pine forest",
  kind: "Forest",
  x: 50,
  y: 50,
  description: "",
  population: "",
  characterIds: [],
  brush: [
    { x: 400, y: 300, radius: 100, erase: false },
    { x: 400, y: 300, radius: 30, erase: true },
  ],
};
describe("painted forest geography", () => {
  it("smooths lake shores while retaining an island and caching the contour", () => {
    const lake = { ...forest, kind: "Lake" };
    const path = smoothBrushPath(lake);
    expect(path).toContain("Q");
    expect(path.match(/M/g)).toHaveLength(2);
    expect(path).not.toMatch(/NaN|Infinity/);
    expect(smoothBrushPath(lake)).toBe(path);
    expect(brushContains(lake, 400, 300)).toBe(false);
  });
  it("preserves mountain heights and finalization through saving, repainting and erasing", () => {
    const mountain: MapNode = {
      ...forest,
      kind: "Mountain",
      mountainFinalized: true,
      brush: [
        { x: 400, y: 300, radius: 90, erase: false, height: 1 },
        { x: 400, y: 300, radius: 35, erase: false, height: 3 },
        { x: 400, y: 300, radius: 10, erase: true },
      ],
    };
    const saved = WorldMapSchema.parse(
      JSON.parse(JSON.stringify({ nodes: [mountain], routes: [] })),
    ).nodes[0]!;
    expect(saved.mountainFinalized).toBe(true);
    expect(brushHeight(saved, 400, 300)).toBe(0);
    expect(brushHeight(saved, 420, 300)).toBe(3);
    expect(brushContains(saved, 420, 300)).toBe(true);
    expect(brushHeight(saved, 460, 300)).toBe(1);
  });
  it("preserves painted terrain and erased openings across schema serialization", () => {
    const map = WorldMapSchema.parse(JSON.parse(JSON.stringify({ nodes: [forest], routes: [] })));
    expect(brushContains(map.nodes[0]!, 400, 300)).toBe(false);
    expect(brushContains(map.nodes[0]!, 450, 300)).toBe(true);
    expect(brushContains(map.nodes[0]!, 550, 300)).toBe(false);
  });
  it("allows repainting erased terrain without changing another forest", () => {
    const repainted = {
      ...forest,
      brush: [...forest.brush!, { x: 400, y: 300, radius: 15, erase: false }],
    };
    expect(brushContains(repainted, 400, 300)).toBe(true);
    expect(brushContains(forest, 400, 300)).toBe(false);
    expect(brushBounds(forest)).toMatchObject({ x: 50, y: 50 });
  });
  it("keeps an authored clearing distinct from erased terrain in AI context", () => {
    const clearing: MapNode = {
      ...forest,
      id: "clearing",
      name: "Camp clearing",
      kind: "Clearing",
      parentId: "forest",
      isArea: true,
      description: "A sheltered camp.",
    };
    const map = WorldMapSchema.parse({ nodes: [forest, clearing], routes: [] });
    expect(mapContext(map)).toContain("Camp clearing (Clearing) is inside Pine forest");
    expect(mapContext(map)).toContain("not automatically named clearings");
  });
});

it("keeps erased openings, separate islands and linked places through node edits and repaint", () => {
  const painted = {
    ...forest,
    placeId: "place",
    brush: [...forest.brush!, { x: 60, y: 40, radius: 20, erase: false }],
  };
  const rings = editableContours(painted);
  expect(rings).toHaveLength(3);
  const extended = rings.map((ring) =>
    ring.map((point) => (point.x > 0.6 ? { ...point, x: point.x + 0.07 } : point)),
  );
  const edited = editContours(painted, extended);
  expect(brushContains(edited, 510, 300)).toBe(true);
  expect(brushContains(painted, 510, 300)).toBe(false);
  expect(brushContains(edited, 400, 300)).toBe(false);
  expect(brushContains(edited, 60, 40)).toBe(true);
  const saved = WorldMapSchema.parse(JSON.parse(JSON.stringify({ nodes: [edited], routes: [] })))
    .nodes[0]!;
  expect(saved.placeId).toBe("place");
  expect(editableContours(saved)).toEqual(extended);
  const repainted = {
    ...saved,
    brush: [
      { x: 400, y: 300, radius: 12, erase: false },
      { x: 60, y: 40, radius: 28, erase: true },
    ],
  };
  const final = editContours(repainted, editableContours(repainted));
  expect(brushContains(final, 400, 300)).toBe(true);
  expect(brushContains(final, 60, 40)).toBe(false);
  expect(brushContains(final, 510, 300)).toBe(true);
});
it("handles an empty brush and map edges", () => {
  expect(editableContours({ ...forest, brush: [] })).toEqual([]);
  const corner = { ...forest, brush: [{ x: 0, y: 0, radius: 45, erase: false }] };
  const edited = editContours(corner, editableContours(corner));
  expect(brushContains(edited, 6, 6)).toBe(true);
  expect(brushContains(edited, 50, 5)).toBe(false);
  expect(WorldMapSchema.safeParse({ nodes: [edited], routes: [] }).success).toBe(true);
});

it("keeps circular clearing handles sparse and preserves the centre", () => {
  for (const radius of [8, 20, 45, 65, 108]) {
    const clearing = {
      ...forest,
      kind: "Clearing",
      brush: [{ x: 74, y: 116, radius, erase: false }],
    };
    const rings = editableContours(clearing);
    expect(rings[0]!.length).toBeLessThan(14);
    expect(brushContains(editContours(clearing, rings), 74, 116)).toBe(true);
  }
});

it.each([
  { kind: "Field", crop: "ploughed" as const, rowAngle: 0 },
  { kind: "Shrubs", treeDensity: 1.75, treeSeed: 11 },
])("keeps $kind settings and erased openings after contour edits and reload", (settings) => {
  const area = { ...forest, ...settings };
  const edited = editContours(area, editableContours(area));
  const map = WorldMapSchema.parse(JSON.parse(JSON.stringify({ nodes: [edited], routes: [] })));
  const saved = map.nodes[0]!;
  expect(saved).toMatchObject(settings);
  expect(brushContains(saved, 400, 300)).toBe(false);
  expect(brushContains(saved, 450, 300)).toBe(true);
  expect(sketchSnap(map, "", { x: 450 / 8, y: 50 })).toBeNull();
});

it("preserves exact field corners until another brush stroke changes the outline", () => {
  const field = editContours({ ...forest, kind: "Field" }, [
    [
      { x: 0.1, y: 0.1 },
      { x: 0.3, y: 0.1 },
      { x: 0.3, y: 0.3 },
      { x: 0.1, y: 0.3 },
    ],
  ]);
  const path = smoothBrushPath(field);
  expect(path).toContain("M 80 60");
  expect(path).toContain("240 180");
  const expanded = { ...field, brush: [{ x: 246, y: 120, radius: 36, erase: false }] };
  expect(smoothBrushPath(expanded)).not.toEqual(path);
  expect(brushContains(expanded, 260, 120)).toBe(true);
});
