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
  const log = { kept: 0 };
  function Field() {
    const [draft, setDraft] = useState(startDraft);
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
      onEdit: (text) => {
        setDraft(text);
        document.querySelector<HTMLTextAreaElement>("textarea")?.focus();
      },
      onKeep: () => {
        log.kept++;
      },
    });
    return (
      <div>
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} />
        <SuggestButton draft={draft} onClick={controller.start} />
        <TextSuggestion controller={controller} hasSecrets={secrets.length > 0} />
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
const field = () => host.querySelector<HTMLTextAreaElement>("textarea")!;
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

it("opens the box with a suggestion, the draft below it, and the notes marked safe", async () => {
  mount(async () => "Rain taps the glass. Emma waves.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  expect(box()).toBeTruthy();
  expect(box()!.querySelector("blockquote")!.textContent).toBe("Rain taps the glass. Emma waves.");
  expect(box()!.querySelector(".text-suggestion__draft")!.textContent).toContain(
    "Rain on the roof.",
  );
  expect(box()!.textContent).toContain("Reveals nothing from your notes");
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

it("Edit the suggestion puts it in the field and moves focus there", async () => {
  mount(async () => "A new text.");
  await act(async () => button("✦ Develop with AI").click());
  await settle();
  await act(async () => button("Edit the suggestion").click());
  expect(field().value).toBe("A new text.");
  expect(document.activeElement).toBe(field());
  expect(box()).toBeNull();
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
  expect(text).toContain("May reveal something from your notes: necklace");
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
