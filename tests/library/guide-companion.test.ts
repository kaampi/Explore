import { describe, expect, it } from "vitest";
import { answerFor, companionLine } from "../../src/library/guideCompanion";
import {
  newGuideChoice,
  newGuideInterview,
  type GuideInterview,
} from "../../src/library/guideInterview";

const draft = (change: Partial<GuideInterview> = {}): GuideInterview => ({
  ...newGuideInterview("sv"),
  ...change,
});

describe("which line the assistant says in step 4, the first impression", () => {
  const base = draft({
    opening: { ...newGuideInterview("sv").opening, place: { name: "Värdshuset" } },
  });
  const written = (arrival: string) => ({ ...base, opening: { ...base.opening, arrival } });

  it("asks before anything is written, then points to the preview once there is a text", () => {
    expect(companionLine({ draft: base, question: "arrival" })).toMatchObject({
      state: "fresh",
      mood: "thinking",
    });
    expect(companionLine({ draft: written("Regn på taket."), question: "arrival" })).toMatchObject({
      state: "written-preview",
      mood: "thinking",
    });
  });

  it("is glad when the author has previewed this text and come back", () => {
    const d = written("Regn på taket.");
    expect(
      companionLine({ draft: d, question: "arrival", previewedAnswer: "Regn på taket." }),
    ).toMatchObject({ state: "previewed", mood: "cheer" });
  });

  it("goes back to pointing to the preview when the text is changed after it", () => {
    const d = written("Regn på taket och en lampa som flimrar.");
    expect(
      companionLine({ draft: d, question: "arrival", previewedAnswer: "Regn på taket." }),
    ).toMatchObject({ state: "written-preview", mood: "thinking" });
  });

  it("shrugs when the step was skipped or something failed", () => {
    expect(
      companionLine({ draft: { ...base, deferred: ["arrival"] }, question: "arrival" }),
    ).toMatchObject({ state: "skipped", mood: "shrug" });
    expect(companionLine({ draft: written("x"), question: "arrival", failed: true })).toMatchObject(
      {
        state: "failed",
        mood: "shrug",
      },
    );
    // A step that was skipped and then written is just written.
    expect(
      companionLine({ draft: { ...written("x"), deferred: ["arrival"] }, question: "arrival" })
        .state,
    ).toBe("written-preview");
  });
});

describe("the lines use the author's own names and say nothing about a step that cannot be previewed", () => {
  it("takes a person from the answers, else the player's name, and the place and the action", () => {
    const d = draft({
      role: { name: "Sam", note: "" },
      people: [{ name: "Emma", note: "" }],
      opening: { ...newGuideInterview("sv").opening, place: { name: "Baren" } },
      choices: [{ ...newGuideChoice(), label: "Ge halsbandet" }],
    });
    expect(companionLine({ draft: d, question: "arrival" }).names).toEqual({
      name: "Emma",
      hasPerson: true,
      place: "Baren",
      action: "Ge halsbandet",
    });
    const only = draft({ role: { name: "Sam", note: "" } });
    expect(companionLine({ draft: only, question: "role" }).names).toMatchObject({
      name: "Sam",
      hasPerson: false,
    });
  });

  it("a step with nothing to preview goes straight from fresh to written", () => {
    const d = draft({ role: { name: "Sam", note: "" } });
    expect(companionLine({ draft: d, question: "role" }).state).toBe("written");
    expect(companionLine({ draft: d, question: "role", previewedAnswer: "Sam" }).state).toBe(
      "written",
    );
  });

  it("reads each step's own answer", () => {
    const d = draft({
      premise: "En idé",
      intention: "Oro",
      role: { name: "Sam", note: "" },
      choices: [{ ...newGuideChoice(), label: "Ge", outcome: "Emma tar emot." }],
    });
    expect(
      ["idea", "direction", "role", "action", "outcome"].map((q) => answerFor(d, q as never)),
    ).toEqual(["En idé", "Oro", "Sam", "Ge", "Emma tar emot."]);
  });
});
