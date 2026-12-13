import { mapBackgroundColor } from "../../library/worldMap";
import { SettlementOverview, BuildingSymbol, hasStandaloneSymbol } from "./SettlementArtwork";
import { BrushTerrain, forestRoads, hasEditableOutline, woodlandPaper } from "./ForestBrush";
import { WoodlandRoad } from "./RouteDrawing";
import { mapLabelIds } from "./mapDetail";
import { useState } from "react";
import type { MapNode, WorldMap } from "@library/worldMap";
import { knownMapNodes } from "@library/mapVisibility";
import { rectanglePoints, shapePath } from "@library/mapShapes";
import { mapPosition } from "@library/mapGeometry";
import { openRoutePath, routePoints } from "@library/mapRoutes";
export function PlayerMapPreview({ map, level }: { map: WorldMap; level: string }) {
  const [discovered, setDiscovered] = useState<Set<string>>(new Set());
  const known = knownMapNodes(map, discovered),
    nodes = known.filter(
      (n) =>
        (n.parentId ?? "") === level ||
        (n.isArea && known.some((p) => p.id === n.parentId && (p.parentId ?? "") === level)),
    );
  const paper = woodlandPaper(nodes);
  const labels = mapLabelIds(nodes, 1, "");
  const corridors = forestRoads(
    nodes,
    map.routes.filter((r) => r.access !== "hidden"),
  );
  const drawBrush = (n: MapNode) => (
    <BrushTerrain
      key={n.id}
      corridors={corridors}
      mountains={nodes.filter((m) => m.kind === "Mountain" && m.brush)}
      node={n}
      {...(n.parentId && known.find((p) => p.id === n.parentId)
        ? { parent: known.find((p) => p.id === n.parentId)! }
        : {})}
      clearings={nodes.filter((c) => c.parentId === n.id && c.kind === "Clearing" && c.brush)}
    />
  );
  return (
    <section className="world-map__workspace">
      <div className="world-map__canvas-heading">
        <strong>Player map preview</strong>
        <span>Only known places are shown</span>
      </div>
      <svg
        viewBox="0 0 800 600"
        className="world-map__canvas"
        style={{ backgroundColor: mapBackgroundColor(map, level), ...paper }}
        role="img"
        aria-label="Map showing only discovered places"
      >
        {nodes.filter(hasEditableOutline).map(drawBrush)}
        {map.routes.map((r) => {
          const a = nodes.find((n) => n.id === r.from),
            b = nodes.find((n) => n.id === r.to);
          if (!a || !b || r.access === "hidden") return null;
          if (paper.backgroundImage && (r.type === "path" || r.type === "road"))
            return (
              <WoodlandRoad key={r.id} d={openRoutePath(routePoints(r, a, b))} type={r.type} />
            );
          return (
            <path
              key={r.id}
              d={openRoutePath(routePoints(r, a, b))}
              strokeDasharray={r.type === "path" ? "7 5" : undefined}
              stroke="#627068"
              fill="none"
              strokeWidth="2"
            />
          );
        })}
        {nodes.map((n) => (
          <g key={n.id}>
            {n.kind.toLowerCase() === "settlement" &&
            (n.settlementMarker || n.useSettlementLayout !== false) ? (
              <SettlementOverview
                node={n}
                nodes={known}
                routes={map.routes.filter((r) => r.access !== "hidden")}
              />
            ) : n.brush ? (
              hasEditableOutline(n) ? null : (
                drawBrush(n)
              )
            ) : (
              <path
                d={shapePath(n.shape ?? rectanglePoints(), (p) => mapPosition(n, p))}
                fill={hasStandaloneSymbol(n) ? "transparent" : (n.color ?? "#d6dec9")}
                stroke={hasStandaloneSymbol(n) ? "none" : "#526257"}
                strokeWidth="1"
              />
            )}
            {n.symbol && <BuildingSymbol node={n} />}{" "}
            {n.kind === "Point of Interest" && (!n.symbol || n.symbol === "marker") && (
              <text
                x={n.x * 8}
                y={n.y * 6 + 5}
                textAnchor="middle"
                fontSize="15"
                fontWeight="800"
                fill="#fff"
              >
                !
              </text>
            )}
            {(!paper.backgroundImage || labels.has(n.id)) && (
              <text
                className={paper.backgroundImage ? "woodland-label" : undefined}
                x={n.x * 8}
                y={n.y * 6 + (n.settlementMarker ? 26 : n.kind === "Point of Interest" ? 25 : 5)}
                textAnchor="middle"
                fontSize="13"
              >
                {n.name}
              </text>
            )}
          </g>
        ))}
      </svg>
      <details className="world-map__help">
        <summary>Simulate discovery (editor only)</summary>
        <p>
          This is an editor-only visibility simulation. The live player map remembers actual
          arrivals; explicit story-triggered map reveals are not connected yet.
        </p>
        {map.nodes
          .filter((n) => n.visibility && n.visibility !== "visible")
          .map((n) => (
            <label key={n.id} style={{ display: "flex", gap: 8, margin: 8 }}>
              <input
                type="checkbox"
                checked={discovered.has(n.id)}
                onChange={(e) =>
                  setDiscovered((old) => {
                    const next = new Set(old);
                    e.target.checked ? next.add(n.id) : next.delete(n.id);
                    return next;
                  })
                }
              />
              {n.name} — {n.visibility === "arrival" ? "Discover on arrival" : "Reveal by event"}
            </label>
          ))}
      </details>
    </section>
  );
}
