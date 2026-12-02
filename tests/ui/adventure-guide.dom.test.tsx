// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { IDBFactory } from "fake-indexeddb";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { EventLog } from "../../src/events/EventLog";
import { copyOfImageStyle, imageStyleById } from "../../src/library/imageStyles";
import { exampleRulesetTemplates, exampleVoiceTemplates } from "../../src/library/exampleTemplates";
import { newPlaceTemplate, newRealmTemplate } from "../../src/library/LibrarySchema";
import { newAdventureGuideDraft } from "../../src/library/adventureGuidePlan";
import { lighthouseExample } from "../../src/library/examples/guidePlans";
import type { GuideSceneTarget } from "../../src/library/guideSceneRevision";
import { GuideSceneEditor } from "../../src/ui/studio/GuideSceneEditor";
import { discussGuideQuestion } from "../../src/library/guideAssistant";
import { newGuideChoice, newGuideInterview } from "../../src/library/guideInterview";
import {
  GuideInterviewConflictError,
  IndexedDBRepository,
} from "../../src/persistence/IndexedDBRepository";
import type { Session } from "../../src/state/StateSchema";
import { StateEngine } from "../../src/state/StateEngine";
import { adventureOptions } from "../../src/game/AdventureEngine";
import { AdventureGuide } from "../../src/ui/studio/AdventureGuide";
import { CampaignStudio } from "../../src/ui/studio/CampaignStudio";
import { ConnectionProvider } from "../../src/ui/connection/ConnectionProvider";
import { LanguageProvider } from "../../src/ui/i18n/LanguageProvider";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
});

function mountGuide(
  repo: IndexedDBRepository,
  language: "sv" | "en" = "sv",
  connected = false,
  sceneTarget?: GuideSceneTarget,
) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onStart = vi.fn<(session: Session) => Promise<void>>().mockResolvedValue(undefined);
  const openStoryboard = vi.fn<(id: string) => void>();
  function Harness() {
    const [open, setOpen] = useState(true);
    const [campaignId, setCampaignId] = useState<string>();
    if (sceneTarget)
      return (
        <GuideSceneEditor repo={repo} target={sceneTarget} close={() => {}} onPlay={onStart} />
      );
    if (campaignId)
      return (
        <CampaignStudio
          repo={repo}
          sessionId="guide-offline"
          resume={{ campaignId, openStoryboard: true }}
          onStart={onStart}
          onOpenShelf={() => {}}
          onOneOff={() => {}}
        />
      );
    return open ? (
      <AdventureGuide
        repo={repo}
        sessionId="guide-offline"
        close={() => setOpen(false)}
        onStart={onStart}
        onCreated={async () => {}}
        openStoryboard={(id) => {
          openStoryboard(id);
          setCampaignId(id);
        }}
      />
    ) : (
      <button type="button" onClick={() => setOpen(true)}>
        Öppna guiden igen
      </button>
    );
  }
  async function until(check: () => void) {
    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
      check();
    });
  }
  async function click(label: string, selector = "") {
    const area = selector ? host.querySelector(selector)! : host;
    const button = Array.from(area.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === label,
    );
    expect(button, label).toBeDefined();
    await act(async () => button!.click());
  }
  function field(label: string, selector = "") {
    const area = selector ? host.querySelector(selector)! : host;
    const found = Array.from(area.querySelectorAll("label"))
      .find((node) => node.firstElementChild?.textContent === label)
      ?.querySelector("input, textarea, select");
    expect(found, label).toBeDefined();
    return found as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  }
  async function fill(label: string, value: string, selector = "") {
    const control = field(label, selector);
    const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), "value")!.set!;
    await act(async () => {
      set.call(control, value);
      control.dispatchEvent(
        new Event(control instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }),
      );
    });
  }
  async function reveal(label: string) {
    const overview = host.querySelector<HTMLDetailsElement>(".guide-overview")!;
    if (!overview.open) await act(async () => overview.querySelector("summary")!.click());
    const details = overview.querySelector<HTMLDetailsElement>(".guide-editor details")!;
    if (!details.open) await act(async () => details.querySelector("summary")!.click());
    await click(label, ".guide-overview .guide-editor details");
  }
  return {
    host,
    onStart,
    openStoryboard,
    until,
    click,
    field,
    fill,
    reveal,
    /** Opens the guide. A new draft starts with "About the game": by default it is passed with Continue. */
    open: async (passSetup = true, remember = true) => {
      localStorage.setItem("sandboxai:interface-language", language);
      // Most tests are in one language: a new draft takes it from what Explore remembers.
      if (remember && localStorage.getItem("explore.guide-setup") === null)
        localStorage.setItem(
          "explore.guide-setup",
          JSON.stringify({ voice: {}, style: {}, language }),
        );
      await act(async () =>
        root.render(
          <LanguageProvider>
            {connected ? (
              <ConnectionProvider>
                <Harness />
              </ConnectionProvider>
            ) : (
              <Harness />
            )}
          </LanguageProvider>,
        ),
      );
      await until(() =>
        expect(
          host.querySelector(
            sceneTarget
              ? ".guide-scene-revision .guide-plan-section"
              : ".guide-columns, .guide-image-plan, .guide-setup",
          ),
        ).not.toBeNull(),
      );
      if (passSetup && host.querySelector(".guide-setup")) {
        await click(language === "sv" ? "Fortsätt" : "Continue");
        await until(() => expect(host.querySelector(".guide-columns")).not.toBeNull());
      }
    },
    cleanup: async () => {
      await act(async () => root.unmount());
      host.remove();
      localStorage.removeItem("sandboxai:interface-language");
    },
  };
}

it("shows English guide controls and local suggestions when Explore is set to English", async () => {
  const view = mountGuide(new IndexedDBRepository(new IDBFactory(), "english-guide"), "en");
  try {
    await view.open();
    expect(view.host.textContent).toContain("Create with the guide");
    expect(view.host.textContent).toContain(
      "What do you already know about the game you want to create?",
    );
    const actions = view.host.querySelector(".guide-idea-actions");
    expect(
      Array.from(actions?.querySelectorAll("button") ?? [], (button) => button.textContent),
    ).toEqual(["Next", "Help me get started"]);
    await view.click("Help me get started");
    await view.click("A musician needs a place for tonight’s concert.");
    expect(view.field("Your idea").value).toBe("A musician needs a place for tonight’s concert.");
    await view.click("Next");
    await view.click("Make the opening playable");
    expect(view.host.textContent).toContain("Who would you like the player to be?");
    expect(view.host.textContent).not.toMatch(/Skapa med guide|Spelplan|Spelarens roll/);
  } finally {
    await view.cleanup();
  }
});

it("creates a writer's own playable opening with local help and keeps the response when switching panels", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "interview-first");
  const view = mountGuide(repo);
  const fetcher = vi.fn().mockRejectedValue(new Error("Offline"));
  vi.stubGlobal("fetch", fetcher);
  try {
    await view.open();
    const headings = () =>
      Array.from(
        view.host.querySelectorAll(".guide-plan .guide-editor h3"),
        (element) => element.textContent,
      );
    expect(headings()).toEqual(["Din idé"]);
    expect(view.host.querySelector<HTMLDetailsElement>(".guide-plan details")?.open).toBe(false);
    await view.fill("Din idé", "En budcyklist hittar en övergiven väska.");
    expect(headings()).toEqual(["Din idé"]);
    await view.click("Nästa");
    await view.click("Gör öppningen spelbar");
    await view.fill("Spelarens roll", "Sam", ".guide-question");
    expect(headings()).toEqual(["Din idé", "Spelarroll"]);
    await view.click("Nästa");
    await view.fill("Platsens namn", "Stationen", ".guide-question");
    await view.click("Nästa");
    expect(view.host.querySelector('[aria-current="step"]')?.textContent).toContain(
      "Första intrycket",
    );
    const original = "En väska står ensam vid bänken.\n\nRegnet slår mot rutorna.";
    const arrival = "En väska står ensam vid bänken.\n\nSam hör en dörr öppnas bakom sig.";
    const secret = "Emma vet vem som tog väskan.";
    await view.fill("Ankomst", original);
    await view.fill("Bara du vet", secret);
    expect(view.host.querySelector(".text-suggest-button")).toBeNull();
    expect(view.host.querySelector(".guide-plan .guide-opening-text")?.textContent).toBe(original);
    await view.click("Förhandsvisa öppningen");
    const dialog = view.host.querySelector<HTMLDialogElement>("dialog[open]")!;
    expect(dialog.querySelector(".guide-opening-text")?.textContent).toBe(original);
    expect(dialog.textContent).not.toContain(secret);
    expect(await repo.listCampaigns()).toHaveLength(0);
    await view.click("Tillbaka och skriv");
    expect(document.activeElement).toBe(view.field("Ankomst"));
    await view.fill("Ankomst", arrival);
    await view.click("Förhandsvisa öppningen");
    expect(view.host.querySelector("dialog[open] .guide-opening-text")?.textContent).toBe(arrival);
    await view.click("Tillbaka och skriv");
    await view.click("Nästa");
    await view.click("Be någon om hjälp");
    await view.click("Nästa");
    await view.click("Bolla med Assistenten");
    await view.click("Skicka till Assistenten");
    expect(view.host.textContent).toContain("Assistenten är inte tillgänglig just nu.");
    await view.click("Bolla med Assistenten");
    await view.click("Hjälp mig hitta på");
    await view.click("Personen vill ha något i gengäld.");
    await view.fill("Följd", "Perrongvärden ber Sam hålla upp dörren.");
    await view.click("Spelarens sida", ".guide-mobile-tabs");
    expect(view.host.querySelector(".guide-columns")?.getAttribute("data-pane")).toBe("plan");
    expect(view.field("Följd i spelplanen").value).toBe("Perrongvärden ber Sam hålla upp dörren.");
    await view.click("Spelflöde");
    expect(view.host.querySelector(".guide-plan")?.textContent).toContain("Perrongvärden ber Sam");
    await view.click("Frågan", ".guide-mobile-tabs");
    expect(view.field("Följd").value).toBe("Perrongvärden ber Sam hålla upp dörren.");
    await view.click("Nästa");
    await view.click("Granska och skapa äventyr");
    const approve = Array.from(view.host.querySelectorAll("button")).find(
      (button) => button.textContent === "Godkänn och skapa",
    )!;
    await act(async () => {
      approve.click();
      approve.click();
    });
    await view.until(() => expect(view.host.textContent).toContain("Äventyret är sparat"));
    const [campaign] = await repo.listCampaigns();
    expect(await repo.listCampaigns()).toHaveLength(1);
    expect(campaign?.playerIntro).toBe(arrival);
    await view.click("Provspela från början");
    await view.until(() => expect(view.onStart).toHaveBeenCalledTimes(1));
    const [session] = view.onStart.mock.calls[0]!;
    expect(session.sceneId).toBe(campaign?.startSceneId);
    expect(session.encounter?.definition.description).toBe(arrival);
    expect(JSON.stringify(session)).not.toContain(secret);
    const engine = new StateEngine(session, new EventLog());
    const game = session.encounter!;
    const interaction = game.definition.interactions[0]!;
    engine.executeEncounterAction({
      id: "first-choice",
      expectedRevision: game.state.revision,
      expectedSceneId: game.definition.id,
      action: { kind: "interaction", interactionId: interaction.id },
    });
    expect(engine.getSession().encounter?.history[0]?.events).toContainEqual(
      expect.objectContaining({
        kind: "interaction",
        text: "Perrongvärden ber Sam hålla upp dörren.",
      }),
    );
    await view.click("Öppna Storyboard");
    expect(view.openStoryboard).toHaveBeenCalledWith(campaign?.id);
    await view.until(() =>
      expect(view.host.querySelector('[aria-label="Playable adventure editor"]')).not.toBeNull(),
    );
    expect(fetcher).not.toHaveBeenCalled();
  } finally {
    await view.cleanup();
    vi.unstubAllGlobals();
  }
});

function ollamaAnswer(answer: object | string, doneReason = "stop") {
  return new Response(
    [
      JSON.stringify({
        message: { content: typeof answer === "string" ? answer : JSON.stringify(answer) },
      }),
      JSON.stringify({ done: true, done_reason: doneReason }),
      "",
    ].join("\n"),
  );
}

function mockGuideModel(complete: (init?: RequestInit) => Response | Promise<Response>) {
  const chat = vi.fn(complete);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/tags")) return Response.json({ models: [{ name: "guide:latest" }] });
      if (url.endsWith("/api/show")) return Response.json({ capabilities: ["completion"] });
      if (url.endsWith("/api/chat")) return chat(init);
      throw new Error(`Unexpected request to ${url}`);
    }),
  );
  return chat;
}

it("returns from the preview to the step it was opened from, with that step's own field in focus", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "interview-preview-return");
  const view = mountGuide(repo);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
  try {
    await view.open();
    await view.fill("Din idé", "En budcyklist hittar en övergiven väska.");
    await view.click("Nästa");
    await view.click("Gör öppningen spelbar");
    await view.fill("Spelarens roll", "Sam", ".guide-question");
    await view.click("Nästa");
    await view.fill("Platsens namn", "Stationen", ".guide-question");
    await view.click("Nästa");
    await view.fill("Ankomst", "En väska står ensam vid bänken.");
    await view.click("Nästa");
    const current = () => view.host.querySelector('[aria-current="step"]')?.textContent ?? "";
    // Step 5: the player's first action.
    expect(current()).toContain("Något att göra");
    await view.fill("Handling", "Ge väskan till vakten", ".guide-question");
    await view.click("Förhandsvisa öppningen");
    await view.click("Tillbaka och skriv");
    expect(current()).toContain("Något att göra");
    expect(document.activeElement).toBe(view.field("Handling", ".guide-question"));
    // Step 6: the outcome says which action it is for, and returns to its own field.
    await view.click("Nästa");
    expect(current()).toContain("Vad som händer");
    expect(view.host.querySelector(".guide-outcome-for")?.textContent).toContain(
      "Ge väskan till vakten",
    );
    await view.fill("Följd", "Vakten nickar och tar den.");
    await view.click("Förhandsvisa öppningen");
    await view.click("Tillbaka och skriv");
    expect(current()).toContain("Vad som händer");
    expect(document.activeElement).toBe(view.field("Följd", ".guide-question"));
  } finally {
    await view.cleanup();
  }
});

it("says which action an outcome is for when there are several, and lets the author switch", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "interview-outcome-for");
  const interview = newGuideInterview("sv");
  const ge = { ...newGuideChoice(), label: "Ge", outcome: "" };
  const behall = { ...newGuideChoice(), label: "Behåll", outcome: "" };
  await repo.saveGuideInterview(
    {
      ...interview,
      premise: "Halsbandet",
      role: { name: "Sam", note: "" },
      opening: { ...interview.opening, arrival: "Emma ser på dig.", place: { name: "Baren" } },
      choices: [ge, behall],
      subject: "opening",
      question: "outcome",
    },
    undefined,
  );
  const view = mountGuide(repo);
  try {
    await view.open();
    const forText = () => view.host.querySelector(".guide-outcome-for")?.textContent ?? "";
    expect(forText()).toContain("Ge");
    const choose = (label: string) =>
      Array.from(
        view.host.querySelectorAll<HTMLButtonElement>(".guide-question [role=group] button"),
      ).find((button) => button.textContent === label)!;
    expect(choose("Ge").getAttribute("aria-pressed")).toBe("true");
    await act(async () => choose("Behåll").click());
    expect(forText()).toContain("Behåll");
    await view.fill("Följd", "Emma andas ut.", ".guide-question");
    const saved = await repo.loadGuideInterview();
    expect(saved?.choices.find(({ label }) => label === "Behåll")?.outcome).toBe("Emma andas ut.");
    expect(saved?.choices.find(({ label }) => label === "Ge")?.outcome).toBe("");
  } finally {
    await view.cleanup();
  }
});

it("lets a long opening scroll, beside the field and in the full-window preview", () => {
  const css = readFileSync("src/ui/studio/adventure-guide.css", "utf8");
  // The full-window preview scrolls, with its heading and the way back kept in view.
  expect(css).toMatch(/--bare:has\(\.guide-opening-dialog\)\s*\{[^}]*overflow-y:\s*auto/);
  expect(css).toMatch(/\.guide-opening-dialog > header\s*\{[^}]*position:\s*sticky/);
  // The box beside the writing field has its own height and scrolls.
  expect(css).toMatch(
    /\.guide-plan \.guide-opening-preview\[data-scrollable\]\s*\{[^}]*overflow-y:\s*auto/,
  );
});

/** A guide draft with three actions, ready to be made into an adventure. */
async function threeActions(repo: IndexedDBRepository, question: "outcome" | "action" = "outcome") {
  const interview = newGuideInterview("sv");
  const choice = (label: string, outcome: string) => ({ ...newGuideChoice(), label, outcome });
  await repo.saveGuideInterview(
    {
      ...interview,
      premise: "Halsbandet",
      role: { name: "Sam", note: "" },
      opening: { ...interview.opening, arrival: "Emma ser på dig.", place: { name: "Baren" } },
      choices: [
        choice("Ge", "Emma tar emot."),
        choice("Fråga", "Emma tvekar."),
        choice("Behåll", "Emma suckar."),
      ],
      subject: "opening",
      question,
    },
    undefined,
  );
}
const labelsInButtons = (host: HTMLElement) =>
  Array.from(
    host.querySelectorAll<HTMLButtonElement>(".guide-question [role=group] button"),
    (b) => b.textContent,
  );

it("removes the middle of three actions from the outcome step: the buttons, the preview, the saved draft and the adventure", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "interview-remove-choice");
  await threeActions(repo);
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  const view = mountGuide(repo);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
  try {
    await view.open();
    expect(labelsInButtons(view.host)).toEqual(["Ge", "Fråga", "Behåll"]);
    const pick = async (label: string) => view.click(label, ".guide-question [role=group]");
    await pick("Fråga");
    expect(view.host.querySelector(".guide-outcome-for")?.textContent).toContain("Fråga");
    await view.click("Ta bort handlingen", ".guide-question");
    // Asked first, by name, because the action has an outcome.
    expect(confirm).toHaveBeenCalledWith("Ta bort ”Fråga” och dess följd?");
    expect(labelsInButtons(view.host)).toEqual(["Ge", "Behåll"]);
    // It was the one chosen, so the next one is chosen.
    expect(view.host.querySelector(".guide-outcome-for")?.textContent).toContain("Behåll");
    expect(
      view.host.querySelector(".guide-question [role=group] [aria-pressed=true]")?.textContent,
    ).toBe("Behåll");
    // The draft is saved with two actions, and nothing else in it changed.
    await view.until(async () => {
      const saved = await repo.loadGuideInterview();
      expect(saved?.choices.map((c) => c.label)).toEqual(["Ge", "Behåll"]);
      expect(saved?.opening.arrival).toBe("Emma ser på dig.");
      expect(saved?.later).toEqual([]);
    });
    // The preview lists the two.
    await view.click("Förhandsvisa öppningen");
    expect(
      Array.from(view.host.querySelectorAll("dialog[open] li"), (li) => li.textContent),
    ).toEqual(["Ge", "Behåll"]);
    await view.click("Tillbaka och skriv");
    // And so does the adventure that is made.
    await view.click("Nästa");
    await view.click("Granska och skapa äventyr");
    const approve = Array.from(view.host.querySelectorAll("button")).find(
      (button) => button.textContent === "Godkänn och skapa",
    )!;
    await act(async () => approve.click());
    await view.until(() => expect(view.host.textContent).toContain("Äventyret är sparat"));
    const [campaign] = await repo.listCampaigns();
    const labels = campaign!.scenes[0]!.encounter!.definition.interactions.map((i) => i.label);
    expect(labels).toEqual(expect.arrayContaining(["Ge", "Behåll"]));
    expect(labels).not.toContain("Fråga");
    expect(campaign!.scenes).toHaveLength(1);
  } finally {
    confirm.mockRestore();
    await view.cleanup();
  }
});

it("removes an action from the plan too, and does not ask about one with nothing but a name", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "interview-remove-choice-plan");
  const interview = newGuideInterview("sv");
  const bare = { ...newGuideChoice(), label: "Ropa", outcome: "" };
  const full = { ...newGuideChoice(), label: "Ge", outcome: "Emma tar emot." };
  await repo.saveGuideInterview(
    {
      ...interview,
      premise: "Halsbandet",
      opening: { ...interview.opening, arrival: "Emma ser på dig.", place: { name: "Baren" } },
      choices: [full, bare],
      subject: "opening",
      question: "action",
    },
    undefined,
  );
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  const view = mountGuide(repo);
  try {
    await view.open();
    await view.click("Spelarens sida", ".guide-mobile-tabs");
    const planButtons = () =>
      Array.from(view.host.querySelectorAll<HTMLButtonElement>(".guide-plan button")).filter(
        (b) => b.textContent === "Ta bort handlingen",
      );
    if (!planButtons().length) await view.reveal("Spelarens val");
    expect(planButtons()).toHaveLength(2);
    // The one with only a name goes at once.
    await act(async () => planButtons()[1]!.click());
    expect(confirm).not.toHaveBeenCalled();
    expect(planButtons()).toHaveLength(1);
    // The one with an outcome is asked about, by name.
    await act(async () => planButtons()[0]!.click());
    expect(confirm).toHaveBeenCalledWith("Ta bort ”Ge” och dess följd?");
    expect(planButtons()).toHaveLength(0);
    await view.until(async () => expect((await repo.loadGuideInterview())?.choices).toEqual([]));
    // Saying no leaves it as it was.
  } finally {
    confirm.mockRestore();
    await view.cleanup();
  }
});

it("keeps an action when the author says no, and leaves the scenes and the other actions as they were", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "interview-remove-choice-no");
  await threeActions(repo);
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const view = mountGuide(repo);
  try {
    await view.open();
    await view.click("Fråga", ".guide-question [role=group]");
    await view.click("Ta bort handlingen", ".guide-question");
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(labelsInButtons(view.host)).toEqual(["Ge", "Fråga", "Behåll"]);
    expect((await repo.loadGuideInterview())?.choices.map((c) => c.label)).toEqual([
      "Ge",
      "Fråga",
      "Behåll",
    ]);
  } finally {
    confirm.mockRestore();
    await view.cleanup();
  }
});

it("an outcome can lead to a new scene, written where the plan shows it, and the playtest goes there after the outcome", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "interview-new-scene");
  const view = mountGuide(repo);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
  try {
    await view.open();
    await view.fill("Din idé", "En natt på värdshuset.");
    await view.click("Nästa");
    await view.click("Gör öppningen spelbar");
    await view.fill("Spelarens roll", "Sam", ".guide-question");
    await view.click("Nästa");
    await view.fill("Platsens namn", "Värdshuset", ".guide-question");
    await view.click("Nästa");
    await view.fill("Ankomst", "Emma torkar ett glas.");
    await view.click("Nästa");
    await view.fill("Handling", "Prata med Emma", ".guide-question");
    await view.click("Nästa");
    await view.fill("Följd", "Emma viskar om källaren.", ".guide-question");
    // The default is that it stays here, and no scene is made.
    const leads = () =>
      view.field("Leder det här till en ny scen?", ".guide-question") as HTMLSelectElement;
    expect(leads().value).toBe("");
    expect(leads().selectedOptions[0]?.text).toBe("Stannar här");
    expect(view.host.querySelector(".guide-next-scene .guide-muted")).toBeNull();
    // A new scene asks for its place and first impression at once, and says both are needed.
    await view.fill("Leder det här till en ny scen?", "__new-scene__", ".guide-question");
    const help = () => view.host.querySelector(".guide-next-scene .guide-muted")?.textContent ?? "";
    expect(help()).toContain("både plats och första intryck");
    const scene = ".guide-next-scene";
    await view.fill("Platsens namn", "Källaren", scene);
    expect(help()).toContain("både plats och första intryck");
    await view.fill("Första intrycket", "Det luktar fuktigt och kallt.", scene);
    expect(help()).toBe("");
    const saved = await vi.waitFor(async () => {
      const s = await repo.loadGuideInterview();
      expect(s?.later).toHaveLength(1);
      expect(s?.choices[0]?.targetSceneId).toBe(s?.later[0]?.id);
      return s!;
    });
    expect(saved.later[0]!.place.name).toBe("Källaren");
    expect(saved.later[0]!.arrival).toBe("Det luktar fuktigt och kallt.");
    // The plan shows the same: "Go to a later scene" has the new scene selected.
    await view.click("Spelarens sida", ".guide-mobile-tabs");
    const overview = view.host.querySelector<HTMLDetailsElement>(".guide-overview");
    if (overview && !overview.open)
      await act(async () => overview.querySelector("summary")!.click());
    const planSelect = view.field("Gå till en senare scen", ".guide-plan") as HTMLSelectElement;
    expect(planSelect.value).toBe(saved.later[0]!.id);
    await view.click("Frågan", ".guide-mobile-tabs");
    // Back to "stays here" and to the scene again: the same field, the same scene.
    await view.fill("Leder det här till en ny scen?", "", ".guide-question");
    expect((await repo.loadGuideInterview())?.choices[0]?.targetSceneId).toBe("");
    await view.fill("Leder det här till en ny scen?", saved.later[0]!.id, ".guide-question");
    expect(leads().value).toBe(saved.later[0]!.id);
    // Make the adventure and play: after the outcome the player is taken to the new scene.
    await view.click("Nästa");
    await view.click("Granska och skapa äventyr");
    const approve = Array.from(view.host.querySelectorAll("button")).find(
      (button) => button.textContent === "Godkänn och skapa",
    )!;
    await act(async () => approve.click());
    await view.until(() => expect(view.host.textContent).toContain("Äventyret är sparat"));
    const [campaign] = await repo.listCampaigns();
    expect(campaign?.scenes).toHaveLength(2);
    expect(campaign?.sceneLinks).toHaveLength(1);
    expect(campaign?.sceneLinks[0]?.toSceneId).toBe(campaign?.scenes[1]?.id);
    await view.click("Provspela från början");
    await view.until(() => expect(view.onStart).toHaveBeenCalled());
    const session = view.onStart.mock.calls.at(-1)![0];
    const engine = new StateEngine(session, new EventLog());
    const game = session.encounter!;
    expect(adventureOptions(engine.getSession())).toEqual([]);
    engine.executeEncounterAction({
      id: "talk",
      expectedRevision: game.state.revision,
      expectedSceneId: game.definition.id,
      action: { kind: "interaction", interactionId: game.definition.interactions[0]!.id },
    });
    const [way] = adventureOptions(engine.getSession());
    expect(way).toBeDefined();
    engine.transitionAdventure({
      id: "go",
      linkId: way!.id,
      expectedStateVersion: engine.getSession().stateVersion,
    });
    const arrived = engine.getSession();
    expect(arrived.sceneId).toBe(campaign?.scenes[1]?.id);
    expect(arrived.encounter!.definition.description).toContain("Det luktar fuktigt och kallt.");
  } finally {
    await view.cleanup();
  }
});

/** Gets to step 4, the first impression, in Swedish, with no model. */
async function toArrivalStep(view: ReturnType<typeof mountGuide>) {
  await view.open();
  await view.fill("Din idé", "En natt på värdshuset.");
  await view.click("Nästa");
  await view.click("Gör öppningen spelbar");
  await view.fill("Spelarens roll", "Sam", ".guide-question");
  await view.click("Nästa");
  await view.fill("Platsens namn", "Värdshuset", ".guide-question");
  await view.click("Nästa");
}
const companion = (host: HTMLElement) => ({
  /** The question, asked in her bubble: it is also the heading of the step. */
  title: host.querySelector(".guide-companion .guide-companion__question")?.textContent,
  /** What she adds under it, if anything. */
  text: host.querySelector(".guide-companion .guide-companion__nudge")?.textContent,
  note: host.querySelector(".guide-companion .companion__note .guide-companion__nudge")
    ?.textContent,
  noteTitle: host.querySelector(".guide-companion .companion__note .guide-companion__question")
    ?.textContent,
  state: host.querySelector(".guide-companion")?.getAttribute("data-state"),
  picture: host.querySelector<HTMLImageElement>(".guide-companion img.companion__figure"),
});
const clearAssistant = () =>
  ["explore.mascot", "explore.mascot-intro-seen", "explore.mascot-less-help"].forEach((key) =>
    localStorage.removeItem(key),
  );

describe("the assistant in the guide", () => {
  it("follows the chosen action in the outcome step, not the first one with text", async () => {
    clearAssistant();
    localStorage.setItem("explore.mascot-intro-seen", "1");
    const repo = new IndexedDBRepository(new IDBFactory(), "guide-companion-outcome");
    const interview = newGuideInterview("sv");
    const choice = (label: string, outcome: string) => ({ ...newGuideChoice(), label, outcome });
    await repo.saveGuideInterview(
      {
        ...interview,
        premise: "Halsbandet",
        role: { name: "Sam", note: "" },
        opening: { ...interview.opening, arrival: "Emma ser på dig.", place: { name: "Baren" } },
        choices: [choice("Ge", "Emma tar emot."), choice("Fråga", "")],
        subject: "opening",
        question: "outcome",
      },
      undefined,
    );
    const view = mountGuide(repo);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    try {
      await view.open();
      // The first action has its outcome; the one worked on is the second, which has none.
      expect(companion(view.host).state).toBe("fresh");
      await view.click("Ge");
      expect(companion(view.host).state).toBe("written-preview");
      await view.click("Fråga");
      expect(companion(view.host).state).toBe("fresh");
      // Written, previewed and back: it can go on, for this action.
      await view.fill("Följd", "Emma tvekar.", ".guide-question");
      expect(companion(view.host).state).toBe("written-preview");
      await view.click("Förhandsvisa öppningen");
      await view.click("Tillbaka och skriv");
      expect(companion(view.host).state).toBe("previewed");
      // The other action has not been previewed.
      await view.click("Ge");
      expect(companion(view.host).state).toBe("written-preview");
    } finally {
      await view.cleanup();
      clearAssistant();
    }
  });

  it("changes line in step 4: write, preview, come back, change", async () => {
    clearAssistant();
    localStorage.setItem("explore.mascot-intro-seen", "1");
    const view = mountGuide(new IndexedDBRepository(new IDBFactory(), "guide-companion-flow"));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    try {
      await toArrivalStep(view);
      // Nothing written: a question, with the author's own place in it. Two sentences at most.
      expect(companion(view.host).state).toBe("fresh");
      // She asks the question of the step in her bubble, and has nothing to add yet. No big heading.
      expect(companion(view.host).title).toBe("Vad ser och hör spelaren när hen kommer in?");
      expect(companion(view.host).text).toBeUndefined();
      expect(view.host.querySelectorAll(".guide-question h2")).toHaveLength(1);
      expect(view.host.querySelector(".guide-question > h2")).toBeNull();
      expect(companion(view.host).picture?.getAttribute("src")).toBe(
        "/mascots/kaamilla-thinking.png",
      );
      expect(companion(view.host).picture?.alt).toBe("Kaamilla, tänker");
      // Written: points to the preview.
      await view.fill("Ankomst", "Regn på taket. Sam skakar av sig paraplyet.");
      expect(companion(view.host).state).toBe("written-preview");
      expect(companion(view.host).text).toContain("Tryck Förhandsvisa öppningen");
      // Previewed and back: glad, and says it can go on.
      await view.click("Förhandsvisa öppningen");
      await view.click("Tillbaka och skriv");
      expect(companion(view.host).state).toBe("previewed");
      expect(companion(view.host).text).toContain("Nästa steg dig vidare");
      expect(companion(view.host).picture?.getAttribute("src")).toBe("/mascots/kaamilla-laugh.png");
      expect(companion(view.host).picture?.alt).toBe("Kaamilla, är glad");
      // Changed after the preview: back to pointing to it, and she does not nag about Next.
      await view.fill("Ankomst", "Regn på taket. Sam skakar av sig paraplyet. En lampa flimrar.");
      expect(companion(view.host).state).toBe("written-preview");
      expect(companion(view.host).text).not.toContain("Nästa steg dig vidare");
      expect(companion(view.host).picture?.getAttribute("src")).toBe(
        "/mascots/kaamilla-thinking.png",
      );
    } finally {
      await view.cleanup();
      clearAssistant();
    }
  });

  it("uses the author's own names and speaks the language of the interface", async () => {
    clearAssistant();
    localStorage.setItem("explore.mascot-intro-seen", "1");
    const view = mountGuide(
      new IndexedDBRepository(new IDBFactory(), "guide-companion-names"),
      "en",
    );
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    try {
      await view.open();
      expect(companion(view.host).title).toBe(
        "What do you already know about the game you want to create?",
      );
      expect(companion(view.host).text).toBeUndefined();
      await view.fill("Your idea", "A night at the inn.");
      expect(companion(view.host).text).toBe(
        "Nice! Press Next step when you are happy. You can always come back here.",
      );
      await view.click("Next");
      await view.click("Make the opening playable");
      expect(companion(view.host).title).toBe("Who would you like the player to be?");
      expect(companion(view.host).text).toBeUndefined();
      await view.fill("Player role", "Sam", ".guide-question");
      expect(companion(view.host).text).toContain("Sam sounds like someone worth following");
    } finally {
      await view.cleanup();
      clearAssistant();
    }
  });

  it("with None shows the same line as a calm box and no picture", async () => {
    clearAssistant();
    localStorage.setItem("explore.mascot", "none");
    const view = mountGuide(new IndexedDBRepository(new IDBFactory(), "guide-companion-none"));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    try {
      await toArrivalStep(view);
      expect(companion(view.host).picture).toBeNull();
      expect(companion(view.host).noteTitle).toBe("Vad ser och hör spelaren när hen kommer in?");
      expect(companion(view.host).note).toBeUndefined();
      await view.fill("Ankomst", "Regn på taket.");
      expect(companion(view.host).note).toContain("Tryck Förhandsvisa öppningen");
    } finally {
      await view.cleanup();
      clearAssistant();
    }
  });

  it("with Show less help there is no assistant and no box for her", async () => {
    clearAssistant();
    localStorage.setItem("explore.mascot-less-help", "1");
    const view = mountGuide(new IndexedDBRepository(new IDBFactory(), "guide-companion-less"));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    try {
      await toArrivalStep(view);
      expect(view.host.querySelector(".guide-companion")).toBeNull();
      // The question, its hint and the field are all still there.
      // The question is the heading, as it always was.
      expect(view.host.querySelector(".guide-question > h2")?.textContent).toBe(
        "Vad ser och hör spelaren när hen kommer in?",
      );
      expect(view.field("Ankomst")).toBeTruthy();
    } finally {
      await view.cleanup();
      clearAssistant();
    }
  });

  it("shows the introduction once, to someone who never changed the setting", async () => {
    clearAssistant();
    const repo = new IndexedDBRepository(new IDBFactory(), "guide-companion-intro");
    const first = mountGuide(repo);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    try {
      await first.open();
      expect(first.host.textContent).toContain("Det här är Kaamilla, din assistent.");
      // It stands under the question, which stays: the box is the same size with it.
      expect(companion(first.host).title).toBeTruthy();
      await first.click("Okej", ".guide-companion");
      expect(first.host.textContent).not.toContain("Det här är Kaamilla, din assistent.");
    } finally {
      await first.cleanup();
    }
    const again = mountGuide(repo);
    try {
      await again.open();
      expect(again.host.textContent).not.toContain("Det här är Kaamilla, din assistent.");
    } finally {
      await again.cleanup();
      clearAssistant();
    }
  });

  it("is quiet while the author writes, in the same place and with the same box, and has no live region", async () => {
    clearAssistant();
    localStorage.setItem("explore.mascot-intro-seen", "1");
    const view = mountGuide(new IndexedDBRepository(new IDBFactory(), "guide-companion-quiet"));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    try {
      await toArrivalStep(view);
      const box = view.host.querySelector(".guide-companion")!;
      const parent = box.parentElement;
      const before = Array.from(parent!.children);
      await view.fill("Ankomst", "Regn på taket.");
      // The same box, the same place among the same neighbours: only the words and the picture change.
      expect(view.host.querySelector(".guide-companion")).toBe(box);
      expect(Array.from(parent!.children)).toEqual(before);
      expect(parent!.firstElementChild).toBe(box);
      expect(view.host.querySelector(".guide-companion--quiet, .companion--quiet")).toBeTruthy();
      expect(view.host.querySelector(".guide-companion [aria-live]")).toBeNull();
      expect(
        view.host.querySelector(
          '.guide-companion [role="status"], .guide-companion [role="alert"]',
        ),
      ).toBeNull();
    } finally {
      await view.cleanup();
      clearAssistant();
    }
  });
});

it("uses AI only on request, applies synopsis answers one by one, and plays the opening", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "guide-synopsis");
  const draft = newGuideInterview();
  draft.premise =
    "Budcyklisten Sam kommer till stationen. En väska står vid bänken. Sam öppnar väskan och hittar ett brev.";
  draft.secrets = "Text som aldrig skickas till Assistenten";
  await repo.saveGuideInterview(draft, undefined);
  const chat = mockGuideModel(() =>
    ollamaAnswer({
      role: "Sam",
      place: "Stationen",
      arrival: "En väska står ensam vid bänken.",
      action: "Öppna väskan",
      outcome: "I väskan ligger ett brev.",
    }),
  );
  const view = mountGuide(repo, "sv", true);
  try {
    await view.open();
    await view.click("Tolka synopsis med AI");
    expect(chat).not.toHaveBeenCalled();
    await view.click("Tolka synopsis");
    await view.until(() => expect(view.host.textContent).toContain("I väskan ligger ett brev."));
    const request = JSON.parse(chat.mock.calls[0]?.[0]?.body as string);
    expect(request.model).toBe("guide:latest");
    expect(request.format).toBe("json");
    expect(JSON.parse(request.messages[1].content)).toEqual({ synopsis: draft.premise });
    expect(await repo.loadGuideInterview()).toEqual(draft);
    const cards = Array.from(view.host.querySelectorAll(".guide-assistant-suggestion"));
    const apply = (index: number) => cards[index]!.querySelector("button")!;
    expect(apply(4).disabled).toBe(true);
    await act(async () => apply(0).click());
    await act(async () => {
      await vi.waitFor(async () => {
        const saved = await repo.loadGuideInterview();
        expect(saved?.role.name).toBe("Sam");
        expect(saved?.opening.place.name).toBe("");
      });
    });
    for (const index of [1, 2, 3, 4]) {
      expect(apply(index).disabled).toBe(false);
      await act(async () => apply(index).click());
    }
    await act(async () => {
      await vi.waitFor(async () => {
        const saved = await repo.loadGuideInterview();
        expect(saved?.choices[0]?.outcome).toBe("I väskan ligger ett brev.");
        expect(saved?.premise).toBe(draft.premise);
      });
    });
    await view.click("Nästa");
    await view.click("Granska och skapa äventyr");
    await view.click("Godkänn och skapa");
    await view.until(() => expect(view.host.textContent).toContain("Äventyret är sparat"));
    await view.click("Provspela från början");
    await view.until(() => expect(view.onStart).toHaveBeenCalledTimes(1));
    const [session] = view.onStart.mock.calls[0]!;
    const engine = new StateEngine(session, new EventLog());
    const game = session.encounter!;
    engine.executeEncounterAction({
      id: "ai-opening-choice",
      expectedRevision: game.state.revision,
      expectedSceneId: game.definition.id,
      action: { kind: "interaction", interactionId: game.definition.interactions[0]!.id },
    });
    expect(engine.getSession().encounter?.history[0]?.events).toContainEqual(
      expect.objectContaining({ kind: "interaction", text: "I väskan ligger ett brev." }),
    );
    expect(chat).toHaveBeenCalledTimes(1);
  } finally {
    await view.cleanup();
    localStorage.removeItem("sandboxai-preferred-model");
    vi.unstubAllGlobals();
  }
});

it("allows a local model to finish a guide answer after 30 seconds", async () => {
  vi.useFakeTimers();
  try {
    const reply = "Ask about the keepsake.";
    const result = discussGuideQuestion(
      {
        async *streamCompletion() {
          await new Promise((resolve) => setTimeout(resolve, 35_000));
          yield { type: "text_delta", text: JSON.stringify({ reply }) };
          yield { type: "done", finishReason: "stop" };
        },
      },
      newGuideInterview(),
      "action",
      "What could the player try here?",
      undefined,
      "Suggest dialogue.",
      [],
      new AbortController().signal,
    );
    const check = expect(result).resolves.toEqual({ status: "ok", value: { reply } });
    await vi.advanceTimersByTimeAsync(35_000);
    await check;
  } finally {
    vi.useRealTimers();
  }
});

it("reports a guide timeout only after the model request reaches its deadline", async () => {
  vi.useFakeTimers();
  try {
    let signal: AbortSignal | undefined;
    const result = discussGuideQuestion(
      {
        async *streamCompletion(request) {
          signal = request.signal;
          await new Promise<never>((_, reject) => {
            signal?.addEventListener("abort", () => reject(new Error("Aborted")), { once: true });
          });
        },
      },
      newGuideInterview(),
      "action",
      "What could the player try here?",
      undefined,
      "Suggest dialogue.",
      [],
      new AbortController().signal,
    );
    await vi.advanceTimersByTimeAsync(119_999);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toEqual({ status: "failed", reason: "timeout" });
    expect(signal?.aborted).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});

it.each([true, false])(
  "allows editing long dialogue before applying an action (structured suggestion: %s)",
  async (withSuggestion) => {
    const repo = new IndexedDBRepository(new IDBFactory(), "guide-dialogue");
    const draft = newGuideInterview();
    draft.premise = "Two musicians meet at a station.";
    draft.question = "action";
    draft.subject = "opening";
    await repo.saveGuideInterview(draft, undefined);
    const dialogue = "The musician pauses. ".repeat(52).trim();
    const longAction = "Tell the musician about the journey. ".repeat(5).trim();
    const chat = mockGuideModel(() =>
      ollamaAnswer({ reply: dialogue, suggestion: withSuggestion ? longAction : undefined }),
    );
    const view = mountGuide(repo, "en", true);
    try {
      await view.open();
      await view.click("Talk it through with the Assistant");
      await view.fill("Question or idea to discuss", "Suggest dialogue for the meeting.");
      await view.click("Send to Assistant");
      await view.until(() => expect(view.host.textContent).toContain(dialogue));
      expect(JSON.parse(chat.mock.calls[0]?.[0]?.body as string).format).toBe("json");
      if (!withSuggestion) await view.click("Edit the reply as an answer");
      expect(view.field("Edit suggestion for Action").value).toBe(
        withSuggestion ? longAction : dialogue,
      );
      const use = view.host.querySelector<HTMLButtonElement>(".guide-assistant-suggestion button")!;
      expect(use.disabled).toBe(true);
      expect((await repo.loadGuideInterview())?.choices).toEqual(draft.choices);
      await view.fill("Edit suggestion for Action", "Ask Emma about the letter.");
      await view.click("Use as answer");
      expect(view.field("Action", ".guide-answer").value).toBe("Ask Emma about the letter.");
    } finally {
      await view.cleanup();
      localStorage.removeItem("sandboxai-preferred-model");
      vi.unstubAllGlobals();
    }
  },
);

it("reports truncated Ollama JSON as incomplete and lets the author resend the same question", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "guide-truncated-reply");
  const draft = newGuideInterview("en");
  draft.question = "action";
  draft.subject = "opening";
  await repo.saveGuideInterview(draft, undefined);
  const chat = mockGuideModel(() =>
    ollamaAnswer(
      { reply: "Emma is holding a letter.", suggestion: "Ask Emma about the letter." },
      "length",
    ),
  );
  chat
    .mockImplementationOnce(() => ollamaAnswer('{"reply":"Emma', "length"))
    .mockImplementationOnce(() => ollamaAnswer({ reply: 42 }, "length"));

  const view = mountGuide(repo, "en", true);
  const question = "What could the player say to Emma?";
  try {
    await view.open();
    await view.click("Talk it through with the Assistant");
    await view.fill("Question or idea to discuss", question);
    await view.click("Send to Assistant");
    await view.until(() =>
      expect(view.host.textContent).toContain("The AI service did not send a complete answer."),
    );
    expect(view.field("Question or idea to discuss").value).toBe(question);

    await view.click("Send to Assistant");
    await view.until(() =>
      expect(view.host.textContent).toContain(
        "The model replied, but the guide could not read its answer.",
      ),
    );
    expect(view.field("Question or idea to discuss").value).toBe(question);

    await view.click("Send to Assistant");
    await view.until(() => expect(view.host.textContent).toContain("Emma is holding a letter."));
    await view.click("Use as answer");
    expect(view.field("Action", ".guide-answer").value).toBe("Ask Emma about the letter.");
    const sentQuestions = chat.mock.calls.map(([init]) => {
      const body = JSON.parse(init?.body as string);
      return JSON.parse(body.messages[1].content).message;
    });
    expect(sentQuestions).toEqual([question, question, question]);
  } finally {
    await view.cleanup();
    localStorage.removeItem("sandboxai-preferred-model");
    vi.unstubAllGlobals();
  }
});

it("keeps discussion separate, recovers from invalid AI output, and cancels on leaving a question", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "guide-discussion");
  const draft = newGuideInterview();
  draft.premise = "Ett tåg står still på en bro.";
  draft.question = "direction";
  draft.subject = "direction";
  await repo.saveGuideInterview(draft, undefined);
  let inFlight: AbortSignal | null | undefined;
  const chat = mockGuideModel(() => ollamaAnswer({}));
  chat
    .mockImplementationOnce(() => new Response(JSON.stringify({ error: "Model stopped" })))
    .mockImplementationOnce(() => new Response(null, { status: 500 }))
    .mockImplementationOnce(() => ollamaAnswer("Fel format"))
    .mockImplementationOnce(() =>
      ollamaAnswer({
        reply: "Bygg spänningen kring instängdheten.",
        suggestion: "Samarbeta under tidspress.",
      }),
    )
    .mockImplementationOnce(() =>
      ollamaAnswer({
        reply: "Nyfikenhet passar också.",
        suggestion: "Undersök varför tåget stannade.",
      }),
    )
    .mockImplementationOnce((init) => {
      inFlight = init?.signal;
      return new Promise((_, reject) => {
        inFlight?.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      });
    });
  const view = mountGuide(repo, "sv", true);
  try {
    await view.open();
    await view.click("Bolla med Assistenten");
    await view.fill("Fråga eller idé att bolla", "Kan vi göra det spännande?");
    for (const failure of [
      "AI-anslutningen rapporterade ett fel.",
      "Anropet till AI-tjänsten misslyckades.",
      "Modellen svarade, men guiden kunde inte läsa svaret.",
    ]) {
      await view.click("Skicka till Assistenten");
      await view.until(() => expect(view.host.textContent).toContain(failure));
      expect(view.field("Fråga eller idé att bolla").value).toBe("Kan vi göra det spännande?");
    }
    expect((await repo.loadGuideInterview())?.intention).toBe("");
    await view.click("Skicka till Assistenten");
    await view.until(() => expect(view.host.textContent).toContain("Samarbeta under tidspress."));
    expect(view.field("Vad spelaren ska uppleva", ".guide-question").value).toBe("");
    await view.fill("Vad spelaren ska uppleva", "Jag tänker mig nyfikenhet.", ".guide-question");
    const useSuggestion = view.host.querySelector<HTMLButtonElement>(
      ".guide-assistant-suggestion button",
    )!;
    expect(useSuggestion.disabled).toBe(true);
    await view.fill("Fråga eller idé att bolla", "Kan vi göra det mindre stressigt?");
    await view.click("Skicka till Assistenten");
    await view.until(() =>
      expect(view.host.textContent).toContain("Undersök varför tåget stannade."),
    );
    const body = JSON.parse(chat.mock.calls[4]?.[0]?.body as string);
    expect(JSON.parse(body.messages[1].content).history).toEqual([
      {
        message: "Kan vi göra det spännande?",
        reply: "Bygg spänningen kring instängdheten.",
        suggestion: "Samarbeta under tidspress.",
      },
    ]);
    await view.click("Använd som svar");
    await view.until(() =>
      expect(view.field("Vad spelaren ska uppleva", ".guide-question").value).toBe(
        "Undersök varför tåget stannade.",
      ),
    );
    await view.click("Skicka till Assistenten");
    await view.until(() => expect(inFlight).toBeDefined());
    await view.click("Nästa");
    expect(inFlight?.aborted).toBe(true);
    await act(async () => {
      await vi.waitFor(async () => {
        const saved = await repo.loadGuideInterview();
        expect(saved?.question).toBeNull();
        expect(saved?.intention).toBe("Undersök varför tåget stannade.");
      });
    });
  } finally {
    await view.cleanup();
    localStorage.removeItem("sandboxai-preferred-model");
    vi.unstubAllGlobals();
  }
});

it("previews and saves a mapped opening with a person, group, item and a linked second scene", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "interview-map");
  const realm = newRealmTemplate({
    name: "Stenstaden",
    note: "",
    source: "player",
    worldMap: {
      routes: [],
      nodes: [
        {
          id: "square",
          name: "Torget",
          kind: "Landmark",
          x: 15,
          y: 20,
          description: "",
          population: "",
          characterIds: [],
          intro: "En port står på glänt.",
        },
        {
          id: "house",
          name: "Huset",
          kind: "Landmark",
          x: 45,
          y: 20,
          description: "",
          population: "",
          characterIds: [],
        },
      ],
    },
  });
  await repo.saveRealm(realm);
  const view = mountGuide(repo);
  try {
    await view.open();
    await view.fill("Din idé", "En vakt ska lämna ett besked.");
    await view.reveal("Spelarroll");
    await view.reveal("Öppning");
    await view.fill("Spelarens roll", "Vakten", ".guide-plan");
    await view.fill(
      "Plats på befintlig karta",
      JSON.stringify([realm.id, "square"]),
      ".guide-plan",
    );
    await view.click("Nästa");
    await view.click("Gör öppningen spelbar");
    await view.click("Använd platsens introduktion");
    await view.click("Nästa");
    await view.fill("Handling", "Lämna beskedet");
    await view.click("Nästa");
    await view.fill("Följd", "Dörrvakten bjuder in dig.");
    await view.click("Nästa");
    await view.reveal("Senare scener");
    await view.click("Lägg till scenutkast", ".guide-plan");
    await view.fill("Scenens namn", "Huset", ".guide-plan");
    await view.fill("Vad händer?", "Beskedet når fram.", ".guide-plan");
    const later = ".guide-plan-section fieldset:has(legend)";
    await view.fill("Plats på befintlig karta", JSON.stringify([realm.id, "house"]), later);
    const destination = view.field("Gå till en senare scen", ".guide-plan") as HTMLSelectElement;
    const destinationId = destination.options[1]!.value;
    await view.fill("Gå till en senare scen", destinationId, ".guide-plan");
    await view.fill("Platsens namn", "", later);
    expect(destination.value).toBe(destinationId);
    expect(destination.selectedOptions[0]?.text).toBe("Huset");
    expect(view.host.textContent).toContain("Resmålet ”Huset” för ”Lämna beskedet” saknar plats.");
    expect(view.host.textContent).not.toContain("Granska och skapa äventyr");
    await view.click("Visa fältet i spelplanen");
    expect(document.activeElement).toBe(view.field("Platsens namn", later));
    await view.until(() =>
      expect(view.host.querySelector(".guide-columns")?.getAttribute("data-pane")).toBe("plan"),
    );
    const incomplete = await vi.waitFor(async () => {
      const saved = await repo.loadGuideInterview();
      expect(saved?.choices[0]?.targetSceneId).toBe(destinationId);
      expect(saved?.later.find(({ id }) => id === destinationId)?.place).toEqual({ name: "" });
      return saved!;
    });
    await expect(repo.approveGuideInterview(incomplete)).rejects.toThrow("saknar plats");
    expect(await repo.listCampaigns()).toEqual([]);
    expect(await repo.listObjects()).toEqual([]);
    await view.click("Ta bort kopplingen", ".guide-plan");
    expect(view.host.textContent).toContain("Granska och skapa äventyr");
    await view.fill("Plats på befintlig karta", JSON.stringify([realm.id, "house"]), later);
    await view.fill("Gå till en senare scen", destinationId, ".guide-plan");
    await view.reveal("Värld och material");
    await view.click("Lägg till person", ".guide-plan");
    await view.fill("Namn på person", "Dörrvakten", ".guide-plan");
    await view.click("Lägg till grupp", ".guide-plan");
    await view.fill("Namn på grupp", "Stadsvakten", ".guide-plan");
    await view.click("Lägg till grupp", ".guide-plan");
    const inputs = view.host.querySelectorAll<HTMLInputElement>(".guide-plan fieldset input");
    const secondGroup = Array.from(inputs).filter(
      (input) => input.parentElement?.firstElementChild?.textContent === "Namn på grupp",
    )[1]!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        secondGroup,
        "Motståndet",
      );
      secondGroup.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await view.click("Lägg till föremål", ".guide-plan");
    await view.fill("Namn på föremål", "Förseglat besked", ".guide-plan");
    await view.click("Granska och skapa äventyr");
    await view.click("Godkänn och skapa");
    await view.until(() => expect(view.host.textContent).toContain("Äventyret är sparat"));
    const [campaign] = await repo.listCampaigns();
    expect(campaign?.mapWorldId).toBe(realm.id);
    expect(campaign?.scenes.map(({ mapNodeId }) => mapNodeId)).toEqual(["square", "house"]);
    expect(campaign?.sceneLinks).toHaveLength(1);
    expect((await repo.listObjects()).map(({ name }) => name)).toEqual(["Förseglat besked"]);
    const person = (await repo.listCharacters()).find(({ name }) => name === "Dörrvakten");
    expect(person).toBeDefined();
    expect(person?.factionIds ?? []).toEqual([]);
    expect((await repo.listFactions()).map(({ name }) => name)).toEqual([
      "Motståndet",
      "Stadsvakten",
    ]);
    expect(await repo.loadRealm(realm.id)).toEqual(realm);
  } finally {
    await view.cleanup();
  }
});

it("keeps a synopsis, reused place and a deferred question across close and reopen", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "interview-resume");
  const realm = newRealmTemplate({ name: "Kusten", note: "", source: "player" });
  const place = newPlaceTemplate({
    realmId: realm.id,
    name: "Gamla kajen",
    note: "Vattnet ligger spegelblankt.",
  });
  await repo.saveRealm(realm);
  await repo.savePlace(place);
  const view = mountGuide(repo);
  try {
    await view.open();
    const premise =
      "Tilde letar efter sin syster. En uppslagen liggare på kajen kan ge henne det första spåret.";
    await view.fill("Din idé", premise);
    await view.click("Öppna översikten");
    await view.reveal("Spelarroll");
    await view.reveal("Öppning");
    await view.fill("Spelarens roll", "Tilde", ".guide-plan");
    await view.fill("Befintlig plats", place.id, ".guide-plan");
    await view.click("Frågan", ".guide-mobile-tabs");
    await view.click("Nästa");
    await view.click("Gör öppningen spelbar");
    expect(view.host.querySelector(".guide-question h2")?.textContent).toBe(
      "Vad ser och hör spelaren när hen kommer in?",
    );
    await view.fill("Ankomst i spelplanen", "En liggare ligger uppslagen.", ".guide-plan");
    await view.click("Nästa");
    expect(view.host.querySelector(".guide-question h2")?.textContent).toBe(
      "Vad skulle spelaren kunna prova här?",
    );
    await view.click("Bestäm senare");
    await view.click("Hitta en riktning");
    await view.fill("Vad spelaren ska uppleva", "Upptäcka en familjehemlighet.");
    await view.click("Stäng guiden");
    await view.until(() => expect(view.host.textContent).toContain("Öppna guiden igen"));
    await view.click("Öppna guiden igen");
    await view.until(() =>
      expect(view.host.querySelector(".guide-question h2")?.textContent).toBe(
        "Vad skulle du vilja att spelaren får uppleva?",
      ),
    );
    expect(view.host.querySelector(".guide-original")?.textContent).toBe(premise);
    expect(view.field("Befintlig plats", ".guide-plan").value).toBe(place.id);
    const skipped = view.host.querySelector<HTMLButtonElement>(
      '.guide-progress li[data-status="deferred"] button',
    )!;
    expect(skipped.textContent).toContain("Något att göra");
    await act(async () => skipped.click());
    await view.fill("Handling", "Läs liggaren");
    await view.click("Nästa");
    await view.fill("Följd", "Din syster skrev in sig i går.");
    await view.click("Nästa");
    await view.click("Granska och skapa äventyr");
    expect(view.host.querySelector(".guide-question")?.textContent).toContain(
      "Återanvänds: Gamla kajen",
    );
    await view.click("Godkänn och skapa");
    await view.until(() => expect(view.host.textContent).toContain("Äventyret är sparat"));
    const [campaign] = await repo.listCampaigns();
    expect(campaign?.scenes[0]?.placeId).toBe(place.id);
    expect(campaign?.scenes[0]?.encounter?.definition.description).toBe(
      "En liggare ligger uppslagen.",
    );
    expect(await repo.listPlaces()).toHaveLength(1);
  } finally {
    await view.cleanup();
  }
});

function reviewableInterview() {
  const draft = newGuideInterview();
  return {
    ...draft,
    premise: "En skådespelare tappar sitt manus.",
    role: { name: "Skådespelaren", note: "" },
    opening: {
      ...draft.opening,
      place: { name: "Logen" },
      arrival: "Det första manuset ligger på stolen.",
    },
    choices: [
      { ...newGuideChoice(), label: "Ta upp manuset", outcome: "Du känner igen första repliken." },
    ],
  };
}

it("stops approval of an old preview and requires reviewing the newly saved opening", async () => {
  const factory = new IDBFactory();
  const repo = new IndexedDBRepository(factory, "interview-review-conflict");
  const otherTab = new IndexedDBRepository(factory, "interview-review-conflict");
  const initial = reviewableInterview();
  await repo.saveGuideInterview(initial, undefined);
  const view = mountGuide(repo);
  try {
    await view.open();
    await view.click("Granska och skapa äventyr");
    const changed = {
      ...initial,
      revision: initial.revision + 1,
      opening: { ...initial.opening, arrival: "Det nya manuset ligger på golvet." },
    };
    await otherTab.saveGuideInterview(changed, initial);
    await view.click("Godkänn och skapa");
    await view.until(() => expect(view.host.textContent).toContain("granska den nya versionen"));
    expect(await repo.listCampaigns()).toEqual([]);
    expect(await repo.listRealms()).toEqual([]);
    expect(await repo.listPlaces()).toEqual([]);
    expect(await repo.listObjects()).toEqual([]);
    expect(await repo.loadGuideInterview()).toEqual(changed);

    await view.click("Öppna senaste utkastet");
    await view.until(() =>
      expect(view.field("Ankomst i spelplanen", ".guide-plan").value).toBe(changed.opening.arrival),
    );
    expect(view.host.textContent).not.toContain("Godkänn och skapa");
    await view.click("Granska och skapa äventyr");
    await view.click("Godkänn och skapa");
    await view.until(() => expect(view.host.textContent).toContain("Äventyret är sparat"));
    const [created] = await repo.listCampaigns();
    expect(created?.scenes[0]?.encounter?.definition.description).toBe(changed.opening.arrival);
    expect((await otherTab.approveGuideInterview(changed)).id).toBe(created?.id);
    expect(await repo.listCampaigns()).toHaveLength(1);
  } finally {
    await view.cleanup();
  }
});

it("rejects autosave from an old tab even if its local revision is higher", async () => {
  const factory = new IDBFactory();
  const repo = new IndexedDBRepository(factory, "interview-autosave-conflict");
  const otherTab = new IndexedDBRepository(factory, "interview-autosave-conflict");
  const initial = reviewableInterview();
  await repo.saveGuideInterview(initial, undefined);
  const view = mountGuide(repo);
  try {
    await view.open();
    const current = { ...initial, revision: initial.revision + 1, title: "Nyare titel" };
    await otherTab.saveGuideInterview(current, initial);
    await view.fill("Äventyrets titel", "Gammal flik", ".guide-plan");
    await view.until(() =>
      expect(view.host.textContent).toContain("Guiden har ändrats i en annan flik"),
    );
    await expect(
      repo.saveGuideInterview({ ...initial, revision: current.revision + 10 }, initial),
    ).rejects.toBeInstanceOf(GuideInterviewConflictError);
    expect(await repo.loadGuideInterview()).toEqual(current);

    const otherDraft = { ...current, id: crypto.randomUUID() };
    await otherTab.saveGuideInterview(otherDraft, current);
    await expect(repo.approveGuideInterview(current)).rejects.toBeInstanceOf(
      GuideInterviewConflictError,
    );
    expect(await repo.loadGuideInterview()).toEqual(otherDraft);
    expect(await repo.listCampaigns()).toEqual([]);
  } finally {
    await view.cleanup();
  }
});

it.each([
  ["Person", "people", "Namn på en ny person"],
  ["Plats", "place", "Namn på en ny plats"],
  ["Grupp", "factions", "Namn på en ny grupp"],
  ["Föremål", "items", "Namn på ett nytt föremål"],
  ["Värld eller karta", "mapName", "Världens namn"],
] as const)("routes a %s suggestion only to its selected field", async (part, target, field) => {
  const repo = new IndexedDBRepository(new IDBFactory(), "guide-world-target");
  const draft = newGuideInterview();
  draft.premise = "En kustby behöver hjälp.";
  draft.question = "world";
  draft.subject = "world";
  draft.world = { name: "Min karta", note: "Författarens beskrivning av världen." };
  draft.people = [{ name: "Tidigare person", note: "Befintlig persontext" }];
  await repo.saveGuideInterview(draft, undefined);
  const view = mountGuide(repo, "sv", true);
  const chat = mockGuideModel(() =>
    ollamaAnswer({ reply: "Ett kort namn passar.", suggestion: "Månvik" }),
  );
  try {
    await view.open();
    await view.click(part, ".guide-answer");
    await view.click("Bolla med Assistenten");
    await view.click("Skicka till Assistenten");
    await view.until(() => expect(view.host.textContent).toContain("Ett kort namn passar."));
    expect(view.host.querySelector(".guide-assistant-suggestion")).toBeNull();
    expect(JSON.parse(chat.mock.calls[0]?.[0]?.body as string).messages[0].content).toContain(
      "Give advice only",
    );
    expect(await repo.loadGuideInterview()).toEqual(draft);
    await view.fill("Fält som förslaget gäller", target);
    await view.click("Skicka till Assistenten");
    await view.until(() =>
      expect(view.host.querySelector(".guide-assistant-suggestion")).not.toBeNull(),
    );
    expect(view.field("Redigera förslag för " + field).value).toBe("Månvik");
    await view.click("Använd som svar");
    await view.click("Stäng guiden");
    await view.until(() => expect(view.host.textContent).toContain("Öppna guiden igen"));
    await view.click("Öppna guiden igen");
    await view.until(() => expect(view.host.querySelector(".guide-columns")).not.toBeNull());
    const saved = (await repo.loadGuideInterview())!;
    const material = { name: "Månvik", note: "" };
    const expected = { ...draft, revision: draft.revision + 1 };
    if (target === "mapName") expected.world = { ...draft.world, name: "Månvik" };
    else if (target === "place") {
      expect(saved.later[0]?.id).toBeTruthy();
      expected.later = [
        { id: saved.later[0]!.id, name: "", arrival: "", place: { name: "Månvik" } },
      ];
    } else expected[target] = [...draft[target], material];
    expect(saved).toEqual(expected);
  } finally {
    await view.cleanup();
    localStorage.removeItem("sandboxai-preferred-model");
    vi.unstubAllGlobals();
  }
});

it.each(["synopsis", "discussion"] as const)(
  "edits and discards %s proposals before saving",
  async (mode) => {
    const repo = new IndexedDBRepository(new IDBFactory(), "guide-preview-edit");
    const draft = newGuideInterview();
    draft.premise = "Min egen synopsis.";
    draft.question = mode === "synopsis" ? "idea" : "direction";
    await repo.saveGuideInterview(draft, undefined);
    const view = mountGuide(repo, "sv", true);
    mockGuideModel(() =>
      mode === "synopsis"
        ? ollamaAnswer({ direction: "Ofärdig riktning", role: "Förslag till roll" })
        : ollamaAnswer({ reply: "Här finns en riktning.", suggestion: "Ofärdig riktning" }),
    );
    const panel = mode === "synopsis" ? "Tolka synopsis med AI" : "Bolla med Assistenten";
    const ask = mode === "synopsis" ? "Tolka synopsis" : "Skicka till Assistenten";
    const preview = () => view.host.querySelectorAll(".guide-assistant-suggestion");
    try {
      await view.open();
      await view.click(panel);
      await view.click(ask);
      await view.until(() => expect(preview()).toHaveLength(mode === "synopsis" ? 2 : 1));
      await view.click(panel);
      await view.click(panel);
      expect(preview()).toHaveLength(0);
      expect(await repo.loadGuideInterview()).toEqual(draft);
      await view.click(ask);
      await view.until(() => expect(preview()).toHaveLength(mode === "synopsis" ? 2 : 1));
      const label = "Redigera förslag för Vad spelaren ska uppleva";
      await view.fill(label, "Författarens redigerade förslag.");
      if (mode === "synopsis") {
        const role = preview()[1]!.querySelectorAll("button")[1]!;
        await act(async () => role.click());
        expect(preview()).toHaveLength(1);
      } else {
        await view.click("Avvisa förslaget");
        expect(preview()).toHaveLength(0);
        await view.click(ask);
        await view.until(() => expect(preview()).toHaveLength(1));
        await view.fill(label, "Författarens redigerade förslag.");
      }
      expect(await repo.loadGuideInterview()).toEqual(draft);
      await view.click("Använd som svar");
      await act(async () => {
        await vi.waitFor(async () => {
          const saved = await repo.loadGuideInterview();
          expect(saved?.intention).toBe("Författarens redigerade förslag.");
          expect(saved?.role).toEqual(draft.role);
        });
      });
    } finally {
      await view.cleanup();
      localStorage.removeItem("sandboxai-preferred-model");
      vi.unstubAllGlobals();
    }
  },
);

it.each(["arrival", "outcome"] as const)(
  "reviews a model's %s in a saved scene and then playtests the author's text",
  async (kind) => {
    const repo = new IndexedDBRepository(new IDBFactory(), "guide-scene-model");
    const draft = newAdventureGuideDraft(lighthouseExample.plan, lighthouseExample.answers);
    await repo.createGuideDraft(draft);
    const campaign = await repo.approveGuideDraft(draft.id, draft.revision);
    const target = { campaignId: campaign.id, sceneId: campaign.startSceneId! };
    const snapshot = await repo.loadGuideSceneRevision(target);
    const field = snapshot.fields.find((entry) => entry.kind === kind)!;
    const view = mountGuide(repo, "sv", true, target);
    const chat = mockGuideModel(() => ollamaAnswer({ suggestion: "Modellens första text." }));
    const authored = "Författarens godkända text.";
    try {
      await view.open();
      await view.click("Ändra " + field.label.toLocaleLowerCase());
      await view.click("Bolla med Assistenten");
      await view.fill("Fråga eller idé att bolla", "Ge texten mer stämning.");
      await view.click("Skicka till Assistenten");
      await view.until(() =>
        expect(view.host.querySelector(".guide-assistant-suggestion")).not.toBeNull(),
      );
      const request = JSON.parse(chat.mock.calls[0]?.[0]?.body as string);
      expect(request.model).toBe("guide:latest");
      expect(JSON.parse(request.messages[1].content)).toMatchObject({
        field: field.label,
        currentText: field.current,
      });
      await view.click("Avvisa förslaget");
      expect(view.field(field.label).value).toBe(field.current);
      await view.click("Skicka till Assistenten");
      await view.until(() =>
        expect(view.host.querySelector(".guide-assistant-suggestion")).not.toBeNull(),
      );
      await view.fill("Redigera förslag för " + field.label, authored);
      expect(view.field(field.label).value).toBe(field.current);
      expect((await repo.loadGuideSceneRevision(target)).revision.changes).toEqual({});
      await view.click("Använd som svar");
      expect(view.field(field.label).value).toBe(authored);
      if (kind === "arrival") {
        await repo.saveEditedCampaign(
          {
            ...campaign,
            scenes: campaign.scenes.map((scene) =>
              scene.id !== target.sceneId || !scene.encounter
                ? scene
                : {
                    ...scene,
                    encounter: {
                      ...scene.encounter,
                      definition: {
                        ...scene.encounter.definition,
                        description: "En samtidig ändring från Studio.",
                      },
                    },
                  },
            ),
          },
          campaign,
        );
      }
      await view.click("Granska ändringar");
      await view.until(() =>
        expect(view.host.querySelector('[aria-label="Jämför ändringar"]')).not.toBeNull(),
      );
      const apply = Array.from(view.host.querySelectorAll("button")).find(
        (button) => button.textContent === "Tillämpa valda ändringar",
      )!;
      if (kind === "arrival") {
        expect(view.host.textContent).toContain("En samtidig ändring från Studio.");
        expect(apply.disabled).toBe(true);
        const guide = Array.from(view.host.querySelectorAll("label"))
          .find((label) => label.textContent?.trim() === "Använd guidens ändring")!
          .querySelector("input")!;
        await act(async () => guide.click());
      }
      expect(apply.disabled).toBe(false);
      await act(async () => apply.click());
      await view.until(() => expect(view.host.textContent).toContain("Scenen är uppdaterad"));
      await view.click("Provspela från början");
      await view.until(() => expect(view.onStart).toHaveBeenCalledTimes(1));
      const session = view.onStart.mock.calls[0]![0];
      if (kind === "arrival") expect(session.encounter?.definition.description).toBe(authored);
      else {
        const game = session.encounter!;
        const action = game.definition.interactions.find(
          (entry) => field.kind === "outcome" && entry.id === field.recordId,
        )!;
        expect(action.success.text).toBe(authored);
      }
    } finally {
      await view.cleanup();
      localStorage.removeItem("sandboxai-preferred-model");
      vi.unstubAllGlobals();
    }
  },
);

it("lists and copies a prompt without writing image suggestions to the draft", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "guide-image-plan");
  const draft = newGuideInterview();
  draft.premise = "Fyrvaktaren väntar på en båt.";
  draft.opening.place.name = "Fyren";
  draft.opening.arrival = "Ett grönt ljus glimmar i dimman.";
  draft.secrets = "Hemlig text.";
  await repo.saveGuideInterview(draft, undefined);
  const view = mountGuide(repo);
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  const clipboard = {
    writeText: vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined),
  };
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: clipboard });
  try {
    await view.open();
    await act(async () =>
      view.host.querySelector<HTMLElement>(".guide-image-plan summary")!.click(),
    );
    const prompt = view.field("Bildprompt", ".guide-image-plan");
    expect(prompt.value).toContain("16:9");
    expect(prompt.value).toContain(draft.opening.arrival);
    expect(prompt.value).not.toContain(draft.secrets);
    await view.click("Kopiera bildprompt");
    await view.until(() => expect(clipboard.writeText).toHaveBeenCalledWith(prompt.value));
    expect(await repo.loadGuideInterview()).toEqual(draft);
  } finally {
    if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
    else Reflect.deleteProperty(navigator, "clipboard");
    await view.cleanup();
  }
});

it("reopens saved image suggestions using the adventure's current library cards", async () => {
  const factory = new IDBFactory();
  const repo = new IndexedDBRepository(factory, "saved-guide-images");
  const draft = newGuideInterview();
  draft.premise = "En konsert börjar om en timme.";
  draft.role.name = "Arrangören";
  draft.opening.place.name = "Musikhuset";
  draft.opening.arrival = "Stolarna står i rader.";
  draft.choices = [{ ...newGuideChoice(), label: "Öppna salongen", outcome: "Publiken går in." }];
  draft.people = [
    { name: "Dirigenten", note: "" },
    { name: "Violinisten", note: "" },
  ];
  draft.items = [{ name: "Notstället", note: "" }];
  await repo.saveGuideInterview(draft, undefined);
  const view = mountGuide(repo);
  const watched = ["Musikhuset", "Dirigenten", "Notstället", "Violinisten"];
  function relevantSuggestions() {
    return Array.from(view.host.querySelectorAll(".guide-image-card h3"))
      .map((heading) => heading.textContent?.split(" · ").at(-1))
      .filter((name) => name && watched.includes(name));
  }
  try {
    await view.open();
    await view.click("Granska och skapa äventyr");
    await view.click("Godkänn och skapa");
    await view.until(() => expect(view.host.textContent).toContain("Äventyret är sparat"));
    await view.until(() =>
      expect(relevantSuggestions()).toEqual([
        "Musikhuset",
        "Dirigenten",
        "Violinisten",
        "Notstället",
      ]),
    );
    await view.click("Stäng guiden");
    await view.until(() => expect(view.host.textContent).toContain("Öppna guiden igen"));

    const studio = new IndexedDBRepository(factory, "saved-guide-images");
    const [campaign] = await studio.listCampaigns();
    const place = (await studio.listPlaces()).find(
      ({ id }) => id === campaign?.scenes[0]?.placeId,
    )!;
    const conductor = (await studio.listCharacters()).find(
      ({ id, name }) =>
        name === "Dirigenten" && campaign?.people.some(({ characterId }) => characterId === id),
    )!;
    const item = (await studio.listObjects()).find(({ id }) => campaign?.objectIds.includes(id))!;
    await studio.savePlace({ ...place, imageDataUrl: "musikhuset-image" });
    await studio.saveCharacter({ ...conductor, portraitDataUrl: "dirigenten-image" });
    await studio.saveObject({ ...item, imageDataUrl: "notstall-image" });
    await view.click("Öppna guiden igen");
    await view.until(() =>
      expect(view.host.querySelector(".guide-image-plan summary")).not.toBeNull(),
    );
    await act(async () =>
      view.host.querySelector<HTMLElement>(".guide-image-plan summary")!.click(),
    );
    expect(relevantSuggestions()).toEqual(["Violinisten"]);
  } finally {
    await view.cleanup();
  }
});

it("cancels and saves an offline portrait to the selected card when two people have the same name", async () => {
  const repo = new IndexedDBRepository(new IDBFactory(), "guide-portrait-import");
  const draft = newGuideInterview();
  draft.premise = "En konsert börjar om en timme.";
  draft.role.name = "Arrangören";
  draft.opening.place.name = "Musikhuset";
  draft.opening.arrival = "Stolarna står i rader.";
  draft.choices = [{ ...newGuideChoice(), label: "Öppna salongen", outcome: "Publiken går in." }];
  draft.people = [
    { name: "Dirigenten", note: "Leder ensemblen." },
    { name: "Violinisten", note: "Spelar förstastämman." },
  ];
  await repo.saveGuideInterview(draft, undefined);
  const campaign = await repo.approveGuideInterview(draft);
  const cast = await Promise.all(
    campaign.people.map(({ characterId }) => repo.loadCharacter(characterId)),
  );
  const violinist = cast.find(({ name }) => name === "Violinisten")!;
  const conductor = cast.find(({ name }) => name === "Dirigenten")!;
  await repo.saveCharacter({ ...conductor, name: violinist.name });

  const filename = "violinisten.png";
  const jpeg = "data:image/jpeg;base64,cG9ydHJhaXQ=";
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn().mockResolvedValue({ width: 16, height: 16, close: vi.fn() }),
  );
  const context = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  const dataUrl = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(jpeg);
  const view = mountGuide(repo);
  const saveImage = vi.spyOn(repo, "saveGuideImage");
  const listCharacters = vi.spyOn(repo, "listCharacters");

  function cards() {
    return Array.from(view.host.querySelectorAll<HTMLDetailsElement>(".guide-image-card")).filter(
      (card) => card.querySelector("h3")?.textContent?.includes("Porträtt · Violinisten"),
    );
  }
  function selectedCard() {
    return cards().find((card) => card.textContent?.includes("Spelar förstastämman."))!;
  }
  async function selectFile() {
    const visit = selectedCard();
    await act(async () => visit.querySelector("summary")!.click());
    const input = visit.querySelector<HTMLInputElement>("input[type=file]")!;
    Object.defineProperty(input, "files", {
      configurable: true,
      value: [new File(["fixture"], filename, { type: "image/png" })],
    });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    await view.until(() => expect(visit.querySelector("img")?.getAttribute("src")).toBe(jpeg));
    return visit;
  }

  try {
    await view.open();
    expect(cards()).toHaveLength(2);
    expect(new Set(cards().map((card) => card.querySelector("h3")?.textContent)).size).toBe(2);
    const card = await selectFile();
    await view.click("Avbryt", ".guide-image-card[open]");
    expect(card.open).toBe(false);
    expect(card.querySelector("img")).toBeNull();
    expect((await repo.loadCharacter(violinist.id)).portraitDataUrl).toBeUndefined();
    expect(cards()).toHaveLength(2);

    await selectFile();
    listCharacters.mockRejectedValueOnce(new Error("Temporary library read failure"));
    await view.click("Spara bild", ".guide-image-card[open]");
    await view.until(() =>
      expect(view.host.querySelector(".guide-image-plan [role=alert]")?.textContent).toContain(
        "Biblioteket kunde inte läsas om",
      ),
    );
    expect(view.host.textContent).toContain("Bilden sparades på Violinisten");
    expect(view.host.textContent).not.toContain("Bilden kunde inte sparas");
    expect((await repo.loadCharacter(violinist.id)).portraitDataUrl).toBe(jpeg);
    expect(saveImage).toHaveBeenCalledTimes(1);

    await view.click("Läs om biblioteket");
    await view.until(() => expect(cards()).toHaveLength(1));
    expect(saveImage).toHaveBeenCalledTimes(1);
    expect(view.host.querySelector(".guide-image-plan [role=alert]")).toBeNull();
    expect((await repo.loadCharacter(violinist.id)).portraitDataUrl).toBe(jpeg);
    expect((await repo.loadCharacter(conductor.id)).portraitDataUrl).toBeUndefined();

    await view.click("Stäng guiden");
    await view.click("Öppna guiden igen");
    await view.until(() => expect(cards()).toHaveLength(1));
    expect(cards()[0]?.textContent).toContain("Leder ensemblen.");
  } finally {
    await view.cleanup();
    listCharacters.mockRestore();
    saveImage.mockRestore();
    dataUrl.mockRestore();
    context.mockRestore();
    vi.unstubAllGlobals();
  }
});

describe("About the game", () => {
  async function seeded(name: string) {
    const repo = new IndexedDBRepository(new IDBFactory(), name);
    for (const ruleset of exampleRulesetTemplates("en")) await repo.saveRuleset(ruleset);
    for (const voice of exampleVoiceTemplates("en")) await repo.saveVoice(voice);
    return repo;
  }
  const radios = (host: HTMLElement, name: string) =>
    Array.from(host.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`));
  const checkedType = (host: HTMLElement) =>
    radios(host, "setup-type")
      .find((radio) => radio.checked)
      ?.closest("label")?.textContent;

  it("is the first screen of a new draft, with an answer to every question, and Continue works at once", async () => {
    localStorage.clear();
    const repo = await seeded("setup-first");
    const view = mountGuide(repo);
    try {
      await view.open(false);
      expect(view.host.querySelector(".guide-setup")).not.toBeNull();
      expect(view.host.querySelector(".guide-columns")).toBeNull();
      expect(view.host.querySelector(".guide-companion__question")?.textContent).toBe("Om spelet");
      // The first rule-set in the list, "No" to adult content, and the voice that goes with the type.
      const first = view.host.querySelector<HTMLInputElement>('input[name="setup-type"]')!;
      expect(first.checked).toBe(true);
      expect(radios(view.host, "setup-mature")[0]!.checked).toBe(true);
      const voice = view.field("Berättarröst") as HTMLSelectElement;
      expect(voice.value).not.toBe("");
      await view.click("Fortsätt");
      await view.until(() => expect(view.host.querySelector(".guide-columns")).not.toBeNull());
      const saved = await vi.waitFor(async () => {
        const draft = await repo.loadGuideInterview();
        expect(draft?.setupPending).toBe(false);
        return draft!;
      });
      expect(saved.rulesetId).toBe(first.value);
      expect(saved.voiceId).toBe(voice.value);
      expect(saved.contentRating).toBe("general");
      // The answers are one line in the header, and a click opens the screen again.
      const line = view.host.querySelector(".guide-setup-line button")!;
      expect(line.textContent).toContain("Berättare:");
      await view.click(line.textContent!);
      expect(view.host.querySelector(".guide-setup")).not.toBeNull();
      await view.click("Klar");
      expect(view.host.querySelector(".guide-columns")).not.toBeNull();
    } finally {
      await view.cleanup();
    }
  });

  it("lets the voice follow the type until the author has chosen one, and remembers the choice per type", async () => {
    localStorage.clear();
    const repo = await seeded("setup-voice");
    const view = mountGuide(repo);
    try {
      await view.open(false);
      const type = (name: string) =>
        radios(view.host, "setup-type").find((r) => r.closest("label")?.textContent === name)!;
      const voice = () => view.field("Berättarröst") as HTMLSelectElement;
      const voiceName = () => voice().selectedOptions[0]?.text;
      await act(async () => type("Noir").click());
      expect(checkedType(view.host)).toBe("Noir");
      expect(voiceName()).toBe("Noir");
      await act(async () => type("Horror").click());
      expect(voiceName()).toBe("Horror");
      // A voice the author chose stays when the type changes.
      await view.fill(
        "Berättarröst",
        Array.from(voice().options).find((o) => o.text === "Cozy")!.value,
      );
      await act(async () => type("Noir").click());
      expect(voiceName()).toBe("Cozy");
      await view.click("Fortsätt");
      await view.until(() => expect(view.host.querySelector(".guide-columns")).not.toBeNull());
    } finally {
      await view.cleanup();
    }
  });

  it("keeps what is written under Other … as a genre with no rule-set", async () => {
    localStorage.clear();
    const repo = await seeded("setup-other");
    const view = mountGuide(repo);
    try {
      await view.open(false);
      const other = radios(view.host, "setup-type").find(
        (r) => r.closest("label")?.textContent === "Annat …",
      )!;
      await act(async () => other.click());
      expect((view.field("Vilken sorts spel?") as HTMLInputElement).disabled).toBe(false);
      expect((view.field("Berättarröst") as HTMLSelectElement).value).toBe("");
      await view.fill("Vilken sorts spel?", "Western");
      await view.fill("Språk", "nb");
      await act(async () => radios(view.host, "setup-mature")[1]!.click());
      await view.click("Fortsätt");
      const saved = await vi.waitFor(async () => {
        const draft = await repo.loadGuideInterview();
        expect(draft?.setupPending).toBe(false);
        return draft!;
      });
      expect(saved.rulesetId).toBeUndefined();
      expect(saved.genre).toBe("Western");
      expect(saved.language).toBe("nb");
      expect(saved.contentRating).toBe("mature");
    } finally {
      await view.cleanup();
    }
  });

  it("is not shown for a draft that was started before it existed", async () => {
    localStorage.clear();
    const repo = await seeded("setup-old");
    await repo.saveGuideInterview({ ...newGuideInterview("sv"), premise: "Halsbandet" }, undefined);
    const view = mountGuide(repo);
    try {
      await view.open(false);
      expect(view.host.querySelector(".guide-setup")).toBeNull();
      expect(view.host.querySelector(".guide-setup-line")).toBeNull();
      expect(view.host.querySelector(".guide-columns")).not.toBeNull();
    } finally {
      await view.cleanup();
    }
  });

  it("starts a new draft in English when nothing is remembered, whatever the language of the app", async () => {
    localStorage.clear();
    const repo = await seeded("setup-language");
    const view = mountGuide(repo, "sv");
    try {
      await view.open(false, false);
      expect((view.field("Språk") as HTMLSelectElement).value).toBe("en");
      await view.click("Fortsätt");
      const saved = await vi.waitFor(async () => {
        const draft = await repo.loadGuideInterview();
        expect(draft?.setupPending).toBe(false);
        return draft!;
      });
      expect(saved.language).toBe("en");
      // Choosing a language does not remember it yet: that happens when the adventure is made.
      expect(localStorage.getItem("explore.guide-setup")).toBeNull();
    } finally {
      await view.cleanup();
    }
  });

  it("remembers the choices when the adventure is made, and offers them the next time", async () => {
    localStorage.clear();
    const repo = await seeded("setup-remember");
    const interview = newGuideInterview("nb");
    await repo.saveGuideInterview(
      {
        ...interview,
        setupPending: false,
        rulesetId: "example-ruleset-noir",
        voiceId: "example-voice-cozy",
        contentRating: "general" as const,
        premise: "Halsbandet",
        role: { name: "Sam", note: "" },
        opening: { ...interview.opening, arrival: "Emma ser på dig.", place: { name: "Baren" } },
        choices: [{ ...newGuideChoice(), label: "Fråga", outcome: "Emma tvekar." }],
        subject: "opening",
        question: "outcome",
      },
      undefined,
    );
    const view = mountGuide(repo, "sv");
    try {
      await view.open(true, false);
      expect(localStorage.getItem("explore.guide-setup")).toBeNull();
      await view.click("Nästa");
      await view.click("Granska och skapa äventyr");
      await view.click("Godkänn och skapa");
      await view.until(() => expect(view.host.textContent).toContain("Äventyret är sparat"));
      const [campaign] = await repo.listCampaigns();
      expect(campaign).toMatchObject({
        rulesetId: "example-ruleset-noir",
        voiceId: "example-voice-cozy",
        language: "nb",
        contentRating: "general",
      });
      const memory = JSON.parse(localStorage.getItem("explore.guide-setup")!);
      expect(memory.language).toBe("nb");
      expect(memory.rulesetId).toBe("example-ruleset-noir");
      expect(memory.voice["example-ruleset-noir"]).toBe("example-voice-cozy");
      // A new idea starts in Norwegian, from Noir with the voice chosen for it.
      await view.click("Börja med en ny idé");
      await view.until(() => expect(view.host.querySelector(".guide-setup")).not.toBeNull());
      expect((view.field("Språk") as HTMLSelectElement).value).toBe("nb");
      expect(checkedType(view.host)).toBe("Noir");
      expect((view.field("Berättarröst") as HTMLSelectElement).selectedOptions[0]?.text).toBe(
        "Cozy",
      );
    } finally {
      await view.cleanup();
    }
  });

  describe("the image style", () => {
    const styleOf = async (repo: IndexedDBRepository) =>
      vi.waitFor(async () => {
        const draft = await repo.loadGuideInterview();
        expect(draft?.setupPending).toBe(false);
        return draft!.imageStyle;
      });
    const type = (host: HTMLElement, name: string) =>
      radios(host, "setup-type").find((r) => r.closest("label")?.textContent === name)!;
    const shown = (host: HTMLElement) =>
      host.querySelector(".guide-setup__style strong")?.textContent;

    it("starts from the style that goes with the type, follows the type until one is chosen, and Continue copies it to the draft", async () => {
      localStorage.clear();
      const repo = await seeded("setup-style");
      const view = mountGuide(repo);
      try {
        await view.open(false);
        // The first rule-set is Classic fantasy: Explore's own style for it.
        expect(shown(view.host)).toBe(imageStyleById("paint-gritty-dark-fantasy")!.name);
        await act(async () => type(view.host, "Noir").click());
        expect(shown(view.host)).toBe("High-contrast graphic ink");
        await act(async () => type(view.host, "Horror").click());
        expect(shown(view.host)).toBe(imageStyleById("draw-scratchboard")!.name);
        // Other … has no style to suggest.
        await act(async () => type(view.host, "Annat …").click());
        expect(view.host.querySelector(".guide-setup__style strong")).toBeNull();
        await act(async () => type(view.host, "Noir").click());
        await view.click("Fortsätt");
        const style = await styleOf(repo);
        expect(style).toMatchObject({
          id: "noir-1",
          name: "High-contrast graphic ink",
          origin: { app: "comic", styleId: "noir-1" },
        });
        expect(style?.promptText.length).toBeGreaterThan(20);
      } finally {
        await view.cleanup();
      }
    });

    it("says why the style is the one shown: suggested for the type, or as in the last game of it", async () => {
      localStorage.clear();
      const reason = (host: HTMLElement) =>
        host.querySelector(".guide-setup__reason")?.textContent?.trim();
      const view = mountGuide(await seeded("setup-style-reason"));
      try {
        await view.open(false);
        expect(reason(view.host)).toBe("Föreslagen för Klassisk fantasy");
        await act(async () => type(view.host, "Noir").click());
        expect(reason(view.host)).toBe("Föreslagen för Noir");
        // Once the author chooses, it is no longer a suggestion.
        await view.click("Ingen särskild", ".guide-setup__group:last-of-type");
        expect(reason(view.host)).toBe("");
        // The line keeps its place: it is there, empty, and the button below does not move.
        expect(view.host.querySelector(".guide-setup__reason")).not.toBeNull();
      } finally {
        await view.cleanup();
      }
      localStorage.setItem(
        "explore.guide-setup",
        JSON.stringify({
          rulesetId: "example-ruleset-noir",
          voice: {},
          style: { "example-ruleset-noir": "draw-scratchboard", "example-ruleset-horror": "" },
          language: "sv",
        }),
      );
      const next = mountGuide(await seeded("setup-style-reason-next"));
      try {
        await next.open(false, false);
        expect(reason(next.host)).toBe("Som i ditt förra Noir-spel");
        expect(shown(next.host)).toBe(imageStyleById("draw-scratchboard")!.name);
        // No particular style was the last choice for Horror: that is also "as last time".
        await act(async () => type(next.host, "Horror").click());
        expect(reason(next.host)).toBe("Som i ditt förra Horror-spel");
        expect(next.host.querySelector(".guide-setup__style strong")).toBeNull();
        // Other … has no type, so no reason.
        await act(async () => type(next.host, "Annat …").click());
        expect(reason(next.host)).toBe("");
      } finally {
        await next.cleanup();
      }
    });

    it("keeps a style the author chose when the type changes, and None stays None", async () => {
      localStorage.clear();
      const repo = await seeded("setup-style-chosen");
      const view = mountGuide(repo);
      try {
        await view.open(false);
        await view.click("Byt stil …");
        // The groups open one at a time, and the chosen style is shown on top.
        const groups = () =>
          Array.from(
            view.host.querySelectorAll<HTMLButtonElement>(".guide-styles__group h3 button"),
          );
        expect(groups().length).toBeGreaterThanOrEqual(6);
        expect(groups().filter((b) => b.getAttribute("aria-expanded") === "true")).toHaveLength(1);
        expect(view.host.querySelector(".guide-styles__selected")).not.toBeNull();
        const photographic = groups().find((b) => b.textContent?.includes("Fotografisk"))!;
        await act(async () => photographic.click());
        expect(groups().filter((b) => b.getAttribute("aria-expanded") === "true")).toHaveLength(1);
        const choice = Array.from(
          view.host.querySelectorAll<HTMLInputElement>('input[name="setup-style"]'),
        ).find(
          (input) => input.closest("label")?.textContent === "Natural photographic rendering",
        )!;
        await act(async () => choice.click());
        expect(shown(view.host)).toBe("Natural photographic rendering");
        // The type changes, the chosen style stays.
        await act(async () => type(view.host, "Noir").click());
        expect(shown(view.host)).toBe("Natural photographic rendering");
        // Every picture can be enlarged.
        await act(async () =>
          view.host
            .querySelector<HTMLButtonElement>('button[aria-label^="Förstora exemplet"]')!
            .click(),
        );
        expect(document.querySelector("dialog img.guide-styles__large")).not.toBeNull();
      } finally {
        await view.cleanup();
      }
      const none = mountGuide(await seeded("setup-style-none"));
      try {
        await none.open(false);
        await none.click("Ingen särskild", ".guide-setup__group:last-of-type");
        await act(async () => type(none.host, "Horror").click());
        expect(none.host.querySelector(".guide-setup__style strong")).toBeNull();
        await none.click("Fortsätt");
        await none.until(() => expect(none.host.querySelector(".guide-columns")).not.toBeNull());
        expect(none.host.querySelector(".guide-setup-line")?.textContent).not.toContain("Bildstil");
      } finally {
        await none.cleanup();
      }
    });

    it("is one line in the header, and is remembered per type when the adventure is made, None too", async () => {
      localStorage.clear();
      const rememberedAfterMaking = async (
        name: string,
        imageStyle?: ReturnType<typeof copyOfImageStyle>,
      ) => {
        localStorage.clear();
        const repo = await seeded(name);
        const interview = newGuideInterview("sv");
        await repo.saveGuideInterview(
          {
            ...interview,
            setupPending: false,
            rulesetId: "example-ruleset-noir",
            contentRating: "general" as const,
            ...(imageStyle ? { imageStyle } : {}),
            premise: "Halsbandet",
            role: { name: "Sam", note: "" },
            opening: {
              ...interview.opening,
              arrival: "Emma ser på dig.",
              place: { name: "Baren" },
            },
            choices: [{ ...newGuideChoice(), label: "Fråga", outcome: "Emma tvekar." }],
            subject: "opening",
            question: "outcome",
          },
          undefined,
        );
        const view = mountGuide(repo);
        try {
          await view.open(true, false);
          if (imageStyle)
            expect(view.host.querySelector(".guide-setup-line")?.textContent).toContain(
              `Bildstil: ${imageStyle.name}`,
            );
          await view.click("Nästa");
          await view.click("Granska och skapa äventyr");
          await view.click("Godkänn och skapa");
          await view.until(() => expect(view.host.textContent).toContain("Äventyret är sparat"));
          const [campaign] = await repo.listCampaigns();
          return {
            campaign: campaign!,
            memory: JSON.parse(localStorage.getItem("explore.guide-setup")!),
          };
        } finally {
          await view.cleanup();
        }
      };
      const picked = copyOfImageStyle(imageStyleById("draw-scratchboard")!);
      const withStyle = await rememberedAfterMaking("setup-style-memory", picked);
      expect(withStyle.campaign.imageStyle).toEqual(picked);
      expect(withStyle.memory.style["example-ruleset-noir"]).toBe("draw-scratchboard");
      const without = await rememberedAfterMaking("setup-style-memory-none");
      expect(without.campaign.imageStyle).toBeUndefined();
      expect(without.memory.style["example-ruleset-noir"]).toBe("");
    });
  });
});
