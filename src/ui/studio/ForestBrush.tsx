import { FieldTerrain } from "./FieldTerrain";
import { useTranslate } from "../i18n/LanguageProvider";
import { woodlandCrowns, paperTexture } from "./woodlandArt";
import { MountainTerrain } from "./MountainTerrain";
import { treeDetailOpacity } from "./mapDetail";
import { memo, useId, useEffect, useMemo, useRef, useState } from "react";
import { openRoutePath, routePoints } from "@library/mapRoutes";
import type { MapNode, WorldMap } from "@library/worldMap";
import { brushContains, brushBounds, brushPath, smoothBrushPath } from "@library/forestBrush";
const brushColors: Record<TerrainBrushMode, string> = {
  erase: "#fcfcf9",
  lake: "#aacfdc",
  field: "#d6ac57",
  shrubs: "#638054",
  forest: "#93aa7c",
  peak: "#f5f5f0",
  mid: "#777e7d",
  low: "#b4b3a9",
  clearing: "#b4b3a9",
};
const terrainKinds = {
  forest: "Forest",
  clearing: "Clearing",
  shrubs: "Shrubs",
  field: "Field",
  lake: "Lake",
  low: "Mountain",
  mid: "Mountain",
  peak: "Mountain",
} as const;
export type TerrainBrushMode = keyof typeof terrainKinds | "erase";

export function hasEditableOutline(node: MapNode) {
  return !!node.brush && ["Forest", "Clearing", "Shrubs", "Field"].includes(node.kind);
}
export function illustratedTerrain(node: MapNode) {
  return (
    !!node.brush &&
    (node.kind === "Shrubs" ||
      node.kind === "Field" ||
      (node.kind === "Forest" && node.treeStyle === "broadleaf"))
  );
}
type Stroke = NonNullable<MapNode["brush"]>[number];
function rand(n: number) {
  let a = Math.imul(n ^ 0x9e3779b9, 0x21f0aaad);
  a = Math.imul(a ^ (a >>> 15), 0x735a2d97);
  return ((a ^ (a >>> 15)) >>> 0) / 4294967296;
}
let treeAssets: Promise<HTMLImageElement[]> | undefined;
function loadTreeAssets() {
  return (treeAssets ??= Promise.all(
    [1, 2, 3, 4].map(
      (n) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error("Could not load tree symbol"));
          img.src = "/map-assets/trees/pinetree" + n + ".svg";
        }),
    ),
  ));
}
function ForestTexture({
  trees,
  scale,
  corridors,
  broadleaf,
  shrubs,
}: {
  trees: { x: number; y: number; size: number; variant: number; rank: number }[];
  scale: number;
  corridors: string;
  broadleaf: boolean;
  shrubs: boolean;
}) {
  const [texture, setTexture] = useState("");
  useEffect(() => {
    let cancelled = false;
    if (!trees.length || typeof Path2D === "undefined") {
      setTexture("");
      return;
    }
    const assets = broadleaf ? Promise.resolve(woodlandCrowns(shrubs)) : loadTreeAssets();
    void assets
      .then((images) => {
        if (cancelled) return;
        const canvas = document.createElement("canvas");
        canvas.width = 1600;
        canvas.height = 1200;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.scale(2, 2);
        const roads = corridors ? new Path2D(corridors) : null;
        ctx.lineCap = ctx.lineJoin = "round";
        for (const t of trees) {
          const alpha = shrubs ? 1 : treeDetailOpacity(t.rank, scale);
          if (alpha <= 0) continue;
          if (broadleaf && alpha < 0.5) continue;
          ctx.globalAlpha = broadleaf ? 1 : alpha;
          if (roads) {
            ctx.lineWidth = 10 + t.size * (broadleaf ? 0.76 : 1);
            if (ctx.isPointInStroke(roads, t.x * 2, (broadleaf ? t.y : t.y - t.size / 2) * 2))
              continue;
          }
          if (broadleaf) {
            ctx.drawImage(
              images[t.variant - 1]!,
              t.x - t.size * 0.61,
              t.y - t.size * 0.61,
              t.size * 1.4,
              t.size * 1.4,
            );
            continue;
          }
          ctx.drawImage(
            images[t.variant - 1]!,
            t.x - (t.size * 63) / 166,
            t.y - t.size,
            (t.size * 63) / 83,
            t.size,
          );
        }
        if (!cancelled) setTexture(canvas.toDataURL("image/png"));
      })
      .catch(() => {
        if (!cancelled) setTexture("");
      });
    return () => {
      cancelled = true;
    };
  }, [trees, scale, corridors, broadleaf, shrubs]);
  return texture ? (
    <image href={texture} x="0" y="0" width="800" height="600" pointerEvents="none" />
  ) : null;
}
export function forestRoads(nodes: MapNode[], routes: WorldMap["routes"]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return routes
    .map((route) => {
      if (route.type !== "path" && route.type !== "road") return "";
      const a = byId.get(route.from),
        b = byId.get(route.to);
      return a && b ? openRoutePath(routePoints(route, a, b)) : "";
    })
    .join("");
}
export function woodlandPaper(nodes: MapNode[]) {
  return typeof Path2D !== "undefined" && nodes.some(illustratedTerrain)
    ? { backgroundImage: paperTexture(), backgroundSize: "32% auto" }
    : {};
}
function BrushTerrainView({
  node,
  clearings = [],
  parent,
  detailScale = 2,
  mountains = [],
  corridors = "",
}: {
  node: MapNode;
  clearings?: MapNode[];
  parent?: MapNode;
  detailScale?: number;
  mountains?: MapNode[];
  corridors?: string;
}) {
  const shrubs = node.kind === "Shrubs";
  const broadleaf = shrubs || node.treeStyle === "broadleaf";
  const trees = useMemo(() => {
    if (!shrubs && node.kind !== "Forest") return [];
    const result: { x: number; y: number; size: number; variant: number; rank: number }[] = [];
    if (shrubs) {
      const seed = (node.treeSeed ?? 0) * 51001;
      let first: { x: number; y: number } | undefined;
      // A jittered lattice keeps small hedges covered even with a narrow brush.
      for (let y = 4; y < 600; y += 8)
        for (let x = 4; x < 800; x += 8) {
          const index = seed + (y * 100 + x) * 5;
          const cx = x + rand(index) * 7 - 3.5,
            cy = y + rand(index + 1) * 7 - 3.5;
          if (!brushContains(node, cx, cy)) continue;
          first ??= { x: cx, y: cy };
          const density =
            (node.treeDensity ?? 1) * (0.57 + 0.14 * Math.sin(x / 12) + 0.13 * Math.cos(y / 11));
          if (rand(index + 2) > density) continue;
          result.push({
            x: cx,
            y: cy,
            rank: 0,
            size: 10 + rand(index + 3) * 10,
            variant: 1 + Math.floor(rand(index + 4) * 12),
          });
        }
      // A single dab with the smallest brush should still leave one visible shrub.
      if (!result.length && first)
        result.push({ ...first, rank: 0, size: 14, variant: 1 + Math.floor(rand(seed) * 12) });
      return result;
    }
    const start = (node.treeSeed ?? 0) * 9000;
    const count = Math.round((broadleaf ? 2050 : 4200) * (node.treeDensity ?? 1));
    for (let i = start; i < start + count; i++) {
      const x = rand(i * 7) * 800,
        y = rand(i * 7 + 1) * 600;
      if (!brushContains(node, x, y) || clearings.some((n) => brushContains(n, x, y))) continue;
      let depth = 70;
      for (let r = 8; r <= 70; r += 8) {
        let edge = false;
        for (let a = 0; a < 8; a++)
          if (
            !brushContains(
              node,
              x + Math.cos((a * Math.PI) / 4) * r,
              y + Math.sin((a * Math.PI) / 4) * r,
            ) ||
            clearings.some((n) =>
              brushContains(
                n,
                x + Math.cos((a * Math.PI) / 4) * r,
                y + Math.sin((a * Math.PI) / 4) * r,
              ),
            )
          )
            edge = true;
        if (edge) {
          depth = r;
          break;
        }
      }
      const d = Math.min(1, depth / 70),
        blend = d * d * (3 - 2 * d),
        group = (Math.sin(x / 23) + Math.cos(y / 19) + 2) / 4;
      const chance = broadleaf
        ? 0.29 + 0.58 * blend + 0.12 * group
        : 0.035 + 0.835 * blend + 0.12 * group * (1 - blend);
      if (rand(i * 7 + 2) > chance) continue;
      result.push({
        x,
        y,
        rank: rand(i * 7 + 6),
        size: (broadleaf ? 25 + 14 * blend : 17 + 15 * blend) * (0.88 + rand(i * 7 + 3) * 0.3),
        variant: 1 + Math.floor(rand(i * 7 + 4) * (broadleaf ? 12 : 4)),
      });
    }
    return result.sort((a, b) => a.y - b.y);
  }, [node, clearings, broadleaf, shrubs]);
  // Ordered masks let later paint restore erased ground.
  const id = useId();
  const hitPath = useMemo(
    () =>
      hasEditableOutline(node) || node.kind === "Lake" ? smoothBrushPath(node) : brushPath(node),
    [node],
  );
  const parentPath = parent?.brush ? smoothBrushPath(parent) : undefined;
  return (
    <g
      mask={
        node.kind === "Forest" || shrubs || node.kind === "Field"
          ? `url(#highlands-${id})`
          : parent?.brush
            ? `url(#parent-${id})`
            : undefined
      }
    >
      <path d={hitPath} fill="transparent" fillRule="evenodd" />
      <defs>
        <mask
          id={`highlands-${id}`}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width="800"
          height="600"
        >
          <rect width="800" height="600" fill="white" />
          {node.kind === "Field" && corridors && (
            <path
              d={corridors}
              fill="none"
              stroke="black"
              strokeWidth="14"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {mountains.map((m) => (
            <MountainTerrain key={m.id} node={m} detailScale={detailScale} silhouette />
          ))}
        </mask>
        {parentPath && (
          <mask id={`parent-${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="800" height="600">
            <path d={parentPath} fill="white" fillRule="evenodd" />
          </mask>
        )}
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="800" height="600">
          <rect width="800" height="600" fill="black" />
          <path d={hitPath} fill="white" fillRule="evenodd" />
        </mask>
      </defs>
      {node.kind === "Field" ? (
        <FieldTerrain node={node} outline={hitPath} />
      ) : (
        <rect
          width="800"
          height="600"
          fill={node.kind === "Lake" ? "#aacfdc" : node.kind === "Forest" ? "#dce2cb" : "#e2e5ce"}
          mask={`url(#${id})`}
          opacity={
            node.kind === "Lake"
              ? 1
              : node.kind === "Mountain"
                ? 0
                : broadleaf || parent?.treeStyle === "broadleaf"
                  ? 0.16
                  : detailScale < 0.8
                    ? 0.85
                    : 0.5
          }
          pointerEvents="none"
        />
      )}
      {node.kind === "Mountain" && <MountainTerrain node={node} detailScale={detailScale} />}{" "}
      <ForestTexture
        trees={trees}
        scale={detailScale}
        corridors={corridors}
        broadleaf={broadleaf}
        shrubs={shrubs}
      />
    </g>
  );
}
export const BrushTerrain = memo(
  BrushTerrainView,
  (a, b) =>
    a.node === b.node &&
    a.corridors === b.corridors &&
    a.parent === b.parent &&
    a.detailScale === b.detailScale &&
    (a.mountains?.length ?? 0) === (b.mountains?.length ?? 0) &&
    (a.mountains ?? []).every((n, i) => n === b.mountains?.[i]) &&
    (a.clearings?.length ?? 0) === (b.clearings?.length ?? 0) &&
    (a.clearings ?? []).every((n, i) => n === b.clearings?.[i]),
);
export function ForestBrushInput({
  map,
  selected,
  level,
  mode,
  radius,
  onChange,
  onSelect,
}: {
  map: WorldMap;
  selected: string;
  level: string;
  mode: TerrainBrushMode;
  radius: number;
  onChange: (m: WorldMap) => void;
  onSelect: (id: string) => void;
}) {
  const t = useTranslate();
  const active = useRef<{
      map: WorldMap;
      id: string;
      last: { x: number; y: number } | null;
      preview: Stroke[];
    } | null>(null),
    [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [preview, setPreview] = useState<Stroke[]>([]);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  function commit() {
    const a = active.current;
    if (!a) return;
    active.current = null;
    changeRef.current({
      ...a.map,
      nodes: a.map.nodes.map((n) => (n.id === a.id ? { ...n, ...brushBounds(n) } : n)),
    });
  }
  function finish() {
    commit();
    setPreview([]);
  }
  useEffect(() => commit, []);
  const point = (e: React.PointerEvent<SVGRectElement>) => {
    const matrix = e.currentTarget.ownerSVGElement!.getScreenCTM()!;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    return { x: Math.max(0, Math.min(800, p.x)), y: Math.max(0, Math.min(600, p.y)) };
  };
  function paint(p: { x: number; y: number }) {
    const a = active.current;
    if (!a) return;
    const node = a.map.nodes.find((n) => n.id === a.id)!;
    const last = a.last ?? p;
    if (a.last && Math.hypot(p.x - last.x, p.y - last.y) < Math.max(2, radius * 0.1)) return;
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / (radius * 0.25)));
    const strokes: Stroke[] = [];
    for (let i = 1; i <= steps; i++)
      strokes.push({
        x: last.x + ((p.x - last.x) * i) / steps,
        y: last.y + ((p.y - last.y) * i) / steps,
        radius,
        erase: mode === "erase",
        ...(["low", "mid", "peak"].includes(mode)
          ? { height: mode === "low" ? 1 : mode === "mid" ? 2 : 3 }
          : {}),
      });
    const updated = {
      ...node,
      ...(node.kind === "Mountain" ? { mountainFinalized: false } : {}),
      brush: [...(node.brush ?? []), ...strokes],
    };
    if (updated.brush.length > 30000) return;
    a.map = {
      ...a.map,
      nodes: a.map.nodes.map((n) => (n.id === a.id ? updated : n)),
    };
    a.last = p;
    a.preview.push(...strokes);
    setPreview([...a.preview]);
  }
  return (
    <g>
      <rect
        width="800"
        height="600"
        fill="transparent"
        style={{ cursor: "crosshair", touchAction: "none" }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const p = point(e);
          let next = map,
            id = selected;
          const chosen = map.nodes.find((n) => n.id === selected);
          const kind = mode === "erase" ? undefined : terrainKinds[mode];
          if (!kind) {
            if (!chosen?.brush) return;
          } else if (chosen?.kind === kind && chosen.brush) {
            id = chosen.id;
          } else {
            const parent =
              mode === "clearing"
                ? chosen?.kind === "Forest"
                  ? chosen
                  : map.nodes.find(
                      (n) =>
                        n.kind === "Forest" &&
                        n.brush &&
                        (n.parentId ?? "") === level &&
                        brushContains(n, p.x, p.y),
                    )
                : undefined;
            if (mode === "clearing" && !parent) return;
            id = crypto.randomUUID();
            const baseName =
              kind === "Field"
                ? t("mapField")
                : kind === "Shrubs"
                  ? t("mapShrubs")
                  : "New " + kind.toLowerCase();
            let name = baseName;
            if (kind === "Field" || kind === "Shrubs") {
              const names = new Set(map.nodes.map((n) => n.name));
              for (let i = 2; names.has(name); i++) name = baseName + " " + i;
            }
            const n: MapNode = {
              id,
              placeId: id,
              name,
              kind,
              x: p.x / 8,
              y: p.y / 6,
              description: "",
              population: "",
              characterIds: [],
              brush: [],
              ...(parent
                ? {
                    parentId: parent.id,
                    isArea: true,
                    passage: "normal" as const,
                    travelMultiplier: 1,
                  }
                : level
                  ? { parentId: level }
                  : {}),
            };
            next = { ...map, nodes: [...map.nodes, n] };
          }
          active.current = { map: next, id, last: null, preview: [] };
          onSelect(id);
          e.currentTarget.setPointerCapture(e.pointerId);
          paint(p);
        }}
        onPointerMove={(e) => {
          const p = point(e);
          setCursor(p);
          paint(p);
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
        onPointerLeave={() => setCursor(null)}
      />
      {preview.length > 0 && (
        <path
          d={preview
            .map(
              (s) =>
                `M${s.x - s.radius} ${s.y}a${s.radius} ${s.radius} 0 1 0 ${s.radius * 2} 0a${s.radius} ${s.radius} 0 1 0 ${-s.radius * 2} 0`,
            )
            .join(" ")}
          fill={brushColors[mode]}
          opacity=".65"
          pointerEvents="none"
        />
      )}
      {cursor && (
        <circle
          cx={cursor.x}
          cy={cursor.y}
          r={radius}
          fill="none"
          stroke={mode === "erase" ? "#a54f36" : "#355641"}
          strokeDasharray="5 4"
          pointerEvents="none"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </g>
  );
}
