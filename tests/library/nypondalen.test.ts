import { expect, it } from "vitest";
import { EventLog } from "../../src/events/EventLog";
import { StateEngine } from "../../src/state/StateEngine";
import { publicCommands, searchAction } from "../../src/game/catalog";
import { playMapModel } from "../../src/library/playMap";
import { revealOf, withReveal } from "../../src/library/mapDiscoveries";
import {
  adventureCompleted,
  adventureOptions,
  advanceAdventure,
  knownThings,
  sceneWays,
} from "../../src/game/AdventureEngine";
import { resolveEncounterAction } from "../../src/game/EncounterEngine";
import { pinSceneRoutes, sceneRoutes } from "../../src/library/sceneRoutes";
import { nypondalen } from "../../src/scenarios/nypondalen";
import { startPlayableCampaign } from "../../src/session/adventureStart";
import { formatGameTime } from "../../src/state/gameClock";
import { parseSession } from "../../src/state/StateSchema";

function start({ campaign, realm, places } = nypondalen()) {
  return startPlayableCampaign(campaign, campaign.scenes[0]!, places, crypto.randomUUID(), [realm]);
}

type Game = ReturnType<typeof start>;

function go(session: Game, minutes: number) {
  const way = sceneWays(session).find((item) => item.minutes === minutes)!;
  const request = {
    id: crypto.randomUUID(),
    linkId: way.id,
    expectedStateVersion: session.stateVersion,
  };
  const { run, game, flags } = advanceAdventure(session, request);
  const next = parseSession({
    ...session,
    adventure: run,
    encounter: game,
    storyFlags: flags,
    stateVersion: session.stateVersion + 1,
  });
  expect(() => advanceAdventure(next, request)).toThrow(/already/);
  return next;
}

it("takes the direct road in a single trip, without visiting the wagon", () => {
  const game = start();
  expect(sceneWays(game).map((w) => w.minutes)).toEqual([12, 7]);
  const gate = go(game, 12);
  expect(gate.adventure!.transitions).toHaveLength(1);
  expect(adventureCompleted(gate)).toBe(true);
  expect(formatGameTime(gate.adventure!.clockMinutes)).toContain("08:12");
  expect(gate.storyFlags).not.toContain("nypondalen:seal");
});

it("stops, allows a return and charges the remaining leg only once after a save", () => {
  const game = start();
  const wagon = go(game, 7);
  expect(formatGameTime(wagon.adventure!.clockMinutes)).toContain("08:07");
  expect(adventureCompleted(wagon)).toBe(false);
  const back = go(wagon, 7);
  expect(back.adventure!.currentSceneId).toBe(game.adventure!.currentSceneId);
  expect(formatGameTime(back.adventure!.clockMinutes)).toContain("08:14");
  const encounter = resolveEncounterAction(wagon.encounter!, {
    id: crypto.randomUUID(),
    expectedRevision: wagon.encounter!.state.revision,
    action: { kind: "interaction", interactionId: "inspect-wagon" },
  });
  const restored = parseSession(JSON.parse(JSON.stringify({ ...wagon, encounter })));
  const gate = go(restored, 9);
  expect(gate.adventure!.transitions.map((t) => t.clockMinutes)).toEqual([487, 496]);
  expect(gate.storyFlags).toContain("nypondalen:seal");
  expect(adventureCompleted(gate)).toBe(true);
  expect(start().storyFlags).not.toContain("nypondalen:seal");
});

it("pins the map time per game and leaves ordinary links alone", () => {
  const bundle = nypondalen();
  const game = start(bundle);
  const map = bundle.realm.worldMap!;
  map.routes[0]!.duration = "17 minuter";
  expect(sceneWays(game)[0]!.minutes).toBe(12);
  expect(sceneWays(start(bundle))[0]!.minutes).toBe(17);
  const manual = { ...bundle.campaign.sceneLinks[0]!, mapRouteId: undefined, minutes: 3 };
  expect(pinSceneRoutes([manual], [])).toEqual([manual]);
});

it("rejects unavailable, ambiguous and reversed links instead of finding a shortcut", () => {
  const { campaign, realm } = nypondalen();
  const map = realm.worldMap!;
  const road = map.routes[0]!;
  const link = campaign.sceneLinks.find((item) => item.mapRouteId === road.id)!;
  const reversed = { ...link, fromSceneId: link.toSceneId, toSceneId: link.fromSceneId };
  expect(sceneRoutes(reversed, campaign.scenes, map)).toEqual([]);
  for (const routes of [
    [],
    [road, road],
    [{ ...road, access: "hidden" as const }],
    [{ ...road, access: "locked" as const }],
    [{ ...road, duration: "Blocked by terrain" }],
    [{ ...road, id: "another" }],
  ]) {
    expect(() => pinSceneRoutes([link], campaign.scenes, { ...map, routes })).toThrow(/route/);
  }
});

it("keeps the path and the entrance secret until separate searches, including after reload", () => {
  const bundle = nypondalen();
  let engine = new StateEngine(start(bundle), new EventLog());
  const current = () => engine.getSession();
  const map = () => playMapModel(current())!;
  const commands = () => publicCommands(current().encounter!).map((cmd) => cmd.label);
  const search = () => {
    const game = current().encounter!;
    engine.executeEncounterAction({
      id: crypto.randomUUID(),
      expectedSceneId: game.definition.id,
      expectedRevision: game.state.revision,
      action: searchAction(game)!,
    });
  };
  const walk = (minutes: number) => {
    const way = adventureOptions(current()).find((item) => item.minutes === minutes)!;
    engine.transitionAdventure({
      id: crypto.randomUUID(),
      expectedStateVersion: current().stateVersion,
      linkId: way.id,
    });
  };
  expect(searchAction(current().encounter!)).toBeUndefined();
  walk(7);
  expect(map().nodes).toHaveLength(3);
  expect(map().routes).toHaveLength(3);
  expect(JSON.stringify(map())).not.toMatch(/bergvägg|stenlucka|järnring/i);
  expect(commands().join(" ")).not.toMatch(/sigill|undersök vagnen/i);
  expect(sceneWays(current()).map((way) => way.minutes)).not.toContain(4);
  const hidden = current().adventure!.links.find((link) => link.minutes === 4)!;
  expect(() =>
    engine.transitionAdventure({
      id: crypto.randomUUID(),
      expectedStateVersion: current().stateVersion,
      linkId: hidden.id,
    }),
  ).toThrow(/not available/);

  search();
  expect(searchAction(current().encounter!)).toBeUndefined();
  expect(map().nodes.map((node) => node.name)).toContain("Bergväggen");
  expect(map().routes).toHaveLength(4);
  expect(JSON.stringify(map())).not.toMatch(/stenlucka|järnring/i);
  expect(knownThings(current())).toHaveLength(1);
  walk(4);
  expect(map().current.name).toBe("Bergväggen");
  expect(commands().join(" ")).not.toMatch(/järnring|stenlucka/i);
  expect(current().adventure!.clockMinutes).toBe(491);
  search();
  engine = new StateEngine(parseSession(JSON.parse(JSON.stringify(current()))), new EventLog());
  expect(map().current.name).toBe("Bergväggen");
  expect(map().nodes.find((n) => n.name === "Stenluckan")?.entrance).toBe("locked");
  expect(map().routes).toHaveLength(4);
  expect(commands().join(" ")).toContain("Dra i järnringen");
  expect(knownThings(current())).toHaveLength(2);
  expect(searchAction(current().encounter!)).toBeUndefined();
  expect(current().adventure!.clockMinutes).toBe(491);
  expect(sceneWays(current()).map((way) => way.label)).toEqual(["Gå tillbaka till vagnen"]);
  walk(4);
  expect(current().adventure!.clockMinutes).toBe(495);
  expect(searchAction(current().encounter!)).toBeUndefined();
  expect(map().nodes).toHaveLength(5);
  expect(playMapModel(start(bundle))!.nodes).toHaveLength(3);
  expect(bundle.realm.worldMap!.routes.at(-1)!.access).toBe("hidden");
});

it("clears a map reveal without removing the author's other consequences", () => {
  const bundle = nypondalen();
  const wagon = bundle.campaign.scenes.find((s) => s.name === "Den övergivna vagnen")!;
  const action = wagon.encounter!.definition.interactions.find((item) => item.search)!;
  expect(revealOf(action)).toBeTruthy();
  action.success = withReveal(action, "");
  expect(revealOf(action)).toBe("");
  expect(action.success.effects).toEqual([{ kind: "flag", flag: "nypondalen:seal" }]);
  expect(() => start(bundle)).toThrow(/discovery/);
});
