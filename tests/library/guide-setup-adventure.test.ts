import { describe, expect, it } from "vitest";
import { buildGuideAdventure } from "../../src/library/buildGuideAdventure";
import {
  guideApprovalDraft,
  newGuideChoice,
  newGuideInterview,
  type GuideInterview,
} from "../../src/library/guideInterview";

const style = { id: "noir-1", name: "Ink", group: "Graphic", promptText: "Hard ink." };
function ready(patch: Partial<GuideInterview> = {}): GuideInterview {
  const base = newGuideInterview("sv");
  return {
    ...base,
    premise: "Halsbandet",
    role: { name: "Sam", note: "" },
    opening: { ...base.opening, arrival: "Emma ser på dig.", place: { name: "Baren" } },
    choices: [{ ...newGuideChoice(), label: "Fråga", outcome: "Emma tvekar." }],
    ...patch,
  };
}
const build = (draft: GuideInterview) => {
  const approved = guideApprovalDraft(draft);
  if (!approved.ok) throw new Error(approved.message);
  return buildGuideAdventure(approved.draft).campaign;
};

describe("the answers of About the game reach the adventure", () => {
  it("writes the rule-set, the voice, the language, the rating and the style", () => {
    const campaign = build(
      ready({
        setupPending: false,
        language: "nb",
        rulesetId: "example-ruleset-noir",
        voiceId: "example-voice-noir",
        contentRating: "mature",
        imageStyle: style,
      }),
    );
    expect(campaign.rulesetId).toBe("example-ruleset-noir");
    expect(campaign.voiceId).toBe("example-voice-noir");
    expect(campaign.language).toBe("nb");
    expect(campaign.contentRating).toBe("mature");
    expect(campaign.imageStyle).toEqual(style);
    expect(campaign.genre).toBeUndefined();
  });

  it("writes a genre with no rule-set for Other …, and the rating general", () => {
    const campaign = build(
      ready({ setupPending: false, genre: "Western", contentRating: "general" }),
    );
    expect(campaign.genre).toBe("Western");
    expect(campaign.rulesetId).toBeUndefined();
    expect(campaign.voiceId).toBeUndefined();
    expect(campaign.contentRating).toBe("general");
  });

  it("sets nothing for a draft that never saw the screen", () => {
    const campaign = build(ready());
    for (const key of [
      "rulesetId",
      "voiceId",
      "genre",
      "language",
      "contentRating",
      "imageStyle",
    ]) {
      expect(key in campaign && (campaign as Record<string, unknown>)[key] !== undefined).toBe(
        false,
      );
    }
  });
});
