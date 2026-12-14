import type { Interaction } from "../game/EncounterSchema";
import type { WorldMap } from "./worldMap";

// These are ordinary story flags. The run carries them across scenes and saves.
export const routeFlag = (id: string) => "map:route:" + id;
export const placeFlag = (id: string) => "map:place:" + id;
type Effect = Interaction["success"]["effects"][number];
const isReveal = (effect: Effect) =>
  effect.kind === "flag" && /^map:(route|place):/.test(effect.flag);

export function revealOf(action: Interaction) {
  const found = action.success.effects.find(isReveal);
  return found?.kind === "flag" ? found.flag : "";
}

export function withReveal(action: Interaction, value: string) {
  const effects = action.success.effects.filter((effect) => !isReveal(effect));
  if (value) effects.push({ kind: "flag", flag: value });
  return { ...action.success, effects };
}

export function discoveryTargets(map: WorldMap) {
  const name = (id: string) => map.nodes.find((node) => node.id === id)?.name;
  return [
    ...map.routes
      .filter((r) => r.access === "hidden" && r.id && routeFlag(r.id).length <= 120)
      .map((r) => ({
        value: routeFlag(r.id),
        label: [name(r.from) + " → " + name(r.to), r.description].filter(Boolean).join(" · "),
      })),
    ...map.nodes
      .filter((n) => n.visibility === "hidden" && !n.isJunction && placeFlag(n.id).length <= 120)
      .map((n) => ({ value: placeFlag(n.id), label: n.name })),
  ];
}

// Knowing a route reveals its endpoints. Knowing a place alone never opens a route.
export function discoveredMap(map: WorldMap, flags: ReadonlySet<string>) {
  const places = new Set<string>();
  for (const node of map.nodes) {
    if (node.visibility === "hidden" && flags.has(placeFlag(node.id))) places.add(node.id);
  }
  const routes = map.routes.map((route) => {
    if (route.access !== "hidden" || !flags.has(routeFlag(route.id))) return route;
    places.add(route.from);
    places.add(route.to);
    return { ...route, access: "open" as const };
  });
  return { routes, places };
}
