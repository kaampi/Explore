import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { StateEngine } from "../../src/state/StateEngine";
import { EventLog } from "../../src/events/EventLog";
import { finishCutscene } from "../../src/game/cutscenes";
import { cutsceneAdventure } from "../fixtures/cutscenes";
import { storyRows } from "../../src/ui/play/storyRows";
import type { Session } from "../../src/state/StateSchema";

/** The film "intro" sets the fact "woke". A hostile person hides until that fact is set. */
function withHiddenSpider(onReveal?: "attack") {
  const session = cutsceneAdventure().start();
  const game = session.encounter!;
  const base = game.state.actors[Object.keys(game.state.actors).find((id) => id !== "player")!]!;
  game.state.actors.spider = {
    ...structuredClone(base),
    id: "spider",
    name: "Jättespindeln",
    team: "opponents",
    position: game.state.actors.player!.position,
    weapons: [],
    requiresFlags: ["woke"],
    ...(onReveal ? { onReveal } : {}),
  };
  game.definition.hostilities.push(["player", "opponents"]);
  return { session, id: session.adventure!.cutscenesPending[0]! };
}
const finish = (s: Session, id: string) => finishCutscene(s, id);

describe("a film that sets the fact a hidden person waits for", () => {
  it("finds her with the notice, and a person who waits starts no fight", () => {
    const { session, id } = withHiddenSpider();
    const next = finish(session, id);
    const entry = next.encounter!.history.at(-1)!;
    expect(entry.events.map((e) => e.kind)).toEqual(["revealed"]);
    expect(entry.text).toContain("Du upptäcker: Jättespindeln.");
    expect(next.encounter!.state.phase).toBe("exploration");
  });

  it("starts the fight in the same step when she attacks on being found", () => {
    const { session, id } = withHiddenSpider("attack");
    const next = finish(session, id);
    expect(next.encounter!.state.phase).toBe("combat");
    expect(next.encounter!.state.initiative!.order).toContain("spider");
    expect(
      next
        .encounter!.history.at(-1)!
        .events.map((e) => e.kind)
        .slice(0, 2),
    ).toEqual(["revealed", "initiative"]);
  });

  it("finds her only once: a fact that is already set gives no second discovery", () => {
    const { session, id } = withHiddenSpider("attack");
    session.encounter!.state.flags.push("woke");
    const before = session.encounter!.history.length;
    const next = finish(session, id);
    expect(next.encounter!.history).toHaveLength(before);
    expect(next.encounter!.state.phase).toBe("exploration");
  });
});

describe("what the player is told when the film ends", () => {
  const told = (s: Session) =>
    storyRows(s)
      .flatMap((row) => ("text" in row ? [row.text] : []))
      .filter((text) => text.includes("Du upptäcker: Jättespindeln."));

  for (const mode of ["wait", "attack"] as const) {
    it(`tells it once in the story, with ${mode === "wait" ? "Waits" : "Attacks"}`, () => {
      const { session, id } = withHiddenSpider(mode === "attack" ? "attack" : undefined);
      expect(told(session)).toEqual([]);
      const next = finish(session, id);
      expect(told(next)).toHaveLength(1);
      // The notice is its own line after the film, not a part of the film's text.
      const rows = storyRows(next);
      const film = rows.findIndex((row) => row.kind === "cutscene");
      const notice = rows.findIndex((row) => "text" in row && row.text.includes("Du upptäcker"));
      expect(film).toBeGreaterThanOrEqual(0);
      expect(notice).toBeGreaterThan(film);
    });
  }

  it("is not told again when the fact was already set", () => {
    const { session, id } = withHiddenSpider("attack");
    session.encounter!.state.flags.push("woke");
    expect(told(finish(session, id))).toEqual([]);
  });
});

describe("a journey with several films queued, the first of which finds someone", () => {
  /** The way to the tower queues "road", "bells" and "arrival". "road" sets "heard-the-wind". */
  function journey(hideSpider: boolean) {
    const fixture = cutsceneAdventure();
    const { campaign } = fixture;
    const [village, tower] = campaign.scenes;
    if (hideSpider) {
      const game = tower!.encounter!;
      const base =
        game.state.actors[Object.keys(game.state.actors).find((id) => id !== "player")!] ??
        game.state.actors.player!;
      game.state.actors.spider = {
        ...structuredClone(base),
        id: "spider",
        name: "Jättespindeln",
        team: "opponents",
        control: "npc",
        position: game.state.actors.player!.position,
        weapons: [],
        inventory: [],
        requiresFlags: ["heard-the-wind"],
      };
      game.definition.hostilities.push(["player", "opponents"]);
    }
    const engine = new StateEngine(fixture.start(), new EventLog());
    const act = (interactionId: string) => {
      const s = engine.getSession();
      engine.executeEncounterAction({
        id: crypto.randomUUID(),
        expectedSceneId: s.adventure!.currentSceneId,
        expectedRevision: s.encounter!.state.revision,
        action: { kind: "interaction", interactionId },
      });
    };
    engine.finishCutscene("intro");
    act(village!.encounter!.definition.interactions[0]!.id);
    const s = engine.getSession();
    engine.transitionAdventure({
      id: crypto.randomUUID(),
      expectedStateVersion: s.stateVersion,
      linkId: campaign.sceneLinks[0]!.id,
    });
    const queue = engine.getSession().adventure!.cutscenesPending.slice();
    // Films that a film sets off join the queue; the journey ends when it is empty.
    for (let i = 0; i < 20 && engine.getSession().adventure!.cutscenesPending.length; i++)
      engine.finishCutscene(engine.getSession().adventure!.cutscenesPending[0]!);
    return { session: engine.getSession(), queue };
  }
  const kindsOf = (s: Session) =>
    storyRows(s).map((row) =>
      row.kind === "cutscene"
        ? `film:${row.title}`
        : row.kind === "narrator" && row.text.includes("Du upptäcker")
          ? "found"
          : row.kind === "narrator"
            ? "prose"
            : row.kind,
    );

  it("shows the notice right after its film and the arrival after the whole queue", () => {
    const { session, queue } = journey(true);
    expect(queue.length).toBeGreaterThan(1);
    const shown = kindsOf(session);
    const found = shown.indexOf("found");
    const films = shown.flatMap((kind, i) => (kind.startsWith("film:") ? [i] : []));
    expect(found).toBe(films[0]! + 1);
    // Every film is shown before the arrival text, which is the last line.
    expect(films.at(-1)!).toBeLessThan(shown.lastIndexOf("prose"));
    expect(shown.at(-1)).toBe("prose");
  });

  it("saves the arrival at the time the clock shows, as the same journey without a find does", () => {
    for (const hide of [false, true]) {
      const { session } = journey(hide);
      const run = session.adventure!;
      expect(run.transitions.at(-1)!.clockMinutes).toBe(run.clockMinutes);
    }
  });

  it("the order and the time are the same with and without the find", () => {
    const withFind = journey(true).session;
    const without = journey(false).session;
    expect(withFind.adventure!.clockMinutes).toBe(without.adventure!.clockMinutes);
    expect(kindsOf(withFind).filter((kind) => kind !== "found")).toEqual(kindsOf(without));
  });
});
