import type { EncounterGame } from "../game/EncounterSchema";
import { revealOf, routeFlag } from "./mapDiscoveries";
import type { StoryboardLink } from "./LibrarySchema";
import type { WorldMap } from "./worldMap";
import { parseTravelMinutes } from "../state/gameClock";

type Stop = {
  id: string;
  mapNodeId?: string | undefined;
  encounter?: EncounterGame | undefined;
  game?: EncounterGame | undefined;
};

function hasDiscovery(scenes: Stop[], id: string) {
  return scenes.some((scene) =>
    (scene.game ?? scene.encounter)?.definition.interactions.some(
      (action) => revealOf(action) === routeFlag(id),
    ),
  );
}

// A hidden path needs an explicit discovery. A locked path stays locked.
export function sceneRoutes(link: StoryboardLink, scenes: Stop[], map?: WorldMap) {
  const from = scenes.find((s) => s.id === link.fromSceneId)?.mapNodeId;
  const to = scenes.find((s) => s.id === link.toSceneId)?.mapNodeId;
  if (!map || !from || !to) return [];
  const usable = (id: string, secret: boolean) => {
    const node = map.nodes.find((n) => n.id === id);
    if (!node || node.isJunction) return false;
    if (node.visibility === "hidden") return secret;
    return !node.visibility || node.visibility === "visible";
  };
  return map.routes.flatMap((route) => {
    const forward = route.from === from && route.to === to;
    const reverse = route.bothWays && route.from === to && route.to === from;
    if (!route.id || route.access === "locked" || !(forward || reverse)) return [];
    const secret = route.access === "hidden";
    if (secret && !hasDiscovery(scenes, route.id)) return [];
    if (!usable(from, secret) || !usable(to, secret)) return [];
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
      throw Error(`Check the route for “${name}” in Storyboard. Hidden routes need a discovery.`);
    }
    const requiresFlags = new Set(link.requiresFlags);
    if (match.route.access === "hidden") requiresFlags.add(routeFlag(match.route.id));
    return { ...link, minutes: match.minutes, requiresFlags: [...requiresFlags] };
  });
}
