import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { finishCutscene } from "../../src/game/cutscenes";
import { cutsceneAdventure } from "../fixtures/cutscenes";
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
