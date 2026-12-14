import { memo, useEffect, useRef, useState, type PointerEvent } from "react";
import {
  appendPoint,
  maxPoints,
  maxStrokes,
  pointCount,
  removeAt,
  units,
  type LandscapeData,
  type Point,
  type Stroke,
} from "@library/landscape";
import { useTranslate } from "../i18n/LanguageProvider";
import { landscapeTiles } from "./landscapeTiles";

export const Landscape = memo(function Landscape({ data }: { data: LandscapeData }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const tiles = useRef<ReturnType<typeof landscapeTiles>>();
  useEffect(() => {
    tiles.current = landscapeTiles(ref.current!);
    return () => tiles.current?.close();
  }, []);
  useEffect(() => tiles.current?.paint(data.strokes), [data.strokes]);
  return (
    <foreignObject width="800" height="600" pointerEvents="none" aria-hidden="true">
      <canvas
        className="map-landscape"
        ref={ref}
        width="1280"
        height="960"
        style={{ display: "block", width: "100%", height: "100%", pointerEvents: "none" }}
      />
    </foreignObject>
  );
});

export type LandscapeTool = Stroke["kind"] | "remove";
type Controls = {
  data: LandscapeData;
  tool: LandscapeTool | null;
  onChange: (data: LandscapeData) => void;
  size: number;
};

export function LandscapeTools({
  data,
  tool,
  choose,
  onChange,
  size,
  resize,
}: Controls & {
  choose: (tool: LandscapeTool | null) => void;
  resize: (size: number) => void;
}) {
  const t = useTranslate();
  const options = [
    ["raise", t("landRaise")],
    ["forest", t("landTrees")],
    ["cave", t("landCave")],
    ["road", t("landTrail")],
    ["remove", t("landRemove")],
  ] as const;
  return (
    <div className="settlement-tools" role="toolbar" aria-label={t("landGrass")}>
      {options.map(([kind, label]) => (
        <button
          key={kind}
          type="button"
          aria-pressed={tool === kind}
          onClick={() => choose(tool === kind ? null : kind)}
        >
          {label}
        </button>
      ))}
      {tool && tool !== "road" && tool !== "remove" && (
        <label>
          {t(tool === "cave" ? "landWidth" : "landBrush")}
          <input
            type="range"
            min={tool === "cave" ? 40 : 12}
            max={tool === "cave" ? 100 : 170}
            value={size}
            onChange={(e) => resize(Number(e.target.value))}
          />
        </label>
      )}
      <button
        type="button"
        disabled={!data.strokes.length}
        onClick={() => onChange({ ...data, strokes: data.strokes.slice(0, -1) })}
      >
        {t("landUndo")}
      </button>
      {tool && (
        <button type="button" onClick={() => choose(null)}>
          {t("landDone")}
        </button>
      )}
      <span>{t("landHint")}</span>
    </div>
  );
}

function position(e: PointerEvent<SVGRectElement>): Point {
  const matrix = e.currentTarget.ownerSVGElement!.getScreenCTM()!;
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
  return [Math.max(0, Math.min(1280, p.x * units)), Math.max(0, Math.min(960, p.y * units))];
}

export function LandscapeInput({
  data,
  tool,
  size,
  onChange,
  onError,
}: Controls & { onError: (message: string) => void }) {
  const t = useTranslate();
  const active = useRef<Stroke | null>(null);
  const [preview, setPreview] = useState("");
  const [cursor, setCursor] = useState<Point>();
  const radius = tool === "road" ? 6 : tool === "cave" ? size / 1.2 : size / 2;

  function cancel() {
    active.current = null;
    setPreview("");
  }

  return (
    <g transform={`scale(${1 / units})`}>
      <rect
        className="landscape-input"
        width="1280"
        height="960"
        fill="transparent"
        style={{ cursor: "crosshair", touchAction: "none" }}
        onPointerDown={(e) => {
          if (!tool || e.button !== 0 || !e.isPrimary) return;
          const point = position(e);
          if (tool === "remove") {
            const strokes = removeAt(data.strokes, point);
            if (strokes !== data.strokes) onChange({ ...data, strokes });
            return;
          }
          e.currentTarget.setPointerCapture(e.pointerId);
          active.current = { kind: tool, radius, points: [point] };
          setCursor(point);
        }}
        onPointerMove={(e) => {
          if (!e.isPrimary) return;
          const point = position(e);
          setCursor(point);
          if (!active.current) return;
          appendPoint(active.current, point);
          setPreview(active.current.points.join(" "));
        }}
        onPointerUp={(e) => {
          const item = active.current;
          if (!item || !e.isPrimary) return;
          appendPoint(item, position(e));
          cancel();
          const strokes = [...data.strokes, item];
          if (strokes.length > maxStrokes || pointCount(strokes) > maxPoints) {
            onError(t("landLimit"));
            return;
          }
          onChange({ ...data, strokes });
        }}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
        onPointerLeave={() => setCursor(undefined)}
      />
      {preview && (
        <polyline
          points={preview}
          stroke="#594d2e"
          strokeOpacity="0.35"
          strokeWidth={radius * 2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          pointerEvents="none"
        />
      )}
      {cursor && (
        <circle
          cx={cursor[0]}
          cy={cursor[1]}
          r={tool === "remove" ? 9 : radius}
          fill="#fff5c633"
          stroke="#463e26"
          strokeDasharray={tool === "remove" ? "4 3" : undefined}
          pointerEvents="none"
        />
      )}
    </g>
  );
}
