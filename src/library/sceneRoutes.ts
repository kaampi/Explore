import type { StoryboardLink } from "./LibrarySchema";
import type { WorldMap } from "./worldMap";
import { parseTravelMinutes } from "../state/gameClock";

type Stop = { id: string; mapNodeId?: string | undefined };

// A stop is a real scene. Never substitute a shortcut, a hidden path or a reversed one-way road.
export function sceneRoutes(link: StoryboardLink, scenes: Stop[], map?: WorldMap) {
  const from = scenes.find((s) => s.id === link.fromSceneId)?.mapNodeId;
  const to = scenes.find((s) => s.id === link.toSceneId)?.mapNodeId;
  if (!map || !from || !to) return [];
  const visible = (id: string) => {
    const node = map.nodes.find((n) => n.id === id);
    return node && !node.isJunction && (node.visibility ?? "visible") === "visible";
  };
  if (!visible(from) || !visible(to)) return [];
  return map.routes.flatMap((route) => {
    const forward = route.from === from && route.to === to;
    const reverse = route.bothWays && route.from === to && route.to === from;
    if (!route.id || route.access !== "open" || !(forward || reverse)) return [];
    const minutes = parseTravelMinutes(route.duration);
    return minutes && map.routes.filter((r) => r.id === route.id).length === 1
      ? [{ route, minutes }]
      : [];
  });
}

export function pinSceneRoutes(links: StoryboardLink[], scenes: Stop[], map?: WorldMap) {
  return links.map((link) => {
    if (!link.mapRouteId) return link;
    const match = sceneRoutes(link, scenes, map).find(({ route }) => route.id === link.mapRouteId);
    if (!match) {
      const name = link.label || link.id;
      throw Error(
        `“${name}” needs an open route with a travel time. Check the connection in Storyboard.`,
      );
    }
    return { ...link, minutes: match.minutes };
  });
}
