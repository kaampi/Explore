import { createPortal } from "react-dom";
import { messengerMap } from "@library/examples/messengerMap";
import { useLanguageControls, useTranslate } from "../i18n/LanguageProvider";
import { AuthorThemePicker } from "../themes/AuthorThemePicker";
import type { PlayTheme } from "../themes/theme";
import { InteriorEditor } from "./InteriorEditor";
import {
  ensureInterior,
  interiorPlaceBrief,
  duplicateInteriorBuilding,
} from "../../library/interior";
import { applySettlement, settlementPiece, type SettlementPiece } from "../../library/settlement";
import { SettlementBuilder } from "./SettlementBuilder";
import { SettlementOverview, BuildingSymbol, hasStandaloneSymbol } from "./SettlementArtwork";
import { SettlementPlacement } from "./SettlementPlacement";
import { SettlementWorldContext } from "./SettlementWorldContext";
import { settlementWorldContext } from "@library/settlementContext";
import { settlementPlacementIssue } from "@library/settlementPlacement";
import { openGuide } from "../guide/GuidePanel";
import { RouteSketchInput } from "./RouteSketchInput";
import { PlaceBlueprintStudio } from "./PlaceBlueprintStudio";
import { Modal } from "../components/Modal";
import { instantiateBlueprint } from "@library/placeBlueprint";
import { brushPath, smoothBrushPath, editableContours, editContours } from "@library/forestBrush";
import type { TerrainBrushMode } from "./ForestBrush";
import { mapLabelIds } from "./mapDetail";
import {
  BrushTerrain,
  hasEditableOutline,
  ForestBrushInput,
  forestRoads,
  woodlandPaper,
} from "./ForestBrush";
import { Menu, type MenuItem } from "../components/Menu";
import { MapToolIcon } from "./MapToolIcon";
import { attachRoadJunction } from "@library/mapJunctions";
import { CrossingInformation } from "./CrossingInformation";
import { EncounterFields } from "./EncounterFields";
import { PlaceInformationFields, type PlaceInformation } from "./PlaceInformationFields";
import type { CharacterTemplate } from "@library/LibrarySchema";
import { PlayerMapPreview } from "./PlayerMapPreview";
import { rotatePoint } from "@library/mapGeometry";
import { findCrossings } from "@library/mapCrossings";
import { RouteDrawing } from "./RouteDrawing";
import { RouteSimplification } from "./RouteSimplification";
import { routePoints } from "@library/mapRoutes";
import { ShapeEditor, nodePosition } from "./ShapeEditor";
import { rectanglePoints, shapePath, splitEdge, type XY } from "@library/mapShapes";
import { applyMapScale, rescaleTravelTimes } from "@library/mapTravel";
import { generateMap, type MapType } from "@library/mapGenerator";
import { useMemo, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { IndexedDBRepository } from "@persistence/IndexedDBRepository";
import {
  newPlaceTemplate,
  newRealmTemplate,
  type RealmTemplate,
  type PlaceTemplate,
} from "@library/LibrarySchema";
import { WorldMapSchema, type WorldMap, type MapNode, mapBackgroundColor } from "@library/worldMap";
import "./worldMap.css";
const empty = (): WorldMap => ({ nodes: [], routes: [] });
export function WorldMapStudio({
  repo,
  initialWorldId,
  initialLevel = "",
  onDirtyChange,
  saveRef,
}: {
  repo: IndexedDBRepository;
  initialWorldId?: string;
  initialLevel?: string;
  onDirtyChange?: (dirty: boolean) => void;
  saveRef?: { current: (() => Promise<boolean>) | null };
}) {
  const t = useTranslate();
  const language = useLanguageControls()?.language ?? "en";
  const [terrainLayer, setTerrainLayer] = useState<SVGGElement | null>(null);
  const [settlementDraft, setSettlementDraft] = useState<{
      x: number;
      y: number;
      parentId: string;
    } | null>(null),
    [settlementName, setSettlementName] = useState("");
  const [showWorldContext, setShowWorldContext] = useState(true);
  const [placementTemplate, setPlacementTemplate] = useState<MapNode | null>(null);
  const [settlementBuilder, setSettlementBuilder] = useState(false),
    [settlementPlacement, setSettlementPlacement] = useState<SettlementPiece | null>(null);
  const [templatePosition, setTemplatePosition] = useState({ x: 50, y: 50 });
  const [templates, setTemplates] = useState(false),
    [templateDirty, setTemplateDirty] = useState(false);
  const menuScope = useRef<HTMLElement>(null);
  const [inspectorTab, setInspectorTab] = useState<"map" | "place">("map");
  const [protectedInteriorPlaces, setProtectedInteriorPlaces] = useState<string[] | null>(null);
  useEffect(() => {
    void repo
      .listCampaigns()
      .then((items) =>
        setProtectedInteriorPlaces(items.flatMap((c) => c.scenes.map((s) => s.placeId))),
      )
      .catch(() => {});
  }, [repo]);
  const [infoCharacters, setInfoCharacters] = useState<CharacterTemplate[]>([]);
  useEffect(() => {
    void repo
      .listCharacters()
      .then(setInfoCharacters)
      .catch(() => {});
  }, [repo]);
  const [entityPicker, setEntityPicker] = useState<{
    x: number;
    y: number;
    parentId?: string;
  } | null>(null);
  const [playerPreview, setPlayerPreview] = useState(false);
  const [showNames, setShowNames] = useState(true);
  const [canvasWidth, setCanvasWidth] = useState(800);
  const [zoom, setZoom] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const zoomValue = useRef(zoom),
    zoomScroll = useRef<{ left: number; top: number } | null>(null);
  function changeZoom(value: number, clientX?: number, clientY?: number) {
    const el = viewport.current,
      previous = zoomValue.current,
      next = Math.max(0.1, Math.min(4, value));
    if (next === previous) return;
    if (el) {
      const bounds = el.getBoundingClientRect(),
        x = clientX === undefined ? el.clientWidth / 2 : clientX - bounds.left - el.clientLeft,
        y = clientY === undefined ? el.clientHeight / 2 : clientY - bounds.top - el.clientTop;
      const ratio = next / previous;
      zoomScroll.current = {
        left: (el.scrollLeft + x) * ratio - x,
        top: (el.scrollTop + y) * ratio - y,
      };
    }
    zoomValue.current = next;
    setZoom(next);
  }
  useLayoutEffect(() => {
    zoomValue.current = zoom;
    const el = viewport.current,
      anchor = zoomScroll.current;
    if (el && anchor) {
      el.scrollLeft = anchor.left;
      el.scrollTop = anchor.top;
      zoomScroll.current = null;
    }
  }, [zoom]);
  const pan = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [brushMode, setBrushMode] = useState<TerrainBrushMode | null>(null);
  const brushes = [
    { mode: "forest", label: "Forest", action: "Paint Forest" },
    { mode: "clearing", label: "Clearing", action: "Paint Clearing" },
    { mode: "shrubs", label: t("mapShrubs"), action: t("mapPaintShrubs") },
    { mode: "field", label: t("mapField"), action: t("mapPaintField") },
    { mode: "lake", label: "Lake", action: "Paint Lake" },
    { mode: "low", label: "Low mountain", action: "Paint Low mountain" },
    { mode: "mid", label: "High mountain", action: "Paint High mountain" },
    { mode: "peak", label: "Snow peak", action: "Paint Snow peak" },
  ] as const;
  const [brushRadius, setBrushRadius] = useState(45);
  const [sketchMode, setSketchMode] = useState<"road" | "path" | null>(null),
    [autoJunctions, setAutoJunctions] = useState(true);
  const [brushPanel, setBrushPanel] = useState(false);
  const [spacePan, setSpacePan] = useState(false);
  const [panMode, setPanMode] = useState(false);
  const [newWorldName, setNewWorldName] = useState("");
  const [newWorldOpen, setNewWorldOpen] = useState(false);
  const [worlds, setWorlds] = useState<RealmTemplate[]>([]);
  const [places, setPlaces] = useState<PlaceTemplate[]>([]);
  const [worldId, setWorldId] = useState("");
  const [generateResidents, setGenerateResidents] = useState(false);
  const [worldTheme, setWorldTheme] = useState<PlayTheme | undefined>(undefined);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || playerPreview || !worldId) return;
      const t = e.target;
      if (
        t instanceof HTMLElement &&
        (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))
      )
        return;
      e.preventDefault();
      setSpacePan(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setSpacePan(false);
        pan.current = null;
      }
    };
    const blur = () => {
      setSpacePan(false);
      pan.current = null;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [playerPreview, worldId]);
  const [map, setMap] = useState<WorldMap>(empty);
  const [selected, setSelected] = useState("");
  const [level, setLevel] = useState("");
  function fitMap() {
    const el = viewport.current;
    let next = 1;
    if (el && el.clientWidth) {
      const limit = getComputedStyle(el).maxHeight,
        available = limit.endsWith("vh")
          ? (parseFloat(limit) * window.innerHeight) / 100
          : limit.endsWith("px")
            ? parseFloat(limit)
            : el.clientHeight;
      next = Math.max(
        0.1,
        Math.min(1, (available || el.clientWidth * 0.75) / (el.clientWidth * 0.75)),
      );
    }
    zoomScroll.current = null;
    zoomValue.current = next;
    setZoom(next);
    if (el) {
      el.scrollLeft = 0;
      el.scrollTop = 0;
    }
  }
  useLayoutEffect(() => {
    fitMap();
  }, [worldId, level]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [connect, setConnect] = useState("");
  const [crossingSelected, setCrossingSelected] = useState("");
  const [crossingMenu, setCrossingMenu] = useState<{
    id: string;
    routeId: string;
    riverId: string;
    x: number;
    y: number;
  } | null>(null);
  const [context, setContext] = useState<{
    x: number;
    y: number;
    mapX: number;
    mapY: number;
    nodeId?: string;
  } | null>(null);
  const [shapeEditing, setShapeEditing] = useState(false);
  const [edgeStart, setEdgeStart] = useState<{ id: string; point: XY } | null>(null);
  const [tool, setTool] = useState<"move" | "connect">("move");
  function activateTool(mode: "move" | "connect" | "nodes" | "pan") {
    setPlacementTemplate(null);
    setSettlementPlacement(null);
    setSketchMode(null);
    setBrushMode(null);
    setBrushPanel(false);
    setPanMode(mode === "pan");
    setShapeEditing(mode === "nodes");
    setTool(mode === "connect" ? "connect" : "move");
    setConnect("");
    setEdgeStart(null);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable ||
            ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(e.target.tagName))) ||
        (document.querySelector("dialog[open]") &&
          !(e.target instanceof Element && e.target.closest(".map-studio-window")))
      )
        return;
      const modes: Record<string, "move" | "connect" | "nodes" | "pan"> = {
        v: "move",
        c: "connect",
        n: "nodes",
        h: "pan",
      };
      const mode = modes[e.key.toLowerCase()];
      if (mode && !playerPreview) {
        e.preventDefault();
        activateTool(mode);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [playerPreview]);
  const [routeType, setRouteType] = useState<"road" | "path" | "bridge" | "ferry" | "boat">("road");
  const [exitTarget, setExitTarget] = useState("");
  const [routeSelected, setRouteSelected] = useState("");
  const [routeControls, setRouteControls] = useState<SVGGElement | null>(null);
  const rotating = useRef<{ id: string; start: number; rotation: number } | null>(null);
  const resize = useRef<{ id: string; left: number; top: number; snapshot: WorldMap } | null>(null);
  const drag = useRef<{ id: string; offsetX: number; offsetY: number; snapshot: WorldMap } | null>(
    null,
  );
  useEffect(() => {
    void Promise.all([repo.listRealms(), repo.listPlaces()])
      .then(([w, p]) => {
        setWorlds(w);
        setPlaces(p);
        const chosen = w.find((item) => item.id === initialWorldId) ?? w[0];
        if (chosen) {
          setWorldId(chosen.id);
          setMap(chosen.worldMap ?? empty());
          setGenerateResidents(chosen.openWorld?.generateResidents ?? false);
          setWorldTheme(chosen.theme);
          setLevel(initialLevel);
        }
      })
      .catch((e) => setMessage(String(e)));
  }, [repo]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    if (dirty) window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (e.altKey && brushMode) {
        e.preventDefault();
        setBrushRadius((v) => Math.max(8, Math.min(120, v + (e.deltaY < 0 ? 4 : -4))));
        return;
      }
      if (!e.ctrlKey) return;
      e.preventDefault();
      changeZoom(zoomValue.current + (e.deltaY < 0 ? 0.25 : -0.25), e.clientX, e.clientY);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [worldId, brushMode]);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setCanvasWidth(el.clientWidth || 800));
    observer.observe(el);
    return () => observer.disconnect();
  }, [worldId]);
  const controlScale = 800 / (canvasWidth * zoom);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (saveRef) saveRef.current = save;
  });
  const node = map.nodes.find((n) => n.id === selected);
  const crossings = findCrossings(map);
  const activeCrossing = crossings.find((c) => c.id === crossingSelected);
  useEffect(() => {
    if (selected || routeSelected) setCrossingSelected("");
  }, [selected, routeSelected]);
  const areaFill = (n: MapNode) => {
    const patterns: Record<string, string> = {
      rapids: "rapids-strokes",
      ford: "area-ford",
      waterfall: "area-waterfall",
      "calm water": "area-calm",
      "dense woodland": "area-thicket",
      marsh: "area-marsh",
    };
    return patterns[n.kind.toLowerCase()]
      ? "url(#" + patterns[n.kind.toLowerCase()] + ")"
      : n.kind.toLowerCase() === "clearing"
        ? "#e4dbad"
        : (n.color ?? "#c6d5bb");
  };
  const landMask = (n: MapNode) =>
    ["forest", "shrubs", "field", "mountain", "settlement", "building"].includes(
      n.kind.toLowerCase(),
    )
      ? "url(#land-mask-" + n.id + ")"
      : n.isArea && map.nodes.find((p) => p.id === n.parentId)?.kind.toLowerCase() === "forest"
        ? "url(#land-mask-" + n.id + ")"
        : undefined;
  const linkedPlace = places.find((p) => p.id === node?.placeId);
  const infoValue: PlaceInformation = {
    encounter: node?.encounter,
    images:
      node?.images ??
      [
        node?.imageDataUrl ?? linkedPlace?.imageDataUrl,
        ...(linkedPlace?.gallery ?? []).map((p) => p.imageDataUrl),
      ].filter((src): src is string => Boolean(src)),
    name: node?.name ?? "",
    intro: node?.intro ?? linkedPlace?.note ?? "",
    description: node?.description ?? linkedPlace?.brief ?? "",
    instructions: node?.instructions ?? "",
    imageDataUrl: node?.imageDataUrl ?? linkedPlace?.imageDataUrl ?? "",
    audioDataUrl: node?.audioDataUrl ?? linkedPlace?.audioDataUrl ?? "",
    lighting: node?.lighting ?? linkedPlace?.lighting ?? "",
    noise: node?.noise ?? linkedPlace?.noise ?? "",
    population: node?.population ?? "",
    factionIds: node?.factionIds,
    characterIds: node?.characterIds ?? [],
  };
  const isWater = (n: MapNode) => ["river", "lake"].includes(n.kind.toLowerCase());
  const visible = map.nodes
    .filter(
      (n) =>
        (n.parentId ?? "") === level ||
        (n.isArea &&
          map.nodes.some(
            (parent) => parent.id === n.parentId && (parent.parentId ?? "") === level,
          )),
    )
    .sort((a, b) => Number(Boolean(a.isArea)) - Number(Boolean(b.isArea)));
  const outlinedTerrain =
    node && hasEditableOutline(node) && visible.includes(node) ? node : undefined;
  const paintingOutline = outlinedTerrain && brushMode === outlinedTerrain.kind.toLowerCase();
  const editingOutline = shapeEditing || paintingOutline ? outlinedTerrain : undefined;
  const contours = useMemo(
    () => (editingOutline ? editableContours(editingOutline) : []),
    [editingOutline],
  );
  const corridors = visible.some(hasEditableOutline) ? forestRoads(visible, map.routes) : "";
  const paper = woodlandPaper(visible);
  const selectedRoute = map.routes.find((r) => r.id === routeSelected),
    routeFrom = map.nodes.find((n) => n.id === selectedRoute?.from),
    routeTo = map.nodes.find((n) => n.id === selectedRoute?.to);
  const detailScale = (canvasWidth * zoom) / 800;
  const labelIds = mapLabelIds(visible, detailScale, selected);
  function update(next: WorldMap) {
    for (const n of next.nodes) {
      if (!n.placementRule) continue;
      const old = map.nodes.find((o) => o.id === n.id);
      if (
        old &&
        ["x", "y", "width", "height", "rotation", "parentId", "shape"].every(
          (key) => old[key as keyof MapNode] === n[key as keyof MapNode],
        )
      )
        continue;
      const issue = settlementPlacementIssue(next, n.parentId ?? "", n);
      if (issue) {
        setMessage(issue);
        return;
      }
    }
    const type =
      (level ? next.nodes.find((n) => n.id === level)?.contentType : next.mapType) ??
      (level ? "settlement" : "world");
    const scale =
      (level ? next.nodes.find((n) => n.id === level)?.minutesPerCell : next.minutesPerCell) ??
      (type === "world" ? 1440 : 5);
    const scaled = level
      ? {
          ...next,
          nodes: next.nodes.map((n) => (n.id === level ? { ...n, minutesPerCell: scale } : n)),
        }
      : { ...next, minutesPerCell: scale };
    setMap(applyMapScale(scaled, level, scale));
    setDirty(true);
    setMessage("");
  }
  function patch(change: Partial<MapNode>) {
    const next = {
      ...map,
      nodes: map.nodes.map((n) => (n.id === selected ? { ...n, ...change } : n)),
    };
    if ("parentId" in change) {
      const check = WorldMapSchema.safeParse(next);
      if (!check.success) {
        setMessage("A place cannot be put inside itself or one of its contents.");
        return;
      }
    }
    update("x" in change || "y" in change ? rescaleTravelTimes(map, next) : next);
  }
  function chooseWorld(id: string) {
    if (dirty && !confirm("Discard unsaved map changes?")) return;
    setWorldId(id);
    setMap(worlds.find((w) => w.id === id)?.worldMap ?? empty());
    setGenerateResidents(worlds.find((w) => w.id === id)?.openWorld?.generateResidents ?? false);
    setWorldTheme(worlds.find((w) => w.id === id)?.theme);
    setLevel("");
    setSelected("");
    setDirty(false);
    setMessage("");
  }
  useEffect(() => {
    setSettlementPlacement(null);
    setSettlementBuilder(false);
    setBrushMode(null);
    setRouteSelected("");
    setConnect("");
    setEdgeStart(null);
    setShapeEditing(false);
  }, [level, worldId]);
  function finishEdge(id: string, point: XY) {
    if (!edgeStart || edgeStart.id === id) return;
    update({
      ...map,
      routes: [
        ...map.routes,
        {
          id: crypto.randomUUID(),
          from: edgeStart.id,
          to: id,
          fromAnchor: edgeStart.point,
          toAnchor: point,
          type: routeType,
          mode:
            mapType === "interior"
              ? "Door"
              : routeType === "boat" || routeType === "ferry"
                ? "Boat"
                : "Walk",
          duration: mapType === "interior" ? "A few steps" : "",
          access: "open",
          bothWays: true,
        },
      ],
    });
    setEdgeStart(null);
  }
  function connectRoad(routeId: string, point: XY, newStart = false) {
    try {
      const startId = newStart ? "" : (edgeStart?.id ?? connect);
      const attached = attachRoadJunction(map, routeId, point, startId || undefined);
      let next = attached.map;
      if (
        startId &&
        startId !== attached.nodeId &&
        !next.routes.some(
          (r) =>
            (r.from === startId && r.to === attached.nodeId) ||
            (r.bothWays && r.to === startId && r.from === attached.nodeId),
        )
      ) {
        next = {
          ...next,
          routes: [
            ...next.routes,
            {
              id: crypto.randomUUID(),
              from: startId,
              to: attached.nodeId,
              ...(!newStart && edgeStart ? { fromAnchor: edgeStart.point } : {}),
              toAnchor: { x: 0.5, y: 0.5 },
              type: routeType,
              mode: routeType === "boat" || routeType === "ferry" ? "Boat" : "Walk",
              duration: "",
              access: "open",
              bothWays: true,
            },
          ],
        };
      }
      update(next);
      setSelected(attached.nodeId);
      setRouteSelected("");
      setEdgeStart(null);
      setConnect(startId ? "" : attached.nodeId);
      setMessage(
        startId
          ? "Routes connected at a junction. Save the map to use it in travel."
          : "Junction selected. Click another road, path or place to connect it.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not connect the routes.");
    }
  }
  function selectPlace(id: string) {
    setRouteSelected("");
    setSelected(id);
    if (tool !== "connect") return;
    if (!connect) {
      setConnect(id);
      return;
    }
    if (connect === id) {
      setConnect("");
      return;
    }
    if (
      !map.routes.some(
        (r) =>
          (r.from === connect && r.to === id) || (r.bothWays && r.from === id && r.to === connect),
      )
    )
      update({
        ...map,
        routes: [
          ...map.routes,
          {
            id: crypto.randomUUID(),
            from: connect,
            to: id,
            type: routeType,
            mode:
              mapType === "interior"
                ? "Door"
                : routeType === "boat" || routeType === "ferry"
                  ? "Boat"
                  : "Walk",
            duration: mapType === "interior" ? "A few steps" : "",
            access: "open",
            bothWays: true,
          },
        ],
      });
    setConnect("");
  }
  function removeMapPlace(id: string) {
    if (map.nodes.some((n) => n.parentId === id)) {
      setMessage("Move or remove this place’s contents first.");
      return;
    }
    update({
      ...map,
      nodes: map.nodes.filter((n) => n.id !== id),
      routes: map.routes.filter((r) => r.from !== id && r.to !== id),
    });
    setSelected("");
    setContext(null);
  }
  /** What the right-click menu holds: for a place on the map, or for the empty map. */
  function placeMenuItems(menu: NonNullable<typeof context>): MenuItem[] {
    const nodeId = menu.nodeId;
    const node = nodeId ? map.nodes.find((n) => n.id === nodeId) : undefined;
    if (!nodeId || !node) {
      return [
        {
          label: "Add from template…",
          onSelect: () => {
            setTemplatePosition({
              x: Math.max(5, Math.min(95, menu.mapX)),
              y: Math.max(5, Math.min(95, menu.mapY)),
            });
            setTemplates(true);
          },
        },
        {
          label: mapType === "world" ? "Add map entity" : "Add place",
          onSelect: () => {
            const x = Math.max(10, Math.min(90, menu.mapX)),
              y = Math.max(10, Math.min(90, menu.mapY));
            if (mapType === "world") setEntityPicker({ x, y });
            else add("Place", "New place", x, y);
          },
        },
        {
          kind: "color",
          label: "Change background color",
          ariaLabel: "Map background color",
          value: mapBackgroundColor(map, level),
          onChange: (value) =>
            update(
              level
                ? {
                    ...map,
                    nodes: map.nodes.map((n) =>
                      n.id === level ? { ...n, mapBackground: value } : n,
                    ),
                  }
                : { ...map, background: value },
            ),
        },
      ];
    }
    const isSettlement = node.kind.toLowerCase() === "settlement";
    return [
      ...(mapType === "world" && !isSettlement
        ? [
            {
              label: "Build settlement here…",
              onSelect: () => startSettlementAt(menu.mapX, menu.mapY),
            },
          ]
        : []),
      ...(isSettlement
        ? [
            {
              label: "Build settlement…",
              onSelect: () => {
                setLevel(nodeId);
                setSelected("");
              },
            },
          ]
        : []),
      ...(!autoSettlement(node)
        ? [
            {
              label: "Edit shape",
              onSelect: () => {
                setSelected(nodeId);
                setShapeEditing(true);
                setTool("move");
              },
            },
          ]
        : []),
      {
        label: "Add subarea",
        onSelect: () => setEntityPicker({ x: node.x, y: node.y, parentId: node.id }),
      },
      {
        kind: "color",
        label: "Change color",
        ariaLabel: "Place color",
        value: node.color ?? "#d7dfca",
        onChange: (value) =>
          update({
            ...map,
            nodes: map.nodes.map((n) => (n.id === nodeId ? { ...n, color: value } : n)),
          }),
      },
      {
        label: "Duplicate",
        onSelect: () => {
          if (node.interior) {
            const next = duplicateInteriorBuilding(map, node.id);
            update(next);
            setSelected(next.nodes[map.nodes.length]!.id);
            return;
          }
          const id = crypto.randomUUID();
          const copy = {
            ...structuredClone(node),
            id,
            placeId: id,
            name: node.name + " (copy)",
            x: Math.min(90, node.x + 5),
            y: Math.min(90, node.y + 5),
          };
          update({ ...map, nodes: [...map.nodes, copy] });
          setSelected(id);
        },
      },
      { kind: "separator" },
      { label: "Delete", danger: true, onSelect: () => removeMapPlace(nodeId) },
    ];
  }
  function subareaTypes(parentId: string): string[] {
    const kind = map.nodes.find((n) => n.id === parentId)?.kind.toLowerCase();
    if (kind === "river") return ["Ford", "Rapids", "Waterfall", "Calm water"];
    if (kind === "lake") return ["Calm water", "Marsh"];
    if (kind === "forest" || kind === "dense woodland")
      return ["Dense woodland", "Clearing", "Marsh"];
    return ["Area"];
  }
  function createEntity(kind: string) {
    if (kind === "Settlement" && entityPicker) {
      startSettlementAt(entityPicker.x, entityPicker.y, entityPicker.parentId ?? level);
      setEntityPicker(null);
      return;
    }
    if (!entityPicker) return;
    const id = crypto.randomUUID();
    const forest = [
      { x: 0.08, y: 0.3 },
      { x: 0.25, y: 0.08 },
      { x: 0.55, y: 0.04 },
      { x: 0.84, y: 0.15 },
      { x: 0.96, y: 0.45 },
      { x: 0.87, y: 0.78 },
      { x: 0.6, y: 0.95 },
      { x: 0.28, y: 0.86 },
      { x: 0.05, y: 0.62 },
    ];
    const river = [
      { x: 0, y: 0.22 },
      { x: 0.25, y: 0.4 },
      { x: 0.55, y: 0.18 },
      { x: 0.8, y: 0.53 },
      { x: 1, y: 0.7 },
      { x: 1, y: 0.9 },
      { x: 0.77, y: 0.73 },
      { x: 0.53, y: 0.38 },
      { x: 0.23, y: 0.6 },
      { x: 0, y: 0.42 },
    ];
    const raw = entityPicker.parentId
      ? forest
      : kind === "Forest" || kind === "Lake" || kind === "Settlement"
        ? forest
        : kind === "River"
          ? river
          : kind === "Point of Interest"
            ? Array.from({ length: 12 }, (_, i) => ({
                x: 0.5 + Math.cos((i * Math.PI) / 6) * 0.5,
                y: 0.5 + Math.sin((i * Math.PI) / 6) * 0.5,
              }))
            : undefined;
    const shape = raw?.map((p, i) => {
      const before = raw[(i + raw.length - 1) % raw.length]!,
        after = raw[(i + 1) % raw.length]!;
      return {
        ...p,
        mode: "smooth" as const,
        incoming: { x: p.x - (after.x - before.x) / 6, y: p.y - (after.y - before.y) / 6 },
        outgoing: { x: p.x + (after.x - before.x) / 6, y: p.y + (after.y - before.y) / 6 },
      };
    });
    const n: MapNode = {
      id,
      placeId: id,
      name: "New " + kind.toLowerCase(),
      kind,
      x: entityPicker.x,
      y: entityPicker.y,
      width:
        kind === "Point of Interest"
          ? 3
          : entityPicker.parentId
            ? 10
            : kind === "River"
              ? 40
              : kind === "Forest" || kind === "Lake"
                ? 25
                : 15,
      height:
        kind === "Point of Interest"
          ? 4
          : entityPicker.parentId
            ? 8
            : kind === "River"
              ? 18
              : kind === "Forest" || kind === "Lake"
                ? 25
                : 10,
      description: "",
      population: "",
      characterIds: [],
      ...(entityPicker.parentId
        ? {
            parentId: entityPicker.parentId,
            isArea: true,
            passage: (["Rapids", "Dense woodland"].includes(kind) ? "difficult" : "normal") as
              "difficult" | "normal",
            travelMultiplier: ["Rapids", "Dense woodland"].includes(kind) ? 2 : 1,
            color:
              kind === "Clearing" ? "#e4dbad" : kind === "Dense woodland" ? "#9cb98b" : "#8db9ce",
          }
        : level
          ? { parentId: level }
          : {}),
      ...(shape ? { shape } : {}),
      ...(kind === "River" || kind === "Lake"
        ? { color: "#aacfdc" }
        : kind === "Forest"
          ? { color: "#c4d7b0" }
          : kind === "Settlement"
            ? { color: "#dec5a4" }
            : kind === "Point of Interest"
              ? { color: "#bd9260" }
              : {}),
      ...(kind === "Building" ? { entrance: "open" as const } : {}),
      contentType:
        kind === "Settlement" ? "settlement" : kind === "Building" ? "interior" : "world",
    };
    update({ ...map, nodes: [...map.nodes, n] });
    setSelected(id);
    setEntityPicker(null);
  }
  function add(
    kind = "Point of Interest",
    name = "New place",
    x = 30 + Math.random() * 40,
    y = 25 + Math.random() * 50,
  ) {
    const id = crypto.randomUUID();
    const n: MapNode = {
      id,
      placeId: id,
      name,
      kind: mapType === "interior" ? "Room" : kind,
      ...(mapType !== "interior" && kind === "Building" ? { entrance: "open" as const } : {}),
      x,
      y,
      ...(mapType === "interior" ? { width: 40, height: 35 } : {}),
      description: "",
      population: "",
      characterIds: [],
      ...(level ? { parentId: level } : {}),
    };
    update({ ...map, nodes: [...map.nodes, n] });
    setSelected(id);
  }
  const distanceScale = level
    ? map.nodes.find((n) => n.id === level)?.distanceScale
    : map.distanceScale;
  function setDistanceScale(value: WorldMap["distanceScale"]) {
    update(
      level
        ? {
            ...map,
            nodes: map.nodes.map((n) => (n.id === level ? { ...n, distanceScale: value } : n)),
          }
        : { ...map, distanceScale: value },
    );
  }
  const minutesPerCell =
    (level ? map.nodes.find((n) => n.id === level)?.minutesPerCell : map.minutesPerCell) ??
    ((level ? map.nodes.find((n) => n.id === level)?.contentType : map.mapType) === "world" ||
    (!level && !map.mapType)
      ? 1440
      : 5);
  const mapType: MapType =
    (level ? map.nodes.find((n) => n.id === level)?.contentType : map.mapType) ??
    (level ? "settlement" : "world");
  const worldContext = mapType === "settlement" ? settlementWorldContext(map, level) : null;
  function setMapType(type: MapType) {
    if (visible.length) {
      setMessage("Choose the type, then generate a replacement layout to apply its geometry.");
    }
    update(
      level
        ? {
            ...map,
            nodes: map.nodes.map((n) => (n.id === level ? { ...n, contentType: type } : n)),
          }
        : { ...map, mapType: type },
    );
  }
  function placeSettlementPiece(piece: SettlementPiece) {
    activateTool("move");
    setSettlementPlacement(piece);
  }
  function startSettlementAt(x: number, y: number, parentId = level) {
    activateTool("move");
    setContext(null);
    setSettlementName("");
    setSettlementDraft({
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
      parentId,
    });
  }
  function buildSettlement() {
    if (!settlementDraft || !settlementName.trim()) return;
    const n = {
      ...settlementPiece(
        "settlement",
        settlementDraft.parentId,
        settlementDraft.x,
        settlementDraft.y,
      ),
      name: settlementName.trim(),
    };
    update({ ...map, nodes: [...map.nodes, n] });
    setSettlementDraft(null);
    setSelected("");
    setLevel(n.id);
  }
  const autoSettlement = (n: MapNode) =>
    n.kind.toLowerCase() === "settlement" &&
    (n.settlementMarker || n.useSettlementLayout !== false);
  function generate() {
    if (mapType === "settlement") {
      if (map.nodes.some((n) => (n.parentId ?? "") === level)) {
        setMessage("Generate a starting layout in an empty settlement. Existing places are kept.");
        return;
      }
      setSettlementBuilder(true);
      return;
    }
    if (
      visible.length &&
      !confirm("Replace this level and all its nested map contents? Library places are kept.")
    )
      return;
    const removed = new Set(visible.map((n) => n.id));
    let count = -1;
    while (count !== removed.size) {
      count = removed.size;
      for (const n of map.nodes) if (n.parentId && removed.has(n.parentId)) removed.add(n.id);
    }
    const generated = generateMap(mapType, level || undefined);
    update({
      ...map,
      nodes: [...map.nodes.filter((n) => !removed.has(n.id)), ...generated.nodes],
      routes: [
        ...map.routes.filter((r) => !removed.has(r.from) && !removed.has(r.to)),
        ...generated.routes,
      ],
    });
    setSelected(generated.nodes[0]!.id);
  }
  async function save() {
    setBusy(true);
    try {
      const valid = WorldMapSchema.parse(map);
      const fresh = await repo.listRealms();
      const world = fresh.find((w) => w.id === worldId);
      if (!world) throw Error("Choose a saved world first.");
      const allPlaces = await repo.listPlaces();
      for (const n of valid.nodes) {
        if (!n.placeId || n.isJunction) continue;
        const old = allPlaces.find((p) => p.id === n.placeId);
        if (old && old.realmId !== worldId) throw Error("A linked place belongs to another world.");
        if (!old)
          await repo.savePlace(
            newPlaceTemplate({
              id: n.placeId,
              realmId: worldId,
              name: n.name,
              note: n.intro ?? n.description,
              brief: interiorPlaceBrief(valid, n.id) ?? n.description,
              ...(n.imageDataUrl
                ? { imageDataUrl: n.imageDataUrl, thumbDataUrl: n.imageDataUrl }
                : {}),
              ...(n.images
                ? {
                    gallery: n.images
                      .slice(1)
                      .map((imageDataUrl) => ({ imageDataUrl, thumbDataUrl: imageDataUrl })),
                  }
                : {}),
              ...(n.audioDataUrl ? { audioDataUrl: n.audioDataUrl } : {}),
              lighting: n.lighting ?? "",
              noise: n.noise ?? "",
            }),
          );
        else
          await repo.savePlace({
            ...old,
            name: n.name,
            ...(n.intro !== undefined ? { note: n.intro } : {}),
            brief: n.description,
            ...(n.imageDataUrl !== undefined ? { imageDataUrl: n.imageDataUrl } : {}),
            ...(n.images
              ? {
                  gallery: n.images
                    .slice(1)
                    .map((imageDataUrl) => ({ imageDataUrl, thumbDataUrl: imageDataUrl })),
                }
              : {}),
            ...(n.audioDataUrl !== undefined ? { audioDataUrl: n.audioDataUrl } : {}),
            ...(n.lighting !== undefined ? { lighting: n.lighting } : {}),
            ...(n.noise !== undefined ? { noise: n.noise } : {}),
            updatedAt: new Date().toISOString(),
          });
      }
      const { openWorld: _openWorld, ...worldWithoutOpenWorld } = world;
      delete worldWithoutOpenWorld.theme;
      const saved = {
        ...worldWithoutOpenWorld,
        ...(worldTheme ? { theme: worldTheme } : {}),
        ...(generateResidents ? { openWorld: { generateResidents: true } } : {}),
        worldMap: valid,
        updatedAt: new Date().toISOString(),
      };
      await repo.saveRealm(saved);
      setWorlds(fresh.map((w) => (w.id === worldId ? saved : w)));
      setPlaces(await repo.listPlaces());
      setDirty(false);
      setMessage(
        "Map saved. Start a new conversation in this world to use its geography as AI context.",
      );
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function createWorld() {
    const name = newWorldName;
    if (!name?.trim()) return;
    if (dirty && !confirm("Discard unsaved map changes?")) return;
    setBusy(true);
    try {
      const w = newRealmTemplate({ name: name.trim(), note: "", source: "player" });
      await repo.saveRealm(w);
      setNewWorldOpen(false);
      setNewWorldName("");
      setWorlds([...worlds, w]);
      setWorldId(w.id);
      setMap(empty());
      setGenerateResidents(false);
      setDirty(false);
      setLevel("");
      setSelected("");
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  const interiorBuilding = map.nodes.find((n) => n.id === level && n.interior);
  useEffect(() => {
    const building = map.nodes.find((n) => n.id === level);
    if (
      !building ||
      building.kind.toLowerCase() !== "building" ||
      building.interior?.sizeMeters ||
      (!building.interior && map.nodes.some((n) => n.parentId === level))
    )
      return;
    try {
      const next = ensureInterior(map, level);
      if (next !== map) update(next);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  }, [worldId, level, map]);
  const ancestors: MapNode[] = [];
  let ancestor = map.nodes.find((n) => n.id === level);
  const seen = new Set<string>();
  while (ancestor && !seen.has(ancestor.id)) {
    seen.add(ancestor.id);
    ancestors.unshift(ancestor);
    ancestor = map.nodes.find((n) => n.id === ancestor?.parentId);
  }
  return (
    <section ref={menuScope} className="world-map">
      <header className="world-map__heading">
        <div>
          <span className="world-map__eyebrow">YOUR WORLD, CONNECTED</span>
          <h2>Map studio</h2>
          <p>Shape your places. Connect the journey.</p>
        </div>
        <span className={"world-map__save-state" + (dirty ? " is-dirty" : "")}>
          {dirty ? "Unsaved changes" : "All changes saved"}
        </span>
      </header>
      {settlementDraft && (
        <Modal title="Build settlement here" onClose={() => setSettlementDraft(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              buildSettlement();
            }}
          >
            <p>
              The world map marks the location. Build streets and houses on the settlement’s own
              map; the marker does not set its geographic size.
            </p>
            <label>
              Settlement name
              <input
                autoFocus
                value={settlementName}
                placeholder="Name your village or city"
                onChange={(e) => setSettlementName(e.target.value)}
              />
            </label>
            <div className="world-map__toolbar">
              <button type="submit" disabled={!settlementName.trim()}>
                Build settlement
              </button>
              <button type="button" onClick={() => setSettlementDraft(null)}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}
      {templates && (
        <Modal
          title="Location templates"
          wide
          onClose={() => {
            if (!templateDirty || confirm("Discard unsaved template changes?")) {
              setTemplates(false);
              setTemplateDirty(false);
            }
          }}
        >
          <PlaceBlueprintStudio
            repo={repo}
            onDirtyChange={setTemplateDirty}
            onUse={(t) => {
              const n = { ...instantiateBlueprint(t, level || undefined), ...templatePosition };
              if (n.placementRule) {
                setTemplates(false);
                setTemplateDirty(false);
                activateTool("move");
                setPlacementTemplate(n);
                setSettlementPlacement("docks");
                return;
              }
              update({ ...map, nodes: [...map.nodes, n] });
              setSelected(n.id);
              setTemplates(false);
              setTemplateDirty(false);
              activateTool("move");
            }}
          />
        </Modal>
      )}
      <fieldset disabled={busy}>
        <div className="world-map__toolbar world-map__worldbar">
          <label>
            World{" "}
            <select value={worldId} onChange={(e) => chooseWorld(e.target.value)}>
              <option value="">Choose a world</option>
              {worlds.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          {worldId && (
            <details className="world-map__settings world-map__settings--header">
              <summary>World settings</summary>
              <div className="world-map__toolbar">
                <label title="When someone explores this world on its map, the story AI can give a place with no people a couple of ordinary residents to talk to. They carry nothing, hand out nothing and cannot be fought; they are only someone to talk to.">
                  <input
                    type="checkbox"
                    checked={generateResidents}
                    onChange={(e) => {
                      setGenerateResidents(e.target.checked);
                      setDirty(true);
                    }}
                  />{" "}
                  Let the AI invent residents for empty places
                </label>
                <AuthorThemePicker
                  value={worldTheme}
                  hint={t("atWorldHint")}
                  onChange={(theme) => {
                    setWorldTheme(theme);
                    setDirty(true);
                  }}
                />
                <label>
                  Map type{" "}
                  <select value={mapType} onChange={(e) => setMapType(e.target.value as MapType)}>
                    <option value="world">World / region</option>
                    <option value="settlement">Village / city</option>
                    <option value="interior">House / interior</option>
                  </select>
                </label>
                <label>
                  Scale mode
                  <select
                    value={distanceScale ? "distance" : "time"}
                    onChange={(e) =>
                      setDistanceScale(
                        e.target.value === "distance"
                          ? {
                              value: 1,
                              unit: mapType === "world" ? "km" : "m",
                              kmPerUnit: mapType === "world" ? 1 : 0.001,
                            }
                          : undefined,
                      )
                    }
                  >
                    <option value="distance">Distance per grid cell</option>
                    <option value="time">Time per grid cell (legacy)</option>
                  </select>
                </label>
                {distanceScale ? (
                  <>
                    <label>
                      Distance per grid cell
                      <input
                        type="number"
                        min="0.001"
                        step="any"
                        value={distanceScale.value}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          if (value > 0) setDistanceScale({ ...distanceScale, value });
                        }}
                      />
                    </label>
                    <label>
                      Unit
                      <input
                        value={distanceScale.unit}
                        onChange={(e) => {
                          if (e.target.value)
                            setDistanceScale({ ...distanceScale, unit: e.target.value });
                        }}
                      />
                    </label>
                    <label>
                      km per unit
                      <input
                        type="number"
                        min="0.000001"
                        step="any"
                        value={distanceScale.kmPerUnit}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          if (value > 0) setDistanceScale({ ...distanceScale, kmPerUnit: value });
                        }}
                      />
                    </label>
                  </>
                ) : (
                  <label>
                    {mapType === "world" ? "Days per grid cell" : "Minutes per grid cell"}{" "}
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      placeholder="Not set"
                      value={
                        minutesPerCell === undefined
                          ? ""
                          : Number((minutesPerCell / (mapType === "world" ? 1440 : 1)).toFixed(6))
                      }
                      onChange={(e) => {
                        const value = e.target.value
                          ? Number(e.target.value) * (mapType === "world" ? 1440 : 1)
                          : undefined;
                        if (value !== undefined && (!Number.isFinite(value) || value <= 0)) return;
                        update(
                          level
                            ? {
                                ...map,
                                nodes: map.nodes.map((n) =>
                                  n.id === level ? { ...n, minutesPerCell: value } : n,
                                ),
                              }
                            : { ...map, minutesPerCell: value },
                        );
                      }}
                    />
                  </label>
                )}
                <button disabled={!!interiorBuilding} onClick={generate}>
                  Generate{" "}
                  {mapType === "world"
                    ? "regions"
                    : mapType === "settlement"
                      ? "settlement"
                      : "rooms"}
                </button>
                <label>
                  Add existing place{" "}
                  <select
                    value=""
                    onChange={(e) => {
                      const p = places.find((p) => p.id === e.target.value);
                      if (!p) return;
                      const id = crypto.randomUUID();
                      update({
                        ...map,
                        nodes: [
                          ...map.nodes,
                          {
                            id,
                            placeId: p.id,
                            name: p.name,
                            kind: "Place",
                            x: 50,
                            y: 50,
                            description: p.brief ?? p.note,
                            population: "",
                            characterIds: [],
                            ...(level ? { parentId: level } : {}),
                          },
                        ],
                      });
                      setSelected(id);
                    }}
                  >
                    <option value="">Choose…</option>
                    {places
                      .filter(
                        (p) => p.realmId === worldId && !map.nodes.some((n) => n.placeId === p.id),
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            </details>
          )}
          {worldId && (
            <button
              type="button"
              aria-pressed={playerPreview}
              onClick={() => setPlayerPreview((v) => !v)}
            >
              {playerPreview ? "Back to editor" : "Preview player map"}
            </button>
          )}
          <button type="button" className="setup-text-btn" onClick={() => openGuide("map-start")}>
            Map Studio guide
          </button>
          <button onClick={() => setNewWorldOpen(true)}>New world</button>
          <button
            className="world-map__primary"
            disabled={!worldId || !dirty}
            onClick={() => void save()}
          >
            Save map{dirty ? " *" : ""}
          </button>
        </div>
        {settlementBuilder && (
          <SettlementBuilder
            worldMap={map}
            showWorldContext={showWorldContext}
            name={
              level
                ? (map.nodes.find((n) => n.id === level)?.name ?? "Settlement")
                : (worlds.find((w) => w.id === worldId)?.name ?? "Settlement")
            }
            parentId={level}
            onClose={() => setSettlementBuilder(false)}
            onUse={(layout) => {
              try {
                update(applySettlement(map, level, layout));
                setSelected("");
                setSettlementBuilder(false);
              } catch (error) {
                setMessage(error instanceof Error ? error.message : String(error));
              }
            }}
          />
        )}
        {worldId && !playerPreview && mapType === "world" && (
          <div className="settlement-tools">
            <button type="button" onClick={() => placeSettlementPiece("settlement")}>
              ＋ Settlement
            </button>
            {!level && !map.nodes.length && (
              <button
                type="button"
                onClick={() => {
                  const sample = messengerMap(language);
                  update({ ...map, ...sample });
                  activateTool("nodes");
                  selectPlace(sample.nodes[0]!.id);
                }}
              >
                {t("mapMessenger")}
              </button>
            )}
            <span>
              Right-click the map → Build settlement here… Place its location, then build streets
              and houses inside.
            </span>
          </div>
        )}
        {worldId && !playerPreview && mapType === "settlement" && (
          <div className="settlement-tools" role="toolbar" aria-label="Settlement building tools">
            <button
              type="button"
              onClick={() => generate()}
              disabled={map.nodes.some((n) => (n.parentId ?? "") === level)}
            >
              Generate layout…
            </button>
            <div className="settlement-tools__pieces">
              {(["cottage", "longhouse", "townhouse", "inn"] as const).map((piece) => (
                <button
                  type="button"
                  key={piece}
                  aria-label={"Place " + piece}
                  aria-pressed={settlementPlacement === piece}
                  onClick={() => placeSettlementPiece(piece)}
                >
                  <img src={"/map-assets/houses/" + piece + ".svg"} alt="" />
                  <span>
                    {piece === "townhouse"
                      ? "Townhouse"
                      : piece === "longhouse"
                        ? "Longhouse"
                        : piece === "cottage"
                          ? "Cottage"
                          : "Inn"}
                  </span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => placeSettlementPiece("square")}>
              ＋ Square
            </button>
            <label>
              Objects
              <select
                aria-label="Settlement object"
                value=""
                onChange={(e) => {
                  if (e.target.value) placeSettlementPiece(e.target.value as SettlementPiece);
                }}
              >
                <option value="">Choose an object…</option>
                <option value="fields">Fields</option>
                <option value="cattle">Cattle pasture</option>
                <option value="well">Well</option>
                <option value="docks">Docks · shoreline</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                setTemplatePosition({ x: 50, y: 50 });
                setTemplates(true);
              }}
            >
              From template…
            </button>
            <span>
              {map.nodes.some((n) => (n.parentId ?? "") === level)
                ? "Move and rename places, draw streets with Road / Path, or open a building’s contents."
                : "Generate a starting layout, or place buildings by hand."}
            </span>
          </div>
        )}
        {worldContext && !playerPreview && (
          <div className="settlement-world-context">
            <label>
              <input
                type="checkbox"
                checked={showWorldContext}
                onChange={(e) => setShowWorldContext(e.target.checked)}
              />
              Show world map underlay
            </label>
            <span>Read-only · centred on this settlement</span>
            {showWorldContext && worldContext.estimated && (
              <span>
                Approximate alignment. Set distance scales on both maps for precise placement.
              </span>
            )}
          </div>
        )}
        {settlementPlacement && (
          <div className="settlement-placement-hint" role="status">
            Click the map to place{" "}
            {placementTemplate?.name ??
              (settlementPlacement === "settlement"
                ? "a settlement"
                : settlementPlacement === "square"
                  ? "a square"
                  : settlementPlacement === "cattle"
                    ? "cattle pasture"
                    : settlementPlacement)}
            . Escape cancels.
            <button type="button" onClick={() => setSettlementPlacement(null)}>
              Cancel placement
            </button>
          </div>
        )}
        {newWorldOpen && (
          <form
            className="world-map__new-world"
            onSubmit={(e) => {
              e.preventDefault();
              void createWorld();
            }}
          >
            <label>
              World name
              <input
                autoFocus
                placeholder="Name your world"
                value={newWorldName}
                onChange={(e) => setNewWorldName(e.target.value)}
              />
            </label>
            <button className="world-map__primary" type="submit" disabled={!newWorldName.trim()}>
              Create world
            </button>
            <button type="button" onClick={() => setNewWorldOpen(false)}>
              Cancel
            </button>
          </form>
        )}
        {worldId && (
          <>
            <nav
              aria-label="Map location"
              className={"world-map__toolbar world-map__breadcrumbs" + (!level ? " is-empty" : "")}
            >
              {level && (
                <button
                  onClick={() => {
                    setLevel("");
                    setSelected("");
                  }}
                >
                  World
                </button>
              )}
              {ancestors.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    setLevel(n.id);
                    setSelected("");
                  }}
                >
                  / {n.name}
                </button>
              ))}
            </nav>
            {playerPreview && <PlayerMapPreview key={worldId + level} map={map} level={level} />}
            {interiorBuilding && !playerPreview && (
              <InteriorEditor
                key={level}
                map={map}
                buildingId={level}
                protectedPlaceIds={
                  protectedInteriorPlaces ??
                  map.nodes.filter((n) => n.roomPolygon).map((n) => n.placeId ?? n.id)
                }
                onChange={(next) => update(rescaleTravelTimes(map, next))}
              />
            )}
            <div style={playerPreview || interiorBuilding ? { display: "none" } : undefined}>
              {outlinedTerrain && !sketchMode && !panMode && tool === "move" && (
                <div className="settlement-tools">
                  <button
                    type="button"
                    aria-pressed={!!editingOutline}
                    onClick={() => activateTool(editingOutline ? "move" : "nodes")}
                  >
                    {editingOutline ? t("mapFinishEdge") : t("mapEditEdge")}
                  </button>
                  {outlinedTerrain.kind === "Forest" && (
                    <select
                      aria-label={t("mapTreeType")}
                      value={outlinedTerrain.treeStyle ?? "pine"}
                      onChange={(e) =>
                        patch({ treeStyle: e.target.value === "pine" ? "pine" : "broadleaf" })
                      }
                    >
                      <option value="pine">{t("mapConifers")}</option>
                      <option value="broadleaf">{t("mapBroadleaf")}</option>
                    </select>
                  )}
                  {outlinedTerrain.kind === "Field" && (
                    <>
                      <select
                        aria-label={t("mapCrop")}
                        value={outlinedTerrain.crop ?? "grain"}
                        onChange={(e) => patch({ crop: e.target.value as MapNode["crop"] })}
                      >
                        <option value="grain">{t("mapGrain")}</option>
                        <option value="greens">{t("mapGreens")}</option>
                        <option value="ploughed">{t("mapPloughed")}</option>
                      </select>
                      <label>
                        {t("mapRowAngle")}{" "}
                        <input
                          type="range"
                          min="0"
                          max="180"
                          value={outlinedTerrain.rowAngle ?? 25}
                          onChange={(e) => patch({ rowAngle: Number(e.target.value) })}
                        />{" "}
                        {outlinedTerrain.rowAngle ?? 25}°
                      </label>
                    </>
                  )}
                  {(outlinedTerrain.kind === "Shrubs" || outlinedTerrain.kind === "Forest") && (
                    <>
                      <label>
                        {t("mapTreeDensity")}{" "}
                        <input
                          type="range"
                          min="10"
                          max="200"
                          step="5"
                          value={Math.round(100 * (outlinedTerrain.treeDensity ?? 1))}
                          onChange={(e) => patch({ treeDensity: Number(e.target.value) / 100 })}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => patch({ treeSeed: (outlinedTerrain.treeSeed ?? 0) + 1 })}
                      >
                        {outlinedTerrain.kind === "Shrubs" ? t("mapVaryShrubs") : t("mapVaryTrees")}
                      </button>
                    </>
                  )}
                  {paintingOutline && (brushMode === "field" || brushMode === "shrubs") && (
                    <button type="button" onClick={() => setSelected("")}>
                      {brushMode === "field" ? t("mapNewField") : t("mapNewShrubs")}
                    </button>
                  )}
                  {editingOutline && <span>{t("mapEdgeHelp")}</span>}
                </div>
              )}
              {node?.kind === "Mountain" && node.brush && (
                <div className="world-map__toolbar">
                  <button
                    type="button"
                    onClick={() => {
                      patch({ mountainFinalized: !node.mountainFinalized });
                      setBrushMode(null);
                    }}
                  >
                    {node.mountainFinalized ? "Edit mountain" : "Finish mountain"}
                  </button>
                  <span>
                    {node.mountainFinalized
                      ? "Finished"
                      : "Shape the height areas, then finish the mountain."}
                  </span>
                </div>
              )}

              {sketchMode && (
                <div className="world-map__toolbar">
                  <strong>Draw {sketchMode}</strong>
                  <label>
                    <input
                      type="checkbox"
                      checked={autoJunctions}
                      onChange={(e) => setAutoJunctions(e.target.checked)}
                    />
                    Connect crossings automatically
                  </label>
                  <span>
                    Drag between places or roads. Disable crossing connections for a bridge or
                    tunnel passing above/below another route.
                  </span>
                </div>
              )}
              {brushMode && (
                <div className="world-map__toolbar">
                  <strong>
                    {brushMode === "erase"
                      ? "Erase selected terrain"
                      : brushes.find((item) => item.mode === brushMode)?.action}
                  </strong>
                  <label>
                    Brush size (Alt + scroll)
                    <input
                      type="range"
                      min="8"
                      max="120"
                      value={brushRadius}
                      onChange={(e) => setBrushRadius(Number(e.target.value))}
                    />
                  </label>
                  <span>
                    Select painted terrain to extend it. Erase affects only the selected area. Click
                    empty ground with Select / Move to start a separate area.
                  </span>
                </div>
              )}
              <p className="world-map__hint">
                Right-click a place edge to add a node or start a connection. In Edit shape, drag
                nodes and choose Smooth for curve handles. Smooth keeps handles aligned; Free lets
                you move them independently.
              </p>

              <div className="world-map__layout">
                <div className="world-map__workspace">
                  <div className="world-map__canvas-heading">
                    <span>
                      {ancestors.at(-1)?.name ?? worlds.find((w) => w.id === worldId)?.name}
                    </span>
                    <div className="world-map__zoom">
                      <button
                        type="button"
                        aria-pressed={showNames}
                        onClick={() => setShowNames((value) => !value)}
                      >
                        {showNames ? "Hide names" : "Show names"}
                      </button>
                      <button
                        type="button"
                        aria-label="Zoom out"
                        disabled={zoom <= 0.1}
                        onClick={() => changeZoom(zoomValue.current - 0.25)}
                      >
                        −
                      </button>
                      <span>
                        {Math.round(zoom * 100)}% ·{" "}
                        {detailScale < 0.8 ? "Overview" : detailScale < 1.6 ? "Regional" : "Detail"}
                      </span>
                      <button
                        type="button"
                        aria-label="Zoom in"
                        disabled={zoom >= 4}
                        onClick={() => changeZoom(zoomValue.current + 0.25)}
                      >
                        +
                      </button>
                      <button type="button" onClick={fitMap}>
                        Fit
                      </button>
                    </div>
                    <span>
                      {visible.filter((n) => !n.isJunction).length} places ·{" "}
                      {mapType === "world"
                        ? "World / region"
                        : mapType === "settlement"
                          ? "Village / city"
                          : "Interior"}
                    </span>
                  </div>
                  <div className="world-map__canvas-body">
                    <div
                      className="world-map__toolbox"
                      role="toolbar"
                      aria-label="Map tools"
                      aria-orientation="vertical"
                    >
                      {(
                        [
                          { id: "move", label: "Select / Move", key: "V", icon: "select-move.svg" },
                          { id: "nodes", label: "Edit nodes", key: "N", icon: "edit-nodes.svg" },
                          {
                            id: "connect",
                            label: "Connect entities",
                            key: "C",
                            icon: "connect-entities.svg",
                          },
                          { id: "pan", label: "Pan", key: "H", icon: "" },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          title={item.label + " (" + item.key + ")"}
                          aria-label={item.label}
                          aria-keyshortcuts={item.key.toLowerCase()}
                          aria-pressed={
                            brushMode || sketchMode
                              ? false
                              : item.id === "pan"
                                ? panMode
                                : !panMode &&
                                  (item.id === "nodes"
                                    ? shapeEditing
                                    : item.id === "connect"
                                      ? tool === "connect"
                                      : tool === "move" && !shapeEditing)
                          }
                          onClick={() => activateTool(item.id)}
                        >
                          {item.icon ? (
                            <MapToolIcon name={item.icon} />
                          ) : (
                            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                              <path
                                d="M8 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7c0 4-2 6-6 6h-1c-2 0-3-1-4-2l-5-6a1.5 1.5 0 0 1 2-2l2 1Z"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </button>
                      ))}

                      <button
                        type="button"
                        title="Draw road"
                        aria-label="Draw road"
                        aria-pressed={sketchMode === "road"}
                        onClick={() => {
                          activateTool("move");
                          setSketchMode("road");
                        }}
                      >
                        Road
                      </button>
                      <button
                        type="button"
                        title="Draw path"
                        aria-label="Draw path"
                        aria-pressed={sketchMode === "path"}
                        onClick={() => {
                          activateTool("move");
                          setSketchMode("path");
                        }}
                      >
                        Path
                      </button>
                      {mapType === "world" && (
                        <>
                          <button
                            type="button"
                            aria-label="Terrain brush"
                            title="Terrain brush"
                            aria-expanded={brushPanel}
                            aria-pressed={Boolean(brushMode && brushMode !== "erase")}
                            onClick={() => setBrushPanel((v) => !v)}
                          >
                            <MapToolIcon name="brush.svg" />
                          </button>
                          <button
                            type="button"
                            aria-label="Erase terrain"
                            title="Erase selected terrain · Alt + scroll changes width"
                            aria-pressed={brushMode === "erase"}
                            onClick={() => {
                              activateTool("move");
                              setBrushMode("erase");
                              setBrushPanel(false);
                            }}
                          >
                            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                              <path
                                d="m3 14 10-11 8 7-10 11H7Zm4-4 8 7M11 21h11"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                              />
                            </svg>
                          </button>
                        </>
                      )}
                      {mapType === "world" && brushPanel && (
                        <div
                          className="world-map__brush-panel"
                          role="toolbar"
                          aria-label="Terrain painting"
                        >
                          {brushes.map((item) => (
                            <button
                              key={item.mode}
                              type="button"
                              aria-label={item.action}
                              aria-pressed={brushMode === item.mode}
                              title={item.label}
                              onClick={() => {
                                activateTool("move");
                                setBrushMode(item.mode);
                                setBrushPanel(false);
                              }}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div
                      ref={viewport}
                      className={"world-map__viewport" + (panMode || spacePan ? " is-panning" : "")}
                      onPointerDownCapture={(e) => {
                        if (!panMode && !spacePan && e.button !== 1) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const el = e.currentTarget;
                        pan.current = {
                          x: e.clientX,
                          y: e.clientY,
                          left: el.scrollLeft,
                          top: el.scrollTop,
                        };
                        el.setPointerCapture(e.pointerId);
                      }}
                      onPointerMove={(e) => {
                        if (!pan.current) return;
                        e.currentTarget.scrollLeft = pan.current.left - (e.clientX - pan.current.x);
                        e.currentTarget.scrollTop = pan.current.top - (e.clientY - pan.current.y);
                      }}
                      onPointerUp={() => {
                        pan.current = null;
                      }}
                      onPointerCancel={() => {
                        pan.current = null;
                      }}
                      onLostPointerCapture={() => {
                        pan.current = null;
                      }}
                    >
                      <svg
                        viewBox="0 0 800 600"
                        className="world-map__canvas"
                        style={{
                          width: `${zoom * 100}%`,
                          maxWidth: "none",
                          maxHeight: "none",
                          backgroundColor: mapBackgroundColor(map, level),
                          ...paper,
                        }}
                        aria-label="Places and routes"
                        onContextMenu={(e) => {
                          e.preventDefault();
                          const matrix = e.currentTarget.getScreenCTM();
                          if (!matrix) return;
                          const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                            matrix.inverse(),
                          );
                          setContext({ x: e.clientX, y: e.clientY, mapX: p.x / 8, mapY: p.y / 6 });
                        }}
                      >
                        <defs>
                          {visible
                            .filter((n) => landMask(n))
                            .map((n) => (
                              <mask
                                key={"land-" + n.id}
                                id={"land-mask-" + n.id}
                                maskUnits="userSpaceOnUse"
                                x="0"
                                y="0"
                                width="800"
                                height="600"
                              >
                                <rect width="800" height="600" fill="white" />
                                {visible
                                  .filter(
                                    (other) =>
                                      isWater(other) ||
                                      ((n.kind.toLowerCase() === "forest" ||
                                        hasEditableOutline(n) ||
                                        n.isArea) &&
                                        other.kind.toLowerCase() === "settlement"),
                                  )
                                  .map((other) => (
                                    <path
                                      key={other.id}
                                      d={
                                        other.brush
                                          ? isWater(other)
                                            ? smoothBrushPath(other)
                                            : brushPath(other)
                                          : shapePath(other.shape ?? rectanglePoints(), (p) =>
                                              nodePosition(other, p),
                                            )
                                      }
                                      fill="black"
                                      fillRule="evenodd"
                                    />
                                  ))}
                              </mask>
                            ))}
                          <pattern
                            id="area-ford"
                            width="18"
                            height="18"
                            patternUnits="userSpaceOnUse"
                          >
                            <ellipse
                              cx="5"
                              cy="5"
                              rx="3"
                              ry="2"
                              fill="#d5ccb0"
                              stroke="#857e6b"
                              strokeWidth=".7"
                            />
                            <ellipse
                              cx="14"
                              cy="14"
                              rx="2.5"
                              ry="2"
                              fill="#e9dfc7"
                              stroke="#857e6b"
                              strokeWidth=".7"
                            />
                          </pattern>
                          <pattern
                            id="area-waterfall"
                            width="12"
                            height="22"
                            patternUnits="userSpaceOnUse"
                          >
                            <path
                              d="M 2 2 L 2 18 M 6 0 L 6 15 M 10 4 L 10 21"
                              stroke="white"
                              strokeWidth="1.7"
                              strokeLinecap="round"
                            />
                            <path d="M 0 1 L 12 1" stroke="#effcff" strokeWidth="2" />
                          </pattern>
                          <pattern
                            id="area-calm"
                            width="46"
                            height="30"
                            patternUnits="userSpaceOnUse"
                          >
                            <path
                              d="M 4 10 Q 11 6 18 10 T 32 10"
                              fill="none"
                              stroke="#e9faff"
                              strokeWidth="1.3"
                              strokeLinecap="round"
                            />
                          </pattern>
                          <pattern
                            id="area-thicket"
                            width="20"
                            height="18"
                            patternUnits="userSpaceOnUse"
                          >
                            <rect width="20" height="18" fill="#93b27e" fillOpacity=".65" />
                            <path
                              d="M 1 10 Q 1 4 5 5 Q 8 0 11 5 Q 16 4 16 10 M 8 18 Q 9 12 13 14 Q 17 10 20 15"
                              fill="none"
                              stroke="#476b3b"
                              strokeWidth="1.3"
                            />
                          </pattern>
                          <pattern
                            id="area-marsh"
                            width="26"
                            height="24"
                            patternUnits="userSpaceOnUse"
                          >
                            <rect width="26" height="24" fill="#86b7a5" fillOpacity=".6" />
                            <path
                              d="M 3 17 L 10 17 M 16 6 L 23 6"
                              stroke="#d2ece3"
                              strokeWidth="1.4"
                            />
                            <path
                              d="M 6 14 L 4 9 M 6 14 L 7 7 M 6 14 L 10 10 M 19 21 L 17 15 M 19 21 L 21 14"
                              stroke="#4f7650"
                              fill="none"
                              strokeWidth="1.2"
                            />
                          </pattern>
                          <pattern
                            id="rapids-strokes"
                            width="14"
                            height="12"
                            patternUnits="userSpaceOnUse"
                            patternTransform="rotate(-18)"
                          >
                            <path
                              d="M 1 3 L 6 3 M 8 9 L 12 9"
                              stroke="white"
                              strokeWidth="2"
                              strokeLinecap="round"
                            />
                          </pattern>
                          {visible
                            .filter((n) => n.isArea)
                            .map((n) => {
                              const parent = map.nodes.find((p) => p.id === n.parentId);
                              return parent ? (
                                <clipPath
                                  key={n.id}
                                  id={"area-clip-" + n.id}
                                  clipPathUnits="userSpaceOnUse"
                                >
                                  <path
                                    d={shapePath(parent.shape ?? rectanglePoints(), (p) =>
                                      nodePosition(parent, p),
                                    )}
                                  />
                                </clipPath>
                              ) : null;
                            })}
                          {visible.filter(isWater).map((n) => (
                            <mask
                              key={n.id}
                              id={"water-outline-" + n.id}
                              maskUnits="userSpaceOnUse"
                              x="0"
                              y="0"
                              width="800"
                              height="600"
                            >
                              <rect width="800" height="600" fill="white" />
                              {visible
                                .filter((other) => other.id !== n.id && isWater(other))
                                .map((other) => (
                                  <path
                                    key={other.id}
                                    d={shapePath(other.shape ?? rectanglePoints(), (p) =>
                                      nodePosition(other, p),
                                    )}
                                    fill="black"
                                  />
                                ))}
                            </mask>
                          ))}
                          {visible
                            .filter((n) => n.kind.toLowerCase() === "forest")
                            .map((n) => (
                              <mask
                                key={"forest-outline-" + n.id}
                                id={"forest-outline-" + n.id}
                                maskUnits="userSpaceOnUse"
                                x="0"
                                y="0"
                                width="800"
                                height="600"
                              >
                                <rect width="800" height="600" fill="white" />
                                {visible
                                  .filter(
                                    (other) =>
                                      other.id !== n.id && other.kind.toLowerCase() === "forest",
                                  )
                                  .map((other) => (
                                    <path
                                      key={other.id}
                                      d={shapePath(other.shape ?? rectanglePoints(), (p) =>
                                        nodePosition(other, p),
                                      )}
                                      fill="black"
                                    />
                                  ))}
                              </mask>
                            ))}
                          <pattern
                            id="map-grid"
                            width="40"
                            height="40"
                            patternUnits="userSpaceOnUse"
                          >
                            <path
                              d="M 40 0 L 0 0 0 40"
                              fill="none"
                              stroke="currentColor"
                              strokeOpacity=".08"
                            />
                          </pattern>
                        </defs>
                        {worldContext && showWorldContext && (
                          <SettlementWorldContext context={worldContext} />
                        )}
                        <rect
                          width="800"
                          height="600"
                          fill="url(#map-grid)"
                          onClick={() => {
                            if (panMode || spacePan) return;
                            setSelected("");
                            setRouteSelected("");
                            setConnect("");
                            setEdgeStart(null);
                            setContext(null);
                            setCrossingMenu(null);
                            setCrossingSelected("");
                          }}
                        />
                        <g ref={setTerrainLayer} />
                        {map.routes.map((r) => {
                          const a = visible.find((n) => n.id === r.from),
                            b = visible.find((n) => n.id === r.to);
                          if (!a || !b) return null;
                          const points = routePoints(r, a, b),
                            middle = points[Math.floor(points.length / 2)]!;
                          return (
                            <g key={r.id}>
                              <RouteDrawing
                                illustrated={!!paper.backgroundImage}
                                {...(mapType === "world"
                                  ? {
                                      onPlaceSettlement: (point: XY) =>
                                        startSettlementAt(point.x, point.y),
                                    }
                                  : {})}
                                settlement={mapType === "settlement"}
                                controlScale={controlScale}
                                controlsHost={routeControls}
                                movableEndpoints={[Boolean(a.isJunction), Boolean(b.isJunction)]}
                                onMoveEndpoint={(end, point) => {
                                  const target = end === 0 ? a : b;
                                  if (!target.isJunction) return;
                                  update(
                                    rescaleTravelTimes(map, {
                                      ...map,
                                      nodes: map.nodes.map((n) =>
                                        n.id === target.id
                                          ? {
                                              ...n,
                                              x: Math.max(
                                                0,
                                                Math.min(
                                                  100,
                                                  target.x +
                                                    point.x -
                                                    points[end === 0 ? 0 : points.length - 1]!.x,
                                                ),
                                              ),
                                              y: Math.max(
                                                0,
                                                Math.min(
                                                  100,
                                                  target.y +
                                                    point.y -
                                                    points[end === 0 ? 0 : points.length - 1]!.y,
                                                ),
                                              ),
                                            }
                                          : n,
                                      ),
                                    }),
                                  );
                                }}
                                points={points}
                                type={r.type ?? "road"}
                                onStartConnection={(point) => {
                                  setTool("connect");
                                  setPanMode(false);
                                  setShapeEditing(false);
                                  connectRoad(r.id, point, true);
                                }}
                                active={tool !== "connect" && routeSelected === r.id}
                                {...(tool === "connect"
                                  ? { onConnectPoint: (point: XY) => connectRoad(r.id, point) }
                                  : {})}
                                label={"Select connection: " + a.name + " to " + b.name}
                                onSelect={() => {
                                  setSelected("");
                                  setRouteSelected(r.id);
                                }}
                                onChange={(geometry) => {
                                  setRouteSelected(r.id);
                                  update({
                                    ...map,
                                    routes: map.routes.map((item) =>
                                      item.id === r.id ? { ...item, geometry } : item,
                                    ),
                                  });
                                }}
                              />
                              <text
                                className={paper.backgroundImage ? "woodland-label" : undefined}
                                visibility={
                                  (mapType === "settlement" || detailScale < 0.8) &&
                                  routeSelected !== r.id
                                    ? "hidden"
                                    : undefined
                                }
                                x={
                                  points.length === 2
                                    ? (points[0]!.x + points[1]!.x) * 4
                                    : middle.x * 8
                                }
                                y={
                                  points.length === 2
                                    ? (points[0]!.y + points[1]!.y) * 3 - 10
                                    : middle.y * 6 - 12
                                }
                                textAnchor="middle"
                                fontSize="12"
                                style={{ pointerEvents: "none" }}
                              >
                                {r.bothWays ? "↔" : "→"} {mapDuration(r.duration, language)}
                              </text>
                            </g>
                          );
                        })}
                        {visible
                          .filter(
                            (n) =>
                              !n.isJunction ||
                              mapType !== "settlement" ||
                              n.id === selected ||
                              tool === "connect",
                          )
                          .map((n) => (
                            <g
                              key={n.id}
                              mask={landMask(n)}
                              role="button"
                              tabIndex={0}
                              aria-label={n.name}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                const matrix = e.currentTarget.ownerSVGElement?.getScreenCTM?.(),
                                  point = matrix
                                    ? new DOMPoint(e.clientX, e.clientY).matrixTransform(
                                        matrix.inverse(),
                                      )
                                    : { x: n.x * 8, y: n.y * 6 };
                                setSelected(n.id);
                                setContext({
                                  x: e.clientX,
                                  y: e.clientY,
                                  mapX: point.x / 8,
                                  mapY: point.y / 6,
                                  nodeId: n.id,
                                });
                              }}
                              onClick={() => selectPlace(n.id)}
                              onPointerDown={(event) => {
                                if (event.button !== 0 || tool === "connect" || n.brush) return;
                                const svg = event.currentTarget.ownerSVGElement;
                                if (!svg) return;
                                const matrix = svg.getScreenCTM();
                                if (!matrix) return;
                                const point = new DOMPoint(
                                  event.clientX,
                                  event.clientY,
                                ).matrixTransform(matrix.inverse());
                                drag.current = {
                                  id: n.id,
                                  offsetX: point.x / 8 - n.x,
                                  offsetY: point.y / 6 - n.y,
                                  snapshot: structuredClone(map),
                                };
                                setSelected(n.id);
                                event.currentTarget.setPointerCapture(event.pointerId);
                                event.preventDefault();
                              }}
                              onPointerMove={(event) => {
                                const active = drag.current;
                                if (active?.id !== n.id) return;
                                const svg = event.currentTarget.ownerSVGElement;
                                const matrix = svg?.getScreenCTM();
                                if (!matrix) return;
                                const point = new DOMPoint(
                                  event.clientX,
                                  event.clientY,
                                ).matrixTransform(matrix.inverse());
                                const halfWidth = n.settlementMarker ? 0 : (n.width ?? 15) / 2,
                                  halfHeight = n.settlementMarker ? 0 : (n.height ?? 44 / 6) / 2;
                                const x = Math.max(
                                  halfWidth,
                                  Math.min(100 - halfWidth, point.x / 8 - active.offsetX),
                                );
                                const y = Math.max(
                                  halfHeight,
                                  Math.min(100 - halfHeight, point.y / 6 - active.offsetY),
                                );
                                const placementIssue = settlementPlacementIssue(
                                  map,
                                  n.parentId ?? "",
                                  { ...n, x, y },
                                );
                                if (placementIssue) {
                                  setMessage(placementIssue);
                                  return;
                                }
                                setMap((current) => {
                                  const next = rescaleTravelTimes(active.snapshot, {
                                    ...current,
                                    nodes: current.nodes.map((item) =>
                                      item.id === n.id ? { ...item, x, y } : item,
                                    ),
                                  });
                                  return minutesPerCell
                                    ? applyMapScale(next, level, minutesPerCell)
                                    : next;
                                });
                                setDirty(true);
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
                              onDoubleClick={() => {
                                if (["settlement", "building"].includes(n.kind.toLowerCase())) {
                                  setLevel(n.id);
                                  setSelected("");
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  selectPlace(n.id);
                                }
                              }}
                            >
                              {autoSettlement(n) ? (
                                <SettlementOverview
                                  node={n}
                                  nodes={map.nodes}
                                  routes={map.routes}
                                  detailScale={detailScale}
                                  selected={n.id === selected}
                                />
                              ) : n.brush ? (
                                <TerrainLayer host={terrainLayer} node={n} mask={landMask(n)}>
                                  <BrushTerrain
                                    corridors={corridors}
                                    mountains={visible.filter(
                                      (m) => m.kind === "Mountain" && m.brush,
                                    )}
                                    detailScale={detailScale}
                                    node={n}
                                    {...(n.parentId && map.nodes.find((p) => p.id === n.parentId)
                                      ? { parent: map.nodes.find((p) => p.id === n.parentId)! }
                                      : {})}
                                    clearings={visible.filter(
                                      (c) =>
                                        c.parentId === n.id && c.kind === "Clearing" && c.brush,
                                    )}
                                  />
                                </TerrainLayer>
                              ) : (
                                <path
                                  d={shapePath(n.shape ?? rectanglePoints(), (p) =>
                                    nodePosition(n, p),
                                  )}
                                  clipPath={n.isArea ? "url(#area-clip-" + n.id + ")" : undefined}
                                  fill={
                                    hasStandaloneSymbol(n)
                                      ? "transparent"
                                      : n.isArea
                                        ? areaFill(n)
                                        : tool === "connect" && n.id === connect
                                          ? "#f8deb0"
                                          : n.id === selected
                                            ? (n.color ?? "#d7dfca")
                                            : (n.color ?? "#f6f2e9")
                                  }
                                  stroke={
                                    hasStandaloneSymbol(n) && n.id !== selected
                                      ? "none"
                                      : isWater(n) || n.isArea || n.kind.toLowerCase() === "forest"
                                        ? "none"
                                        : tool === "connect" && n.id === connect
                                          ? "#a85836"
                                          : "currentColor"
                                  }
                                  strokeWidth={
                                    n.id === selected || (tool === "connect" && n.id === connect)
                                      ? 3
                                      : 1
                                  }
                                />
                              )}
                              {n.symbol && n.symbol !== "marker" && <BuildingSymbol node={n} />}
                              {n.isJunction && (
                                <circle
                                  cx={n.x * 8}
                                  cy={n.y * 6}
                                  r={5 * controlScale}
                                  fill="#bacce1"
                                  stroke="#231f20"
                                  vectorEffect="non-scaling-stroke"
                                  strokeWidth="1"
                                />
                              )}
                              {n.kind === "Point of Interest" &&
                                (!n.symbol || n.symbol === "marker") && (
                                  <text
                                    x={n.x * 8}
                                    y={n.y * 6 + 5}
                                    textAnchor="middle"
                                    fontSize="15"
                                    fontWeight="800"
                                    fill="#fff"
                                    style={{ pointerEvents: "none" }}
                                  >
                                    !
                                  </text>
                                )}
                              {!autoSettlement(n) && n.kind.toLowerCase() === "settlement" && (
                                <path
                                  d={
                                    "M " +
                                    (n.x * 8 - 7) +
                                    " " +
                                    (n.y * 6 - 14) +
                                    " l 7 -6 l 7 6 v 8 h -14 Z"
                                  }
                                  fill="none"
                                  stroke="#795b40"
                                  strokeWidth="1.5"
                                  style={{ pointerEvents: "none" }}
                                />
                              )}
                              {n.visibility && n.visibility !== "visible" && (
                                <g style={{ pointerEvents: "none" }}>
                                  <circle
                                    cx={n.x * 8 + 10}
                                    cy={n.y * 6 - 15}
                                    r="5"
                                    fill="#fff"
                                    stroke="#987a4e"
                                  />
                                  <text
                                    x={n.x * 8 + 18}
                                    y={n.y * 6 - 11}
                                    fontSize="9"
                                    fill="#795b40"
                                  >
                                    {n.visibility === "arrival" ? "undiscovered" : "hidden"}
                                  </text>
                                </g>
                              )}
                              {showNames && labelIds.has(n.id) && (
                                <text
                                  className={paper.backgroundImage ? "woodland-label" : undefined}
                                  style={{ pointerEvents: "none" }}
                                  x={n.x * 8}
                                  y={
                                    n.y * 6 +
                                    (n.settlementMarker
                                      ? 26 * controlScale
                                      : n.kind === "Point of Interest"
                                        ? 25
                                        : 5)
                                  }
                                  textAnchor="middle"
                                  fill="#26352e"
                                  fontSize={14 * controlScale}
                                >
                                  {n.name.length > 17 ? n.name.slice(0, 16) + "…" : n.name}
                                </text>
                              )}
                            </g>
                          ))}
                        {visible
                          .filter((n) => !n.brush && n.kind.toLowerCase() === "forest")
                          .map((n) => (
                            <g key={"forest-border-" + n.id} mask={landMask(n)}>
                              <path
                                d={shapePath(n.shape ?? rectanglePoints(), (p) =>
                                  nodePosition(n, p),
                                )}
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                mask={"url(#forest-outline-" + n.id + ")"}
                                style={{ pointerEvents: "none" }}
                              />
                            </g>
                          ))}
                        {visible
                          .filter((n) => isWater(n) && !n.brush)
                          .map((n) => (
                            <path
                              key={"water-border-" + n.id}
                              d={shapePath(n.shape ?? rectanglePoints(), (p) => nodePosition(n, p))}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              mask={"url(#water-outline-" + n.id + ")"}
                              style={{ pointerEvents: "none" }}
                            />
                          ))}
                        {tool === "move" &&
                          !shapeEditing &&
                          visible
                            .filter(
                              (n) =>
                                n.id === selected &&
                                !n.isJunction &&
                                !n.brush &&
                                !n.settlementMarker,
                            )
                            .map((n) => (
                              <rect
                                key={"resize-" + n.id}
                                role="slider"
                                tabIndex={0}
                                aria-label={"Resize " + n.name}
                                aria-valuetext={
                                  Math.round(n.width ?? 15) +
                                  " by " +
                                  Math.round(n.height ?? 44 / 6)
                                }
                                aria-valuenow={n.width ?? 15}
                                aria-valuemin={1}
                                aria-valuemax={90}
                                x={nodePosition(n, { x: 1, y: 1 }).x - 6}
                                y={nodePosition(n, { x: 1, y: 1 }).y - 6}
                                width="12"
                                height="12"
                                fill="#a85836"
                                stroke="white"
                                style={{ cursor: "nwse-resize", touchAction: "none" }}
                                onKeyDown={(e) => {
                                  const step = e.shiftKey ? 5 : 1;
                                  if (
                                    ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                                      e.key,
                                    )
                                  ) {
                                    e.preventDefault();
                                    patch({
                                      width: Math.max(
                                        1,
                                        Math.min(
                                          90,
                                          (n.width ?? 15) +
                                            (e.key === "ArrowRight"
                                              ? step
                                              : e.key === "ArrowLeft"
                                                ? -step
                                                : 0),
                                        ),
                                      ),
                                      height: Math.max(
                                        1,
                                        Math.min(
                                          90,
                                          (n.height ?? 44 / 6) +
                                            (e.key === "ArrowDown"
                                              ? step
                                              : e.key === "ArrowUp"
                                                ? -step
                                                : 0),
                                        ),
                                      ),
                                    });
                                  }
                                }}
                                onPointerDown={(e) => {
                                  if (e.button !== 0) return;
                                  e.preventDefault();
                                  resize.current = {
                                    id: n.id,
                                    left: n.x - (n.width ?? 15) / 2,
                                    top: n.y - (n.height ?? 44 / 6) / 2,
                                    snapshot: structuredClone(map),
                                  };
                                  e.currentTarget.setPointerCapture(e.pointerId);
                                }}
                                onPointerMove={(e) => {
                                  const active = resize.current;
                                  if (active?.id !== n.id) return;
                                  const matrix = e.currentTarget.ownerSVGElement?.getScreenCTM();
                                  if (!matrix) return;
                                  const raw = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                                    matrix.inverse(),
                                  );
                                  const original = active.snapshot.nodes.find(
                                    (item) => item.id === n.id,
                                  )!;
                                  const centre = { x: original.x * 8, y: original.y * 6 };
                                  const point = rotatePoint(raw, centre, -(original.rotation ?? 0));
                                  const width = Math.max(
                                      1,
                                      Math.min(90, point.x / 8 - active.left),
                                    ),
                                    height = Math.max(1, Math.min(90, point.y / 6 - active.top));
                                  const moved = rotatePoint(
                                    {
                                      x: (active.left + width / 2) * 8,
                                      y: (active.top + height / 2) * 6,
                                    },
                                    centre,
                                    original.rotation ?? 0,
                                  );
                                  const placementIssue = settlementPlacementIssue(
                                    map,
                                    n.parentId ?? "",
                                    {
                                      ...n,
                                      width,
                                      height,
                                      x: Math.max(0, Math.min(100, moved.x / 8)),
                                      y: Math.max(0, Math.min(100, moved.y / 6)),
                                    },
                                  );
                                  if (placementIssue) {
                                    setMessage(placementIssue);
                                    return;
                                  }
                                  setMap((current) => {
                                    const next = {
                                      ...current,
                                      nodes: current.nodes.map((item) =>
                                        item.id === n.id
                                          ? {
                                              ...item,
                                              width,
                                              height,
                                              x: Math.max(0, Math.min(100, moved.x / 8)),
                                              y: Math.max(0, Math.min(100, moved.y / 6)),
                                            }
                                          : item,
                                      ),
                                    };
                                    return minutesPerCell
                                      ? applyMapScale(next, level, minutesPerCell)
                                      : rescaleTravelTimes(active.snapshot, next);
                                  });
                                  setDirty(true);
                                }}
                                onPointerUp={() => {
                                  resize.current = null;
                                }}
                                onPointerCancel={() => {
                                  resize.current = null;
                                }}
                                onLostPointerCapture={() => {
                                  resize.current = null;
                                }}
                              />
                            ))}
                        {map.routes.map((r) => {
                          const a = visible.find((n) => n.id === r.from),
                            b = visible.find((n) => n.id === r.to);
                          if (r.mode.toLowerCase() !== "door" || !a?.width || !b?.width)
                            return null;
                          return (
                            <rect
                              key={"door-" + r.id}
                              x={(a.x + b.x) * 4 - 7}
                              y={(a.y + b.y) * 3 - 7}
                              width="14"
                              height="14"
                              fill={r.access === "open" ? "#f6f2e9" : "#ad8352"}
                              stroke="currentColor"
                            >
                              <title>
                                {r.mode}: {r.access}
                              </title>
                            </rect>
                          );
                        })}
                        {tool === "move" &&
                          visible
                            .filter((n) => n.id === selected && !n.brush && !n.settlementMarker)
                            .map((n) => {
                              const p = nodePosition(n, { x: 0.5, y: -0.3 }),
                                edge = nodePosition(n, { x: 0.5, y: 0 });
                              return (
                                <g key={"rotate-" + n.id}>
                                  <line
                                    x1={edge.x}
                                    y1={edge.y}
                                    x2={p.x}
                                    y2={p.y}
                                    stroke="#a85836"
                                  />
                                  <circle
                                    role="slider"
                                    tabIndex={0}
                                    aria-label={"Rotate " + n.name}
                                    aria-valuemin={0}
                                    aria-valuemax={360}
                                    aria-valuenow={n.rotation ?? 0}
                                    cx={p.x}
                                    cy={p.y}
                                    r="5"
                                    fill="#a85836"
                                    stroke="white"
                                    style={{
                                      cursor: "url(/map-tools/rotate-cursor.svg) 16 16, crosshair",
                                      touchAction: "none",
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                                        e.preventDefault();
                                        patch({
                                          rotation:
                                            ((n.rotation ?? 0) +
                                              (e.key === "ArrowRight" ? 5 : -5) +
                                              360) %
                                            360,
                                        });
                                      }
                                    }}
                                    onPointerDown={(e) => {
                                      if (e.button !== 0) return;
                                      const matrix =
                                        e.currentTarget.ownerSVGElement?.getScreenCTM();
                                      if (!matrix) return;
                                      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                                        matrix.inverse(),
                                      );
                                      rotating.current = {
                                        id: n.id,
                                        start:
                                          (Math.atan2(p.y - n.y * 6, p.x - n.x * 8) * 180) /
                                          Math.PI,
                                        rotation: n.rotation ?? 0,
                                      };
                                      e.currentTarget.setPointerCapture(e.pointerId);
                                    }}
                                    onPointerMove={(e) => {
                                      const active = rotating.current;
                                      if (active?.id !== n.id) return;
                                      const matrix =
                                        e.currentTarget.ownerSVGElement?.getScreenCTM();
                                      if (!matrix) return;
                                      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                                        matrix.inverse(),
                                      );
                                      let angle =
                                        (active.rotation +
                                          (Math.atan2(p.y - n.y * 6, p.x - n.x * 8) * 180) /
                                            Math.PI -
                                          active.start +
                                          720) %
                                        360;
                                      if (e.shiftKey) angle = Math.round(angle / 15) * 15;
                                      update({
                                        ...map,
                                        nodes: map.nodes.map((item) =>
                                          item.id === n.id ? { ...item, rotation: angle } : item,
                                        ),
                                      });
                                    }}
                                    onPointerUp={() => {
                                      rotating.current = null;
                                    }}
                                    onPointerCancel={() => {
                                      rotating.current = null;
                                    }}
                                    onLostPointerCapture={() => {
                                      rotating.current = null;
                                    }}
                                  >
                                    <title>Drag to rotate. Hold Shift for 15° steps.</title>
                                  </circle>
                                </g>
                              );
                            })}
                        {visible
                          .filter(
                            (n) =>
                              !n.isJunction &&
                              !n.brush &&
                              !n.settlementMarker &&
                              !autoSettlement(n),
                          )
                          .map((n) => (
                            <ShapeEditor
                              controlScale={controlScale}
                              key={n.id}
                              node={n}
                              movable={tool === "move"}
                              onSelect={() => selectPlace(n.id)}
                              onMove={(x, y) => {
                                setSelected(n.id);
                                update({
                                  ...map,
                                  nodes: map.nodes.map((item) =>
                                    item.id === n.id
                                      ? {
                                          ...item,
                                          x: Math.max(0, Math.min(100, x)),
                                          y: Math.max(0, Math.min(100, y)),
                                        }
                                      : item,
                                  ),
                                });
                              }}
                              active={shapeEditing && selected === n.id}
                              pending={Boolean(edgeStart && edgeStart.id !== n.id)}
                              onChange={(shape) => {
                                setSelected(n.id);
                                setShapeEditing(true);
                                update({
                                  ...map,
                                  nodes: map.nodes.map((item) =>
                                    item.id === n.id ? { ...item, shape } : item,
                                  ),
                                });
                              }}
                              onStart={(point) => {
                                setEdgeStart({ id: n.id, point });
                                setSelected(n.id);
                              }}
                              onFinish={(point) => finishEdge(n.id, point)}
                            />
                          ))}
                        {crossings
                          .filter((c) => visible.some((n) => n.id === c.riverId))
                          .map((c) => {
                            const info = map.crossings?.find((s) => s.id === c.id);
                            const type = info?.type;
                            const natural = info?.naturalPassage;
                            return (
                              <g
                                key={c.id}
                                role="button"
                                tabIndex={0}
                                aria-label={"River crossing: " + (type ?? "undefined")}
                                transform={"translate(" + c.x * 8 + " " + c.y * 6 + ")"}
                                style={{ cursor: "pointer" }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCrossingMenu({ ...c, x: e.clientX, y: e.clientY });
                                }}
                                onContextMenu={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setCrossingMenu({ ...c, x: e.clientX, y: e.clientY });
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setCrossingMenu({ ...c, x: rect.x, y: rect.y });
                                  }
                                }}
                              >
                                <title>
                                  {type === "bridge"
                                    ? "Bridge"
                                    : type === "ferry"
                                      ? "Ferry"
                                      : type === "none"
                                        ? natural === "ford"
                                          ? "Ford"
                                          : natural === "swim"
                                            ? "Swimming passage"
                                            : "No crossing"
                                        : "Crossing not defined"}{" "}
                                  — click or right-click to change
                                </title>
                                <circle
                                  r="15"
                                  fill="var(--panel,#fff)"
                                  stroke={type ? "#627068" : "#c2953c"}
                                />
                                {type === "bridge" ? (
                                  <g
                                    transform={"rotate(" + c.angle + ")"}
                                    stroke="#795636"
                                    strokeWidth="2"
                                  >
                                    <path d="M -12 -5 L 12 -5 M -12 5 L 12 5 M -7 -7 L -7 7 M 0 -7 L 0 7 M 7 -7 L 7 7" />
                                  </g>
                                ) : type === "ferry" ? (
                                  <g stroke="#397b96" fill="none" strokeWidth="1.8">
                                    <path d="M -9 1 L 9 1 L 5 7 L -5 7 Z M 0 1 L 0 -9 L 7 -2 L 0 -2 M -10 10 Q -5 7 0 10 Q 5 7 10 10" />
                                  </g>
                                ) : type === "none" &&
                                  (natural === "ford" || natural === "swim") ? (
                                  <g stroke="#397b96" strokeWidth="1.8" fill="none">
                                    <path d="M -10 -4 Q -5 -8 0 -4 Q 5 0 10 -4 M -10 4 Q -5 0 0 4 Q 5 8 10 4" />
                                    {natural === "ford" && (
                                      <path d="M -11 0 L 11 0" strokeDasharray="2 3" />
                                    )}
                                  </g>
                                ) : type === "none" ? (
                                  <g stroke="#a1483d" strokeWidth="2">
                                    <circle r="8" fill="none" />
                                    <path d="M -6 6 L 6 -6" />
                                  </g>
                                ) : (
                                  <path d="M 0 -9 L 8 0 L 0 9 L -8 0 Z" fill="#d5ab51" />
                                )}
                              </g>
                            );
                          })}
                        <g ref={setRouteControls} data-route-edit-layer="true" />
                        {sketchMode && (
                          <RouteSketchInput
                            key={worldId + level + sketchMode}
                            map={map}
                            level={level}
                            type={sketchMode}
                            autoJunctions={autoJunctions}
                            onChange={update}
                            onError={setMessage}
                          />
                        )}
                        {brushMode && (
                          <ForestBrushInput
                            key={worldId + level + brushMode}
                            map={map}
                            selected={selected}
                            level={level}
                            mode={brushMode}
                            radius={brushRadius}
                            onChange={update}
                            onSelect={setSelected}
                          />
                        )}
                        {editingOutline &&
                          contours.map((shape, index) => (
                            <ShapeEditor
                              key={editingOutline.id + "-" + index}
                              node={{ ...editingOutline, shape }}
                              controlScale={controlScale}
                              active
                              movable={false}
                              pending={false}
                              onChange={(next) => {
                                const rings = contours.map((ring, i) =>
                                  i === index ? next : ring,
                                );
                                patch(editContours(editingOutline, rings));
                              }}
                            />
                          ))}
                        {settlementPlacement && (
                          <SettlementPlacement
                            piece={settlementPlacement}
                            parentId={level}
                            detailScale={detailScale}
                            map={map}
                            onError={setMessage}
                            {...(placementTemplate ? { prototype: placementTemplate } : {})}
                            onCancel={() => setSettlementPlacement(null)}
                            onPlace={(n) => {
                              if (n.settlementMarker) {
                                startSettlementAt(n.x, n.y, n.parentId ?? level);
                                return;
                              }
                              update({ ...map, nodes: [...map.nodes, n] });
                              setSelected(n.id);
                              setSettlementPlacement(null);
                              setPlacementTemplate(null);
                            }}
                          />
                        )}
                      </svg>
                    </div>
                  </div>
                  {distanceScale && (
                    <div className="world-map__scale">
                      <span className="world-map__ruler" />
                      <span>
                        0 — {Number(((distanceScale.value * 2) / zoom).toPrecision(3))}{" "}
                        {distanceScale.unit}
                      </span>
                    </div>
                  )}
                  <details className="world-map__help">
                    <summary>How this map works</summary>
                    <p>
                      Ctrl + scroll zooms around the pointer. Double-click a settlement or building
                      to open its local map; use the breadcrumbs to return to the world. Drag a
                      place to move it, or select it to edit its details. Open its contents to draw
                      another level. New maps default to 1 day per grid cell at world scale and 5
                      minutes locally. Set the travel scale for this level: days per grid cell for
                      world / region maps, minutes for local maps. Travel times use the gap between
                      place edges. Routes marked Door are excluded. Without a map scale, numeric
                      travel times scale proportionally when places move. Door times and descriptive
                      estimates stay unchanged. Connections across levels are listed in the editor.
                    </p>
                  </details>
                  {!visible.length && (
                    <p>No places at this level yet. Add one or generate a starter layout.</p>
                  )}
                </div>
                <aside className="world-map__inspector">
                  {activeCrossing ? (
                    <CrossingInformation
                      riverName={
                        map.nodes.find((n) => n.id === activeCrossing.riverId)?.name ?? "River"
                      }
                      value={
                        map.crossings?.find((c) => c.id === activeCrossing.id) ?? {
                          id: activeCrossing.id,
                          routeId: activeCrossing.routeId,
                          riverId: activeCrossing.riverId,
                          type: "none",
                        }
                      }
                      onChange={(value) =>
                        update({
                          ...map,
                          crossings: [
                            ...(map.crossings ?? []).filter((c) => c.id !== value.id),
                            value,
                          ],
                        })
                      }
                      onClose={() => setCrossingSelected("")}
                    />
                  ) : (
                    <>
                      <div className="world-map__inspector-heading">
                        {routeSelected ? "CONNECTION DETAILS" : "PLACE DETAILS"}
                      </div>
                      {!routeSelected && node && (
                        <div className="place-information-tabs">
                          <button
                            aria-pressed={inspectorTab === "map"}
                            onClick={() => setInspectorTab("map")}
                          >
                            Map
                          </button>
                          <button
                            aria-pressed={inspectorTab === "place"}
                            onClick={() => setInspectorTab("place")}
                          >
                            Place
                          </button>
                        </div>
                      )}
                      {!routeSelected && node && inspectorTab === "place" ? (
                        <PlaceInformationFields
                          repo={repo}
                          value={infoValue}
                          characters={infoCharacters}
                          onChange={(v) =>
                            patch({
                              encounter: v.encounter,
                              images: v.images,
                              name: v.name,
                              intro: v.intro,
                              description: v.description,
                              instructions: v.instructions,
                              imageDataUrl: v.imageDataUrl,
                              audioDataUrl: v.audioDataUrl,
                              lighting: v.lighting,
                              noise: v.noise,
                              population: v.population,
                              characterIds: v.characterIds,
                              factionIds: v.factionIds,
                            })
                          }
                        />
                      ) : routeSelected ? (
                        <>
                          {map.routes.some((r) => r.id === routeSelected) && (
                            <div className="world-map__connection-details">
                              <h3>Connection</h3>
                              <label>
                                Route surroundings & terrain
                                <textarea
                                  rows={4}
                                  value={
                                    map.routes.find((r) => r.id === routeSelected)?.description ??
                                    ""
                                  }
                                  onChange={(e) =>
                                    update({
                                      ...map,
                                      routes: map.routes.map((r) =>
                                        r.id === routeSelected
                                          ? { ...r, description: e.target.value }
                                          : r,
                                      ),
                                    })
                                  }
                                  placeholder="An open road through fields between the village and the forest. No tree cover along the route."
                                />
                              </label>
                              <label>
                                Route instructions for AI
                                <textarea
                                  rows={3}
                                  value={
                                    map.routes.find((r) => r.id === routeSelected)?.instructions ??
                                    ""
                                  }
                                  onChange={(e) =>
                                    update({
                                      ...map,
                                      routes: map.routes.map((r) =>
                                        r.id === routeSelected
                                          ? { ...r, instructions: e.target.value }
                                          : r,
                                      ),
                                    })
                                  }
                                  placeholder="Keep the forest ahead in the distance until arrival."
                                />
                              </label>
                              <EncounterFields
                                value={map.routes.find((r) => r.id === routeSelected)?.encounter}
                                onChange={(encounter) =>
                                  update({
                                    ...map,
                                    routes: map.routes.map((r) =>
                                      r.id === routeSelected ? { ...r, encounter } : r,
                                    ),
                                  })
                                }
                              />
                              <p>
                                Select a street and drag its gold junctions to move the connected
                                streets. Add a bend, then drag the blue point to curve the road.
                                Right-click a bend for Make Smooth and curve handles. Building
                                entrances stay attached to their buildings.
                              </p>
                              <button
                                type="button"
                                disabled={
                                  (map.routes.find((r) => r.id === routeSelected)?.geometry
                                    ?.length ?? 2) >= 200
                                }
                                onClick={() => {
                                  const r = map.routes.find((r) => r.id === routeSelected),
                                    a = map.nodes.find((n) => n.id === r?.from),
                                    b = map.nodes.find((n) => n.id === r?.to);
                                  if (!r || !a || !b) return;
                                  const points = routePoints(r, a, b),
                                    edge = Math.floor((points.length - 2) / 2);
                                  update({
                                    ...map,
                                    routes: map.routes.map((item) =>
                                      item.id === r.id
                                        ? { ...item, geometry: splitEdge(points, edge, 0.5) }
                                        : item,
                                    ),
                                  });
                                }}
                              >
                                Add bend
                              </button>
                              {selectedRoute &&
                                routeFrom &&
                                routeTo &&
                                selectedRoute.mode.toLowerCase() !== "door" && (
                                  <RouteSimplification
                                    key={selectedRoute.id}
                                    points={routePoints(selectedRoute, routeFrom, routeTo)}
                                    onChange={(geometry) => {
                                      activateTool("move");
                                      update({
                                        ...map,
                                        routes: map.routes.map((r) =>
                                          r.id === selectedRoute.id ? { ...r, geometry } : r,
                                        ),
                                      });
                                    }}
                                  />
                                )}
                              <label>
                                Connection type{" "}
                                <select
                                  value={
                                    map.routes.find((r) => r.id === routeSelected)?.type ?? "road"
                                  }
                                  onChange={(e) =>
                                    update({
                                      ...map,
                                      routes: map.routes.map((r) =>
                                        r.id === routeSelected
                                          ? { ...r, type: e.target.value as typeof routeType }
                                          : r,
                                      ),
                                    })
                                  }
                                >
                                  {[
                                    ["road", "Road"],
                                    ["path", "Path"],
                                    ["bridge", "Bridge"],
                                    ["ferry", "Ferry"],
                                    ["boat", "Boat route"],
                                  ].map(([value, label]) => (
                                    <option key={value} value={value}>
                                      {label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <button
                                onClick={() => {
                                  update({
                                    ...map,
                                    routes: map.routes.filter((r) => r.id !== routeSelected),
                                  });
                                  setRouteSelected("");
                                }}
                              >
                                Remove selected connection
                              </button>
                              <button onClick={() => setRouteSelected("")}>Cancel</button>
                            </div>
                          )}
                        </>
                      ) : node ? (
                        <>
                          <h3>{node.name}</h3>
                          {node.isArea && (
                            <p>
                              Subarea of {map.nodes.find((n) => n.id === node.parentId)?.name}. Its
                              properties describe only this area.
                            </p>
                          )}
                          <label>
                            Name
                            <input
                              value={node.name}
                              onChange={(e) => patch({ name: e.target.value })}
                            />
                          </label>
                          <label>
                            Player visibility
                            <select
                              value={node.visibility ?? "visible"}
                              onChange={(e) =>
                                patch({
                                  visibility: e.target.value as "visible" | "arrival" | "hidden",
                                })
                              }
                            >
                              <option value="visible">Visible from start</option>
                              <option value="arrival">Discovered on arrival</option>
                              <option value="hidden">Hidden until revealed</option>
                            </select>
                          </label>
                          <p>
                            Visibility controls the player map. AI background information is kept
                            separately.
                          </p>
                          <label>
                            Type
                            <input
                              value={node.kind}
                              onChange={(e) => patch({ kind: e.target.value })}
                            />
                          </label>
                          {node.kind.toLowerCase() === "building" && (
                            <label>
                              Building symbol
                              <select
                                value={node.symbol ?? "marker"}
                                onChange={(e) =>
                                  patch({ symbol: e.target.value as MapNode["symbol"] })
                                }
                              >
                                <option value="marker">Plain footprint</option>
                                <option value="cottage">Cottage</option>
                                <option value="longhouse">Longhouse</option>
                                <option value="townhouse">Townhouse</option>
                                <option value="inn">Inn</option>
                              </select>
                            </label>
                          )}
                          {["building", "house", "cottage"].includes(node.kind.toLowerCase()) && (
                            <div className="building-entrance">
                              <label>
                                Default entrance
                                <select
                                  value={node.entrance ?? "none"}
                                  onChange={(e) =>
                                    patch({ entrance: e.target.value as MapNode["entrance"] })
                                  }
                                >
                                  <option value="open">Open</option>
                                  <option value="locked">Locked</option>
                                  <option value="hidden">Hidden</option>
                                  <option value="none">No default entrance</option>
                                </select>
                              </label>
                              <p>
                                New buildings have an open entrance. Mapped doorways into rooms keep
                                their own access rules. This does not create rooms or residents.
                              </p>
                            </div>
                          )}
                          <label>
                            Inside
                            <select
                              value={node.parentId ?? ""}
                              onChange={(e) => patch({ parentId: e.target.value || undefined })}
                            >
                              <option value="">World</option>
                              {map.nodes
                                .filter((n) => n.id !== node.id && !n.isJunction)
                                .map((n) => (
                                  <option key={n.id} value={n.id}>
                                    {n.name}
                                  </option>
                                ))}
                            </select>
                          </label>
                          {node.kind.toLowerCase() === "settlement" && (
                            <div className="settlement-inspector">
                              <strong>
                                {
                                  map.nodes.filter(
                                    (n) =>
                                      n.parentId === node.id && n.kind.toLowerCase() === "building",
                                  ).length
                                }{" "}
                                buildings
                              </strong>
                              <p>
                                {node.settlementMarker
                                  ? "A location marker on the world map. Its symbol has no geographic size; streets and buildings use the local map’s own scale."
                                  : "The world overview follows the actual streets and buildings inside."}
                              </p>
                              {node.settlementMarker ? null : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      patch({ settlementMarker: true, useSettlementLayout: true })
                                    }
                                  >
                                    Show as location marker
                                  </button>
                                  <label>
                                    <input
                                      type="checkbox"
                                      checked={node.useSettlementLayout !== false}
                                      onChange={(e) =>
                                        patch({ useSettlementLayout: e.target.checked })
                                      }
                                    />
                                    Use built layout for overview
                                  </label>
                                </>
                              )}
                            </div>
                          )}
                          <button
                            className="world-map__open"
                            onClick={() => {
                              setLevel(node.id);
                              setSelected("");
                            }}
                          >
                            {node.kind.toLowerCase() === "settlement"
                              ? "Build settlement →"
                              : "Open contents →"}
                          </button>
                          <fieldset className="map-exit-editor">
                            <legend>Exits & doorways</legend>
                            <p>
                              Connect this room or place directly to the outside, including places
                              on another map level. No drawn door is required.
                            </p>
                            <label>
                              Exit destination
                              <select
                                value={exitTarget}
                                onChange={(e) => setExitTarget(e.target.value)}
                              >
                                <option value="">Choose outside or another place</option>
                                {map.nodes
                                  .filter((n) => n.id !== node.id && !n.isJunction)
                                  .map((n) => (
                                    <option key={n.id} value={n.id}>
                                      {n.name} — {n.kind}
                                      {n.parentId
                                        ? " in " +
                                          (map.nodes.find((p) => p.id === n.parentId)?.name ??
                                            "place")
                                        : " in world"}
                                    </option>
                                  ))}
                              </select>
                            </label>
                            <button
                              type="button"
                              disabled={!exitTarget || exitTarget === node.id}
                              onClick={() => {
                                const existing = map.routes.find(
                                  (r) =>
                                    (r.from === node.id && r.to === exitTarget) ||
                                    (r.bothWays && r.from === exitTarget && r.to === node.id),
                                );
                                if (existing) {
                                  setRouteSelected(existing.id);
                                  setExitTarget("");
                                  return;
                                }
                                update({
                                  ...map,
                                  routes: [
                                    ...map.routes,
                                    {
                                      id: crypto.randomUUID(),
                                      from: node.id,
                                      to: exitTarget,
                                      mode: "Door",
                                      duration: "A few steps",
                                      access: "open",
                                      bothWays: true,
                                    },
                                  ],
                                });
                                setExitTarget("");
                                setMessage(
                                  "Open exit added in both directions. Save map before using it in chat.",
                                );
                              }}
                            >
                              Add open exit ↔
                            </button>
                          </fieldset>
                          <label>
                            Description for AI
                            <textarea
                              value={node.description}
                              onChange={(e) => patch({ description: e.target.value })}
                            />
                          </label>
                          {node.isArea && (
                            <>
                              <label>
                                Passage
                                <select
                                  value={node.passage ?? "normal"}
                                  onChange={(e) =>
                                    patch({
                                      passage: e.target.value as "normal" | "difficult" | "blocked",
                                    })
                                  }
                                >
                                  <option value="normal">Normal</option>
                                  <option value="difficult">Difficult</option>
                                  <option value="blocked">Blocked</option>
                                </select>
                              </label>
                              <label>
                                Travel time multiplier
                                <input
                                  type="number"
                                  min="0.1"
                                  max="100"
                                  step="0.1"
                                  value={node.travelMultiplier ?? 1}
                                  onChange={(e) => {
                                    const value = Number(e.target.value);
                                    if (value >= 0.1 && value <= 100)
                                      patch({ travelMultiplier: value });
                                  }}
                                />
                              </label>
                              <p>
                                Applies only to the part of a route inside this area and its parent.
                                Overlaps use the largest multiplier. Routes can explicitly ignore
                                terrain. Ford crossings are configured separately.
                              </p>
                            </>
                          )}
                          <label>
                            Population & encounters
                            <textarea
                              value={node.population}
                              onChange={(e) => patch({ population: e.target.value })}
                            />
                          </label>
                          <EncounterFields
                            value={node.encounter}
                            onChange={(encounter) => patch({ encounter })}
                          />
                          {!node.settlementMarker && (
                            <label>
                              Rotation · {Math.round(node.rotation ?? 0)}°
                              <input
                                type="range"
                                min="0"
                                max="360"
                                value={node.rotation ?? 0}
                                onChange={(e) => patch({ rotation: Number(e.target.value) })}
                              />
                            </label>
                          )}
                          <details className="world-map__geometry">
                            <summary>
                              {node.settlementMarker ? "Position" : "Position & size"}
                            </summary>
                            {(["x", "y"] as const).map((axis) => (
                              <label key={axis}>
                                Position {axis}
                                <input
                                  type="range"
                                  min="10"
                                  max="90"
                                  value={node[axis]}
                                  onChange={(e) => patch({ [axis]: Number(e.target.value) })}
                                />
                              </label>
                            ))}
                            {mapType !== "interior" && !node.settlementMarker && (
                              <>
                                <label>
                                  Width
                                  <input
                                    type="range"
                                    min="1"
                                    max="60"
                                    value={node.width ?? 15}
                                    onChange={(e) => patch({ width: Number(e.target.value) })}
                                  />
                                </label>
                                <label>
                                  Height
                                  <input
                                    type="range"
                                    min="1"
                                    max="60"
                                    value={node.height ?? 44 / 6}
                                    onChange={(e) => patch({ height: Number(e.target.value) })}
                                  />
                                </label>
                              </>
                            )}
                          </details>
                          <h4>Connections</h4>
                          {map.routes
                            .filter((r) => r.from === node.id || r.to === node.id)
                            .map((r) => (
                              <div className="world-map__route" key={r.id}>
                                <strong>
                                  {
                                    map.nodes.find(
                                      (n) => n.id === (r.from === node.id ? r.to : r.from),
                                    )?.name
                                  }
                                </strong>
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={r.ignoreTerrain ?? false}
                                    onChange={(e) =>
                                      update({
                                        ...map,
                                        routes: map.routes.map((item) =>
                                          item.id === r.id
                                            ? { ...item, ignoreTerrain: e.target.checked }
                                            : item,
                                        ),
                                      })
                                    }
                                  />{" "}
                                  Ignore terrain (maintained road)
                                </label>
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={r.manualTime ?? false}
                                    onChange={(e) =>
                                      update({
                                        ...map,
                                        routes: map.routes.map((item) =>
                                          item.id === r.id
                                            ? { ...item, manualTime: e.target.checked }
                                            : item,
                                        ),
                                      })
                                    }
                                  />{" "}
                                  Set travel time manually
                                </label>
                                {distanceScale && (
                                  <label>
                                    Travel speed (km/h)
                                    <input
                                      type="number"
                                      min="0.1"
                                      step="0.1"
                                      value={
                                        r.speedKmh ??
                                        (["boat", "ferry"].includes(r.type ?? "") ? 8 : 5)
                                      }
                                      onChange={(e) => {
                                        const value = Number(e.target.value);
                                        if (value > 0)
                                          update({
                                            ...map,
                                            routes: map.routes.map((item) =>
                                              item.id === r.id
                                                ? { ...item, speedKmh: value }
                                                : item,
                                            ),
                                          });
                                      }}
                                    />
                                  </label>
                                )}
                                {(["mode", "duration"] as const).map((key) => (
                                  <label key={key}>
                                    {key === "mode" ? "Travel by" : "Travel time (e.g. 2 days)"}
                                    <input
                                      disabled={key === "duration" && !r.manualTime}
                                      value={r[key]}
                                      onChange={(e) =>
                                        update({
                                          ...map,
                                          routes: map.routes.map((item) =>
                                            item.id === r.id
                                              ? { ...item, [key]: e.target.value }
                                              : item,
                                          ),
                                        })
                                      }
                                    />
                                  </label>
                                ))}
                                <label>
                                  Access
                                  <select
                                    value={r.access}
                                    onChange={(e) =>
                                      update({
                                        ...map,
                                        routes: map.routes.map((item) =>
                                          item.id === r.id
                                            ? { ...item, access: e.target.value as typeof r.access }
                                            : item,
                                        ),
                                      })
                                    }
                                  >
                                    {["open", "locked", "hidden"].map((v) => (
                                      <option key={v}>{v}</option>
                                    ))}
                                  </select>
                                </label>
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={r.bothWays}
                                    onChange={(e) =>
                                      update({
                                        ...map,
                                        routes: map.routes.map((item) =>
                                          item.id === r.id
                                            ? { ...item, bothWays: e.target.checked }
                                            : item,
                                        ),
                                      })
                                    }
                                  />{" "}
                                  Both directions (otherwise from{" "}
                                  {map.nodes.find((n) => n.id === r.from)?.name})
                                </label>
                                <button
                                  onClick={() =>
                                    update({
                                      ...map,
                                      routes: map.routes.filter((item) => item.id !== r.id),
                                    })
                                  }
                                >
                                  Remove connection
                                </button>
                              </div>
                            ))}
                          <label>
                            Connect to
                            <select value={connect} onChange={(e) => setConnect(e.target.value)}>
                              <option value="">Choose a place</option>
                              {map.nodes
                                .filter((n) => n.id !== node.id && !n.isJunction)
                                .map((n) => (
                                  <option key={n.id} value={n.id}>
                                    {n.name}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <button
                            disabled={!connect || connect === node.id}
                            onClick={() => {
                              update({
                                ...map,
                                routes: [
                                  ...map.routes,
                                  {
                                    id: crypto.randomUUID(),
                                    from: node.id,
                                    to: connect,
                                    type: routeType,
                                    mode:
                                      routeType === "boat" || routeType === "ferry"
                                        ? "Boat"
                                        : "Walk",
                                    duration: "",
                                    access: "open",
                                    bothWays: true,
                                  },
                                ],
                              });
                              setConnect("");
                            }}
                          >
                            Add connection
                          </button>
                          <button
                            className="world-map__danger"
                            onClick={() => {
                              if (map.nodes.some((n) => n.parentId === node.id)) {
                                setMessage("Move or remove this place’s contents first.");
                                return;
                              }
                              if (
                                !confirm(
                                  "Remove this map entry and its connections? The library place is kept.",
                                )
                              )
                                return;
                              update({
                                ...map,
                                nodes: map.nodes.filter((n) => n.id !== node.id),
                                routes: map.routes.filter(
                                  (r) => r.from !== node.id && r.to !== node.id,
                                ),
                              });
                              setSelected("");
                            }}
                          >
                            Remove from map
                          </button>
                        </>
                      ) : (
                        <p>
                          Choose a place on the map to see its details. You can move it, shape it,
                          or open a map of its contents.
                        </p>
                      )}
                    </>
                  )}
                </aside>
              </div>
            </div>
          </>
        )}
      </fieldset>
      {crossingMenu && (
        <Menu
          label="Crossing"
          at={{ x: crossingMenu.x, y: crossingMenu.y }}
          scope={menuScope.current}
          onClose={() => setCrossingMenu(null)}
          items={[
            ...(
              [
                ["bridge", "Bridge"],
                ["ferry", "Ferry"],
                ["none", "No crossing"],
              ] as const
            ).map(([type, label]) => ({
              label,
              onSelect: () => {
                update({
                  ...map,
                  crossings: [
                    ...(map.crossings ?? []).filter((c) => c.id !== crossingMenu.id),
                    {
                      ...map.crossings?.find((c) => c.id === crossingMenu.id),
                      id: crossingMenu.id,
                      routeId: crossingMenu.routeId,
                      riverId: crossingMenu.riverId,
                      type,
                    },
                  ],
                });
                setCrossingSelected(crossingMenu.id);
                setSelected("");
                setRouteSelected("");
              },
            })),
            { kind: "separator" as const },
            {
              label: "Crossing details…",
              onSelect: () => {
                setCrossingSelected(crossingMenu.id);
                setSelected("");
                setRouteSelected("");
              },
            },
          ]}
        />
      )}
      {entityPicker && (
        <div className="world-map__entity-picker" role="dialog" aria-label="Add map entity">
          <h3>{entityPicker.parentId ? "Add subarea" : "Add map entity"}</h3>
          <p>Choose a starting shape. You can edit its name, outline and color afterwards.</p>
          <div>
            {(entityPicker.parentId
              ? subareaTypes(entityPicker.parentId)
              : ["River", "Forest", "Lake", "Region", "Settlement", "Building", "Point of Interest"]
            ).map((kind) => (
              <button key={kind} onClick={() => createEntity(kind)}>
                {kind}
              </button>
            ))}
          </div>
          <button onClick={() => setEntityPicker(null)}>Cancel</button>
        </div>
      )}
      {context && (
        <Menu
          label={context.nodeId ? "Place actions" : "Map actions"}
          at={{ x: context.x, y: context.y }}
          scope={menuScope.current}
          onClose={() => setContext(null)}
          items={placeMenuItems(context)}
        />
      )}
      {message && (
        <p className="world-map__notice" role="status">
          {message}
        </p>
      )}
    </section>
  );
}

// Keep roads clickable across painted terrain. Events bubble to the place in the React tree.
function TerrainLayer({
  host,
  node,
  mask,
  children,
}: {
  host: SVGGElement | null;
  node: MapNode;
  mask: string | undefined;
  children: React.ReactNode;
}) {
  if (!host || !hasEditableOutline(node)) return children;
  return createPortal(
    <g mask={mask} style={{ cursor: "pointer" }}>
      {children}
    </g>,
    host,
  );
}

function mapDuration(duration: string, language: string) {
  const match = duration.match(/^(\d+(?:\.\d+)?) (minutes?|hours?)$/);
  if (!match || language === "en") return duration;
  return Number(match[1]).toLocaleString(language) + (match[2]!.startsWith("h") ? " h" : " min");
}
