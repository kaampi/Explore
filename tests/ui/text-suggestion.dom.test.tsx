// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { useState } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../../src/ui/i18n/LanguageProvider";
import {
  SuggestButton,
  TextSuggestion,
  useTextSuggestion,
} from "../../src/ui/components/TextSuggestion";
import { setLessHelp, setMascot } from "../../src/ui/mascot/mascot";
import {
  arrivalChange,
  arrivalSuggestionInput,
} from "../../src/library/examples/guideArrivalSuggestion";
import { newGuideInterview, type GuideInterview } from "../../src/library/guideInterview";
import type { SuggestionMessages } from "../../src/library/textSuggestion";

let root: Root, host: HTMLDivElement;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

type Ask = (messages: SuggestionMessages) => Promise<string>;

/** A field with the button, the box, and what "use" and "edit" do with the text. */
function mount(ask: Ask, startDraft = "Rain on the roof.", secrets = ["the necklace"]) {
  const log = { kept: 0, saved: [] as string[] };
  // The field autosaves, as the guide's fields do: every change reaches storage at once.
  const saved = localStorage.getItem("test-autosave");
  function Field() {
    const [draft, setDraftState] = useState(saved ?? startDraft);
    const setDraft = (text: string) => {
      setDraftState(text);
      localStorage.setItem("test-autosave", text);
      log.saved.push(text);
    };
    const controller = useTextSuggestion({
      ask,
      input: () => ({
        field: "the first impression",
        reader: "player",
        draft,
        secrets,
        known: { people: ["Emma"], items: [], places: [] },
        context: [],
        language: "en",
      }),
      onUse: setDraft,
      onKeep: () => {
        log.kept++;
      },
    });
    return (
      <div>
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} />
        <SuggestButton draft={draft} onClick={controller.start} />
        <TextSuggestion controller={controller} />
      </div>
    );
  }
  act(() => {
    root.render(
      <LanguageProvider>
        <Field />
      </LanguageProvider>,
    );
  });
  return log;
}
const button = (label: string) =>
  Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.trim() === label)!;
const field = () =>
  host.querySelector<HTMLTextAreaElement>("div > textarea:not(.text-suggestion__copy)")!;
const copy = () => host.querySelector<HTMLTextAreaElement>("textarea.text-suggestion__copy");
const box = () => host.querySelector<HTMLElement>('[role="dialog"]');
const settle = () => act(async () => await new Promise((r) => setTimeout(r, 0)));
async function type(value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
      field(),
      value,
    );
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("names the button by whether the field is empty", async () => {
  mount(async () => "x");
  expect(button("✦ Develop with AI")).toBeTruthy();
  await type("");
  expect(button("✦ Suggest an opening")).toBeTruthy();
  expect(
    Array.from(host.querySelectorAll("button")).find((b) => b.textContent === "✦ Develop with AI"),
  ).toBeUndefined();
});

it("opens the box with a suggestion and the draft below it, and promises nothing about the notes", async () => {
  mount(async () => "Rain taps the glass. Emma waves.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  expect(box()).toBeTruthy();
  expect(box()!.querySelector("blockquote")!.textContent).toBe("Rain taps the glass. Emma waves.");
  expect(box()!.querySelector(".text-suggestion__draft")!.textContent).toContain(
    "Rain on the roof.",
  );
  // The box never promises that the notes are safe.
  expect(box()!.textContent).not.toMatch(/reveals nothing|avslöjar inget/i);
  expect(box()!.textContent).toContain("Kaamilla: What about this?");
});

it("Use the suggestion puts it in the field and closes", async () => {
  mount(async () => "A new text.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  await act(async () => button("Use the suggestion").click());
  expect(field().value).toBe("A new text.");
  expect(box()).toBeNull();
});

it("Edit the suggestion opens a copy in the box and writes nothing to the field", async () => {
  const log = mount(async () => "A new text.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  const before = log.saved.length;
  await act(async () => button("Edit the suggestion").click());
  expect(box()).toBeTruthy();
  expect(copy()!.value).toBe("A new text.");
  expect(document.activeElement).toBe(copy());
  // Changing the copy leaves the field and storage as they were.
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
      copy(),
      "A new text, my way.",
    );
    copy()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(field().value).toBe("Rain on the roof.");
  expect(log.saved.length).toBe(before);
  expect(localStorage.getItem("test-autosave")).toBeNull();
  // Use the suggestion is the one thing that writes, with the copy as it was edited.
  await act(async () => button("Use the suggestion").click());
  expect(field().value).toBe("A new text, my way.");
  expect(localStorage.getItem("test-autosave")).toBe("A new text, my way.");
  expect(box()).toBeNull();
});

it("write an opening, edit the suggestion, press Escape and open the guide again: the opening is still there", async () => {
  mount(async () => "The AI's version of the opening.", "My own opening, in my words.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  await act(async () => button("Edit the suggestion").click());
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
      copy(),
      "The AI's version, with my changes.",
    );
    copy()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    box()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(box()).toBeNull();
  expect(field().value).toBe("My own opening, in my words.");
  // The guide is closed and opened again: the field is read back from what was saved.
  await act(async () => root.unmount());
  root = createRoot(host);
  mount(async () => "x", "My own opening, in my words.");
  expect(field().value).toBe("My own opening, in my words.");
  expect(localStorage.getItem("test-autosave")).toBeNull();
});

it("Keep my text while editing also leaves the field as it was", async () => {
  mount(async () => "A new text.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  await act(async () => button("Edit the suggestion").click());
  await act(async () => button("Keep my text").click());
  expect(field().value).toBe("Rain on the roof.");
  expect(box()).toBeNull();
});

it("checks the copy as it is edited, and will not use an empty copy", async () => {
  mount(async () => "Rain taps the glass.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  await act(async () => button("Edit the suggestion").click());
  const write = async (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
        copy(),
        value,
      );
      copy()!.dispatchEvent(new Event("input", { bubbles: true }));
    });
  expect(box()!.textContent).not.toContain("May reveal");
  await write("Rain taps. Emma holds the necklace.");
  expect(box()!.textContent).toContain("May reveal something from your notes: the necklace");
  await write("   ");
  expect(button("Use the suggestion").disabled).toBe(true);
});

it("Keep my text leaves the field as it was, and Escape does the same", async () => {
  const log = mount(async () => "A new text.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  await act(async () => button("Keep my text").click());
  expect(field().value).toBe("Rain on the roof.");
  expect(box()).toBeNull();
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  await act(async () => {
    box()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(field().value).toBe("Rain on the roof.");
  expect(box()).toBeNull();
  expect(log.kept).toBe(2);
});

it("moves focus into the box when it opens and back to the button when it closes", async () => {
  mount(async () => "A new text.");
  const opener = button("✦ Develop with AI");
  opener.focus();
  await act(async () => opener.click());
  await settle();
  expect(box()!.contains(document.activeElement)).toBe(true);
  await act(async () => button("Keep my text").click());
  expect(document.activeElement).toBe(opener);
});

it("a wish gives a new suggestion that carries the wish and the earlier try", async () => {
  const seen: string[] = [];
  let n = 0;
  mount(async ({ user }) => {
    seen.push(user);
    return `Try number ${++n}.`;
  });
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  await act(async () => button("more everyday").click());
  await settle();
  expect(box()!.querySelector("blockquote")!.textContent).toBe("Try number 2.");
  expect(seen[1]).toContain("Wish for this try: more everyday");
  expect(seen[1]).toContain("Try number 1.");
  expect(seen[0]).not.toContain("Wish for this try");
  await act(async () => button("Another suggestion").click());
  await settle();
  expect(box()!.querySelector("blockquote")!.textContent).toBe("Try number 3.");
});

it("warns when the suggestion gives away the notes or names someone who is not there", async () => {
  mount(async () => "Rain taps. Emma holds the necklace, and Gustav nods.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  const text = box()!.textContent!;
  expect(text).toContain("May reveal something from your notes: the necklace");
  expect(text).toContain("Mentions Gustav, who is not in the scene.");
  expect(text).not.toContain("Reveals nothing from your notes");
});

it("when the model fails, says so and leaves the author's text as it was", async () => {
  mount(async () => {
    throw new Error("offline");
  });
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  expect(box()!.textContent).toContain("No suggestion this time. Your text is unchanged.");
  expect(button("Use the suggestion").disabled).toBe(true);
  expect(field().value).toBe("Rain on the roof.");
  await act(async () => button("Keep my text").click());
  expect(field().value).toBe("Rain on the roof.");
});

it("drops an answer that arrives after the box was closed", async () => {
  let release: (text: string) => void = () => {};
  mount(
    () =>
      new Promise<string>((resolve) => {
        release = resolve;
      }),
  );
  await act(async () => button("✦ Develop with AI").click());
  expect(box()!.textContent).toContain("Thinking of something…");
  await act(async () => button("Keep my text").click());
  await act(async () => release("Too late."));
  await settle();
  expect(box()).toBeNull();
});

it("works with None and with Show less help: the same buttons, a plain heading", async () => {
  setMascot("none");
  mount(async () => "A new text.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  expect(box()!.querySelector(".companion")).toBeNull();
  expect(box()!.querySelector("h2")!.textContent).toBe("A suggestion");
  for (const label of ["Use the suggestion", "Edit the suggestion", "Keep my text"])
    expect(button(label)).toBeTruthy();
  await act(async () => button("Keep my text").click());
  setMascot("kaamilla");
  setLessHelp(true);
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  expect(box()!.querySelector("h2")).toBeTruthy();
  expect(box()!.querySelector("img")).toBeNull();
});

it("is a dialog that sits on top of the page and does not push the field aside", async () => {
  mount(async () => "A new text.");
  const before = Array.from(host.firstElementChild!.children);
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  // The field and the button are still the same elements in the same order; the box is added after them.
  const after = Array.from(host.firstElementChild!.children);
  expect(after.slice(0, before.length)).toEqual(before);
  expect(box()!.getAttribute("aria-label")).toBe("A suggestion");
  const css = readFileSync("src/ui/components/textSuggestion.css", "utf8");
  expect(css).toMatch(/\.text-suggestion\s*\{[^}]*position:\s*fixed/);
});

it("speaks Swedish", async () => {
  localStorage.setItem("sandboxai:interface-language", "sv");
  mount(async () => "En ny text.");
  await act(async () => button("✦ Utveckla med AI").click());
  await settle();
  for (const label of ["Använd förslaget", "Ändra förslaget", "Behåll min text"])
    expect(button(label)).toBeTruthy();
  expect(vi.isMockFunction(console.error)).toBe(false);
});

/** The guide's own way: a draft, and an `edit(change)` that merges, raises the revision and saves. */
function mountGuideField(ask: Ask) {
  const saves: GuideInterview[] = [];
  const base = newGuideInterview("sv");
  const first: GuideInterview = {
    ...base,
    premise: "En fyr vid havet",
    secrets: "Emma är en alv.",
    opening: {
      ...base.opening,
      name: "Värdshuset",
      arrival: "Det regnar på taket.",
      place: { name: "Aurorarummet", placeId: "place-1" },
    },
  };
  function Guide() {
    const [draft, setDraft] = useState(first);
    const edit = (change: Partial<GuideInterview>) => {
      const next = { ...draft, ...change, revision: draft.revision + 1 };
      saves.push(next);
      setDraft(next);
    };
    const suggestion = useTextSuggestion({
      ask,
      input: () => arrivalSuggestionInput(draft),
      onUse: (text) => edit(arrivalChange(draft, text)),
    });
    return (
      <div>
        <textarea
          value={draft.opening.arrival}
          onChange={(e) => edit(arrivalChange(draft, e.target.value))}
        />
        <SuggestButton draft={draft.opening.arrival} onClick={suggestion.start} />
        <TextSuggestion controller={suggestion} />
      </div>
    );
  }
  act(() => {
    root.render(
      <LanguageProvider>
        <Guide />
      </LanguageProvider>,
    );
  });
  return { saves, first };
}

it("with the guide's own draft, Use changes the opening text and keeps the place and the rest", async () => {
  const { saves, first } = mountGuideField(async () => "Regnet knackar mot rutan.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  await act(async () => button("Edit the suggestion").click());
  expect(saves).toHaveLength(0);
  await act(async () => button("Use the suggestion").click());
  expect(saves).toHaveLength(1);
  expect(saves[0]!.opening.arrival).toBe("Regnet knackar mot rutan.");
  expect(saves[0]!.opening.place).toEqual(first.opening.place);
  expect(saves[0]!.opening.id).toBe(first.opening.id);
  expect(saves[0]!.opening.name).toBe("Värdshuset");
  expect(saves[0]!.premise).toBe(first.premise);
  expect(saves[0]!.secrets).toBe(first.secrets);
});

it("with the guide's own draft, Escape after editing saves nothing", async () => {
  const { saves } = mountGuideField(async () => "Regnet knackar mot rutan.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  await act(async () => button("Edit the suggestion").click());
  await act(async () => {
    box()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(saves).toHaveLength(0);
  expect(field().value).toBe("Det regnar på taket.");
});
