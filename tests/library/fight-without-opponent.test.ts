import { describe, expect, it } from "vitest";
import {
  adventureFacts,
  connectedAdventureExample,
  newOpportunity,
} from "../../src/library/playableCampaign";
import { newCharacterTemplate } from "../../src/library/LibrarySchema";
import { addPerson } from "../../src/library/sceneParts";
import { hideUntilOutcome, setStance } from "../../src/library/sceneCast";
import { storyboardWarnings } from "../../src/ui/studio/storyboardReadiness";

/** Scene one has a hidden hostile spider, found by "Search the roof", and an action "Attack" that starts a fight. */
function setup() {
  const built = connectedAdventureExample();
  const spider = newCharacterTemplate({ name: "Jättespindeln" });
  let scene = addPerson(structuredClone(built.campaign.scenes[0]!), spider);
  scene = setStance(scene, spider.id, "hostile");
  const search = newOpportunity("Search the roof", "Something moves.");
  const attack = newOpportunity("Attack", "You strike.");
  attack.success.effects = [{ kind: "start-combat" }];
  scene.encounter!.definition.interactions.push(search, attack);
  scene = hideUntilOutcome(scene, spider.id, search.id, "success");
  built.campaign.scenes[0] = scene;
  const actor = Object.values(scene.encounter!.state.actors).find(
    (a) => a.name === "Jättespindeln",
  )!;
  actor.weapons = [];
  const facts = () => new Set(adventureFacts(built.campaign).map((f) => f.id));
  const fight = () =>
    storyboardWarnings(built.campaign, facts()).filter((w) => w.message.includes("starts a fight"));
  return { built, scene, spider, search, attack, fight };
}

describe("a fight that cannot start before the hostile person is found", () => {
  it("warns that the action starts no fight until the person is discovered", () => {
    const { fight, attack } = setup();
    const warnings = fight();
    expect(warnings).toHaveLength(1);
    const [warning] = warnings;
    expect(warning!.message).toContain("“Attack”");
    expect(warning!.message).toContain(
      "no hostile person is in view until Jättespindeln is discovered",
    );
    expect(warning!.message).toContain("does not start any fight until then");
    expect("action" in warning! && warning!.action).toEqual({ id: attack.id, field: "label" });
  });

  it("gives no warning when the action needs the discovery", () => {
    const { fight, built, spider } = setup();
    const scene = built.campaign.scenes[0]!;
    const fact = scene.people.find((p) => p.characterId === spider.id)!.hidden!.revealedBy;
    const attack = scene.encounter!.definition.interactions.find((i) => i.label === "Attack")!;
    attack.requiresFlags = [fact];
    expect(fight()).toEqual([]);
  });

  it("gives no warning when a hostile person is in view from the start", () => {
    const { fight, built } = setup();
    const scene = built.campaign.scenes[0]!;
    const bandit = newCharacterTemplate({ name: "Banditen" });
    built.campaign.scenes[0] = setStance(addPerson(scene, bandit), bandit.id, "hostile");
    expect(fight()).toEqual([]);
  });

  it("gives no warning when nothing is hidden, and does not touch what is valid in the engine", () => {
    const { fight, built, spider } = setup();
    const scene = built.campaign.scenes[0]!;
    const next = structuredClone(scene);
    delete next.people.find((p) => p.characterId === spider.id)!.hidden;
    delete next.encounter!.state.actors[`npc:${spider.id}`]!.requiresFlags;
    built.campaign.scenes[0] = next;
    expect(fight()).toEqual([]);
  });
});
