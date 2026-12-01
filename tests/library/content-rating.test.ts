import { describe, expect, it } from "vitest";
import { GENERAL_CONTENT_RULE, contentRuleFor } from "../../src/library/contentRating";
import { arrivalSuggestionInput } from "../../src/library/examples/guideArrivalSuggestion";
import {
  discussGuideQuestion,
  interpretGuideSynopsis,
  suggestGuideSceneText,
} from "../../src/library/guideAssistant";
import { newGuideInterview, type GuideInterview } from "../../src/library/guideInterview";
import { suggestionMessages } from "../../src/library/textSuggestion";
import type { CompletionRequest, StreamChunk } from "../../src/llm/types";
import type { Provider } from "../../src/session/encounterAI";

/** A model that answers with nothing useful and keeps what it was told. */
function fakeModel() {
  const requests: CompletionRequest[] = [];
  const provider: Provider = {
    async *streamCompletion(request: CompletionRequest): AsyncGenerator<StreamChunk> {
      requests.push(request);
      yield { type: "text_delta", text: "{}" };
      yield { type: "done", finishReason: "stop" };
    },
  };
  const told = () => requests.map((r) => r.messages.map((m) => m.content).join("\n")).join("\n");
  return { provider, told, requests };
}
const draft = (rating?: GuideInterview["contentRating"]): GuideInterview => ({
  ...newGuideInterview("en"),
  premise: "A night at the inn.",
  ...(rating ? { contentRating: rating } : {}),
});
const signal = () => new AbortController().signal;
const calls: [
  string,
  (m: ReturnType<typeof fakeModel>, rating?: "general" | "mature") => Promise<unknown>,
][] = [
  [
    "the guide's discussion",
    (m, rating) =>
      discussGuideQuestion(
        m.provider,
        draft(rating),
        "idea",
        "Your idea?",
        undefined,
        "Hi",
        [],
        signal(),
      ),
  ],
  [
    "reading a synopsis",
    (m, rating) => interpretGuideSynopsis(m.provider, draft(rating), ["title"], signal()),
  ],
  [
    "a scene text in Storyboard",
    (m, rating) =>
      suggestGuideSceneText(
        m.provider,
        { scene: "Inn", field: "Arrival", currentText: "", message: "" },
        "en",
        signal(),
        rating,
      ),
  ],
];

describe("the instruction against adult content", () => {
  it("is there for general and for a missing rating, and gone for mature", () => {
    expect(contentRuleFor("general")).toBe(GENERAL_CONTENT_RULE);
    expect(contentRuleFor(undefined)).toBe(GENERAL_CONTENT_RULE);
    expect(contentRuleFor("mature")).toBeUndefined();
  });

  it("is in every text suggestion unless the author allowed adult content", () => {
    const base = {
      field: "the first impression",
      reader: "player" as const,
      draft: "",
      secrets: [],
      known: { people: [], items: [], places: [] },
      context: [],
      language: "en" as const,
    };
    expect(suggestionMessages(base).system).toContain(GENERAL_CONTENT_RULE);
    expect(suggestionMessages({ ...base, contentRating: "general" }).system).toContain(
      GENERAL_CONTENT_RULE,
    );
    expect(suggestionMessages({ ...base, contentRating: "mature" }).system).not.toContain(
      GENERAL_CONTENT_RULE,
    );
  });

  it("follows the guide draft into the opening suggestion", () => {
    expect(arrivalSuggestionInput(draft("mature")).contentRating).toBe("mature");
    expect(arrivalSuggestionInput(draft()).contentRating).toBeUndefined();
  });

  for (const [name, call] of calls) {
    it(`is in what the model is told for ${name}, and gone for mature`, async () => {
      for (const rating of [undefined, "general"] as const) {
        const model = fakeModel();
        await call(model, rating);
        expect(model.requests.length, name).toBeGreaterThan(0);
        expect(model.told(), `${name} ${rating}`).toContain(GENERAL_CONTENT_RULE);
      }
      const mature = fakeModel();
      await call(mature, "mature");
      expect(mature.requests.length).toBeGreaterThan(0);
      expect(mature.told()).not.toContain(GENERAL_CONTENT_RULE);
    });
  }
});
