// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StateEngine } from "../../src/state/StateEngine";
import { EventLog } from "../../src/events/EventLog";
import { newOpportunity } from "../../src/library/playableCampaign";
import { storyRows, type StoryRow } from "../../src/ui/play/storyRows";
import { StoryLog } from "../../src/ui/play/StoryLog";
import { LanguageProvider } from "../../src/ui/i18n/LanguageProvider";
import { cutsceneAdventure } from "../fixtures/cutscenes";
import { finishCutscene } from "../../src/game/cutscenes";
import { describeEvents } from "../../src/game/narration";

let root: Root, host: HTMLDivElement;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value() {} });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

async function show(rows: StoryRow[], language?: "sv" | "nb") {
  // The language is read when the provider starts, so each language gets a fresh start.
  await act(async () => root.unmount());
  root = createRoot(host);
  if (language) localStorage.setItem("sandboxai:interface-language", language);
  else localStorage.removeItem("sandboxai:interface-language");
  await act(async () =>
    root.render(
      <LanguageProvider>
        <StoryLog
          rows={rows}
          showTime={false}
          hasEarlier={false}
          earlier={false}
          onToggleEarlier={() => {}}
          canRemember={false}
          onRowMenu={() => {}}
        />
      </LanguageProvider>,
    ),
  );
  return Array.from(host.querySelectorAll(".play-row--found"), (row) => row.textContent);
}
const found: StoryRow = { kind: "found", key: "t1:found", turn: 1, names: ["Jättespindeln"] };

it("tells a discovery in the player's language: English, Norwegian and Swedish", async () => {
  expect(await show([found])).toEqual(["You discover: Jättespindeln."]);
  expect(await show([found], "nb")).toEqual(["Du oppdager: Jättespindeln."]);
  expect(await show([found], "sv")).toEqual(["Du upptäcker: Jättespindeln."]);
});

it("names everyone who was found at once", async () => {
  const two: StoryRow = { ...found, names: ["Jättespindeln", "Fladdermusen"] };
  expect(await show([two])).toEqual(["You discover: Jättespindeln, Fladdermusen."]);
});

/** A game where "Search the roof" finds a hidden spider, played once. */
function searchedRoof() {
  const fixture = cutsceneAdventure();
  const session = fixture.start();
  const game = session.encounter!;
  const base = game.state.actors[Object.keys(game.state.actors).find((id) => id !== "player")!]!;
  game.state.actors.spider = {
    ...structuredClone(base),
    id: "spider",
    name: "Jättespindeln",
    team: "opponents",
    position: game.state.actors.player!.position,
    weapons: [],
    inventory: [],
    requiresFlags: ["roof-searched"],
  };
  game.definition.hostilities.push(["player", "opponents"]);
  const search = newOpportunity("Search the roof", "Something moves above you.");
  search.success.effects = [{ kind: "flag", flag: "roof-searched" }];
  delete (search as { counterpartyId?: string }).counterpartyId;
  game.definition.interactions.push(search);
  const engine = new StateEngine(session, new EventLog());
  engine.finishCutscene(session.adventure!.cutscenesPending[0]!);
  const now = engine.getSession();
  engine.executeEncounterAction({
    id: "search",
    expectedSceneId: now.adventure!.currentSceneId,
    expectedRevision: now.encounter!.state.revision,
    action: { kind: "interaction", interactionId: search.id },
  });
  return engine.getSession();
}
const OLD_LINE = "Du upptäcker: Jättespindeln.";
const mentions = (rows: StoryRow[]) =>
  rows.filter(
    (row) =>
      (row.kind === "found" && row.names.includes("Jättespindeln")) ||
      ("text" in row && row.text.includes("Jättespindeln")),
  );

it("a discovery by an action is its own line after what the action said, and the engine's text has none", async () => {
  const done = searchedRoof();
  const entry = done.encounter!.history.at(-1)!;
  expect(entry.text).not.toMatch(/upptäcker|discover/i);
  const rows = storyRows(done);
  const outcome = rows.findIndex(
    (row) => row.kind === "narrator" && /Something moves/.test(row.text),
  );
  const notice = rows.findIndex((row) => row.kind === "found");
  expect(outcome).toBeGreaterThanOrEqual(0);
  expect(notice).toBe(outcome + 1);
  expect(await show(rows)).toEqual(["You discover: Jättespindeln."]);
});

describe("games saved before the play view told discoveries", () => {
  it("an action turn that already has the line in its text gets no second line", async () => {
    const done = searchedRoof();
    // Saved the old way: the engine wrote the line into the outcome text.
    const old = structuredClone(done);
    const turn = old.conversation.find(
      (entry) =>
        typeof (entry as { content?: unknown }).content === "string" &&
        /Something moves/.test((entry as { content: string }).content),
    ) as { content: string };
    turn.content = `${turn.content} ${OLD_LINE}`;
    const history = old.encounter!.history.at(-1)!;
    history.text = `${history.text} ${OLD_LINE}`;
    const rows = storyRows(old);
    expect(rows.filter((row) => row.kind === "found")).toEqual([]);
    // Told exactly once, with the name.
    expect(mentions(rows)).toHaveLength(1);
    expect((mentions(rows)[0] as { text: string }).text).toContain(OLD_LINE);
    expect(await show(rows)).toEqual([]);
  });

  it("a film turn without discoveredIds is shown as prose with its own text, not as an empty line", async () => {
    const fixture = cutsceneAdventure();
    const session = fixture.start();
    const game = session.encounter!;
    const base = game.state.actors[Object.keys(game.state.actors).find((id) => id !== "player")!]!;
    game.state.actors.spider = {
      ...structuredClone(base),
      id: "spider",
      name: "Jättespindeln",
      team: "opponents",
      position: game.state.actors.player!.position,
      weapons: [],
      inventory: [],
      requiresFlags: ["woke"],
    };
    game.definition.hostilities.push(["player", "opponents"]);
    const next = finishCutscene(session, session.adventure!.cutscenesPending[0]!);
    // Today: one line with the name, told in the player's language.
    expect(mentions(storyRows(next)).map((row) => row.kind)).toEqual(["found"]);
    // Saved the old way: a turn with the flag and its own text, and no names kept.
    const old = structuredClone(next);
    const turn = old.conversation.find((entry) => (entry as { discovery?: boolean }).discovery) as {
      content: string;
      discoveredIds?: string[];
    };
    delete turn.discoveredIds;
    turn.content = OLD_LINE;
    const rows = storyRows(old);
    expect(rows.filter((row) => row.kind === "found")).toEqual([]);
    expect(mentions(rows)).toHaveLength(1);
    expect(mentions(rows)[0]).toMatchObject({ kind: "narrator", text: OLD_LINE });
  });
});

describe("the engine's text when something is left to the play view", () => {
  it("has no stray space or empty text where a discovery was left out", () => {
    const done = searchedRoof();
    const entry = done.encounter!.history.at(-1)!;
    const d = done.encounter!.definition;
    const s = done.encounter!.state;
    const text = describeEvents(d, s, entry.events);
    expect(text).toBe(text.trim());
    expect(text).not.toMatch(/\s{2,}/);
    const onlyFound = entry.events.filter((event) => event.kind === "revealed");
    expect(onlyFound).toHaveLength(1);
    expect(describeEvents(d, s, onlyFound)).toBe("");
  });
});
