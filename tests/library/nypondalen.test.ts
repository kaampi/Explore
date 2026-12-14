import { expect, it } from "vitest";
import { adventureCompleted, advanceAdventure, sceneWays } from "../../src/game/AdventureEngine";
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
