import { Menu, type MenuItem } from "../components/Menu";
import { mapPosition, rotatePoint } from "@library/mapGeometry";
import { useRef, useState } from "react";
import type { MapNode } from "@library/worldMap";
import {
  curvePoint,
  rectanglePoints,
  shapePath,
  splitEdge,
  type XY,
  type ShapePoint,
} from "@library/mapShapes";
export const nodePosition = mapPosition;
export function ShapeEditor({
  controlScale = 1,
  node,
  active,
  onChange,
  onStart,
  onFinish,
  pending,
  onMove,
  onSelect,
  movable,
}: {
  controlScale?: number;
  node: MapNode;
  active: boolean;
  onChange: (points: ShapePoint[]) => void;
  onStart?: (p: XY) => void;
  onFinish?: (p: XY) => void;
  pending: boolean;
  movable: boolean;
  onSelect?: () => void;
  onMove?: (x: number, y: number) => void;
}) {
  const root = useRef<SVGGElement>(null);
  const points = node.shape ?? rectanglePoints();
  const terrain = Boolean(node.brush);
  const size = (terrain ? 10 : 6) * controlScale;
  const [chosen, setChosen] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ at: XY; edge: number; t: number; nodeIndex?: number } | null>(
    null,
  );
  const drag = useRef<{ index: number; part: "point" | "incoming" | "outgoing" } | null>(null);
  const moving = useRef<XY | null>(null);
  const position = (p: XY) => (terrain ? { x: p.x * 800, y: p.y * 600 } : nodePosition(node, p));
  function local(e: { clientX: number; clientY: number }, svg: SVGSVGElement): XY {
    const matrix = svg.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const raw = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    if (terrain)
      return { x: Math.min(1, Math.max(0, raw.x / 800)), y: Math.min(1, Math.max(0, raw.y / 600)) };
    const p = rotatePoint(raw, { x: node.x * 8, y: node.y * 6 }, -(node.rotation ?? 0));
    return {
      x: (p.x / 8 - node.x) / (node.width ?? 15) + 0.5,
      y: (p.y / 6 - node.y) / (node.height ?? 44 / 6) + 0.5,
    };
  }
  function nearest(p: XY) {
    let best = { edge: 0, t: 0.5, d: Infinity };
    for (let i = 0; i < points.length; i++)
      for (let j = 0; j <= 100; j++) {
        const v = curvePoint(points[i]!, points[(i + 1) % points.length]!, j / 100),
          a = position(v),
          b = position(p),
          d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < best.d) best = { edge: i, t: j / 100, d };
      }
    return best;
  }
  /** What the right-click menu holds, for a node of the outline or for a stretch between two. */
  function shapeMenuItems(at: NonNullable<typeof menu>): MenuItem[] {
    const index = at.nodeIndex;
    if (index !== undefined)
      return [
        { label: "Make Sharp", onSelect: () => changeMode("corner", index) },
        { label: "Make Smooth", onSelect: () => changeMode("smooth", index) },
        { label: "Make Free", onSelect: () => changeMode("free", index) },
        { kind: "separator" },
        {
          label: "Delete",
          danger: true,
          disabled: points.length <= 3,
          reason: "An outline needs at least three nodes.",
          onSelect: () => {
            onChange(points.filter((_, i) => i !== index));
            setChosen(null);
          },
        },
      ];
    return [
      {
        label: "Add node",
        onSelect: () => {
          onChange(splitEdge(points, at.edge, Math.max(0.01, Math.min(0.99, at.t))));
          setChosen(at.edge + 1);
        },
      },
      ...(onStart && onFinish
        ? [
            {
              label: pending ? "Finish connection here" : "Start connection here",
              onSelect: () => {
                const p = curvePoint(
                  points[at.edge]!,
                  points[(at.edge + 1) % points.length]!,
                  at.t,
                );
                if (pending) onFinish(p);
                else onStart(p);
              },
            },
          ]
        : []),
    ];
  }
  function changeMode(mode: "corner" | "smooth" | "free", index = chosen) {
    if (index === null) return;
    const next = structuredClone(points),
      p = next[index]!;
    p.mode = mode;
    if (mode === "corner") {
      delete p.incoming;
      delete p.outgoing;
    } else if (mode === "smooth" || (!p.incoming && !p.outgoing)) {
      const before = next[(index + next.length - 1) % next.length]!,
        after = next[(index + 1) % next.length]!;
      p.incoming = { x: p.x - (after.x - before.x) / 6, y: p.y - (after.y - before.y) / 6 };
      p.outgoing = { x: p.x + (after.x - before.x) / 6, y: p.y + (after.y - before.y) / 6 };
    }
    onChange(next);
  }
  return (
    <g ref={root} data-terrain-contour={terrain ? node.id : undefined}>
      {terrain && (
        <path
          d={shapePath(points, position)}
          fill="none"
          stroke="#98502a"
          strokeWidth="1.6"
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      )}
      <path
        d={shapePath(points, position)}
        clipPath={node.isArea && !terrain ? "url(#area-clip-" + node.id + ")" : undefined}
        fill={node.isArea && !terrain ? "transparent" : "none"}
        stroke="transparent"
        strokeWidth="14"
        style={{ pointerEvents: node.isArea && !terrain ? "all" : "stroke", touchAction: "none" }}
        onPointerDown={(e) => {
          if (e.button !== 0 || pending || !movable) return;
          const p = local(e, e.currentTarget.ownerSVGElement!);
          moving.current = p;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!moving.current) return;
          const p = local(e, e.currentTarget.ownerSVGElement!);
          const delta = rotatePoint(
            {
              x: (p.x - moving.current.x) * (node.width ?? 15) * 8,
              y: (p.y - moving.current.y) * (node.height ?? 44 / 6) * 6,
            },
            { x: 0, y: 0 },
            node.rotation ?? 0,
          );
          onMove?.(node.x + delta.x / 8, node.y + delta.y / 6);
        }}
        onPointerUp={() => {
          moving.current = null;
        }}
        onPointerCancel={() => {
          moving.current = null;
        }}
        onLostPointerCapture={() => {
          moving.current = null;
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const p = local(e, e.currentTarget.ownerSVGElement!);
          setMenu({ at: { x: e.clientX, y: e.clientY }, ...nearest(p) });
        }}
        onClick={(e) => {
          if (!pending) {
            onSelect?.();
            return;
          }
          e.stopPropagation();
          const p = local(e, e.currentTarget.ownerSVGElement!),
            hit = nearest(p);
          onFinish?.(curvePoint(points[hit.edge]!, points[(hit.edge + 1) % points.length]!, hit.t));
        }}
      />
      {active &&
        points.map((p, i) => {
          const at = position(p);
          return (
            <g key={i}>
              {chosen === i &&
                (["incoming", "outgoing"] as const).map((part) => {
                  const handle = p[part];
                  if (!handle) return null;
                  const h = position(handle);
                  return (
                    <g key={part}>
                      <line
                        x1={at.x}
                        y1={at.y}
                        x2={h.x}
                        y2={h.y}
                        vectorEffect="non-scaling-stroke"
                        strokeWidth=".6"
                        stroke="#a85836"
                      />
                      <circle
                        cx={h.x}
                        cy={h.y}
                        r={3 * controlScale}
                        fill="white"
                        vectorEffect="non-scaling-stroke"
                        strokeWidth=".75"
                        stroke="#a85836"
                        style={{ touchAction: "none", cursor: "crosshair" }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          drag.current = { index: i, part };
                          e.currentTarget.setPointerCapture(e.pointerId);
                        }}
                        onPointerMove={(e) => {
                          if (drag.current?.index !== i || drag.current.part !== part) return;
                          const q = local(e, e.currentTarget.ownerSVGElement!),
                            next = structuredClone(points);
                          next[i]![part] = q;
                          if (next[i]!.mode === "smooth") {
                            const p = next[i]!;
                            p[part === "incoming" ? "outgoing" : "incoming"] = {
                              x: 2 * p.x - q.x,
                              y: 2 * p.y - q.y,
                            };
                          }
                          onChange(next);
                        }}
                        onPointerUp={() => {
                          drag.current = null;
                        }}
                        onPointerCancel={() => {
                          drag.current = null;
                        }}
                        onLostPointerCapture={() => {
                          drag.current = null;
                        }}
                      />
                    </g>
                  );
                })}
              <rect
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setChosen(i);
                  setMenu({ at: { x: e.clientX, y: e.clientY }, edge: i, t: 0, nodeIndex: i });
                }}
                x={at.x - size / 2}
                y={at.y - size / 2}
                width={size}
                height={size}
                rx={terrain ? size / 2 : 0}
                vectorEffect="non-scaling-stroke"
                strokeWidth=".75"
                fill={chosen === i ? "#a85836" : "white"}
                stroke="#a85836"
                style={{ touchAction: "none", cursor: "move" }}
                onClick={(e) => {
                  e.stopPropagation();
                  setChosen(i);
                  setMenu(null);
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setChosen(i);
                  drag.current = { index: i, part: "point" };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (drag.current?.index !== i || drag.current.part !== "point") return;
                  const q = local(e, e.currentTarget.ownerSVGElement!),
                    next = structuredClone(points),
                    old = next[i]!;
                  for (const key of ["incoming", "outgoing"] as const)
                    if (old[key])
                      old[key] = { x: old[key]!.x + q.x - old.x, y: old[key]!.y + q.y - old.y };
                  old.x = q.x;
                  old.y = q.y;
                  onChange(next);
                }}
                onPointerUp={() => {
                  drag.current = null;
                }}
                onPointerCancel={() => {
                  drag.current = null;
                }}
                onLostPointerCapture={() => {
                  drag.current = null;
                }}
              />
            </g>
          );
        })}
      {menu && (
        <Menu
          label={menu.nodeIndex !== undefined ? "Node actions" : "Outline actions"}
          at={menu.at}
          scope={root.current}
          onClose={() => setMenu(null)}
          items={shapeMenuItems(menu)}
        />
      )}
    </g>
  );
}
