import { describe, expect, it } from "vitest";
import {
  CampaignTemplateSchema,
  contentRatingOf,
  newCampaignTemplate,
  parseCampaignTemplate,
} from "../../src/library/LibrarySchema";
import { GuideInterviewSchema, newGuideInterview } from "../../src/library/guideInterview";

const style = {
  id: "noir-1",
  name: "High-contrast graphic ink",
  group: "Graphic",
  promptText: "High-contrast ink, hard shadows.",
  origin: { app: "comic" as const, styleId: "noir-1" },
};

describe("About the game: the new optional fields", () => {
  it("leaves an adventure without them exactly as it was", () => {
    const before = newCampaignTemplate({ name: "Gammalt" });
    const after = parseCampaignTemplate(JSON.parse(JSON.stringify(before)));
    expect(after).toEqual(before);
    for (const key of ["genre", "language", "contentRating", "imageStyle"]) {
      expect(key in after).toBe(false);
    }
  });

  it("keeps a genre, a language, a rating and a copy of the style", () => {
    const made = newCampaignTemplate({
      name: "Noir",
      genre: "  Deckare  ",
      language: "nb",
      contentRating: "mature",
      imageStyle: style,
    });
    const again = parseCampaignTemplate(JSON.parse(JSON.stringify(made)));
    expect(again.genre).toBe("Deckare");
    expect(again.language).toBe("nb");
    expect(again.contentRating).toBe("mature");
    expect(again.imageStyle).toEqual(style);
  });

  it("takes a style with no origin, and refuses a wrong language, rating or origin", () => {
    const own = {
      id: style.id,
      name: style.name,
      group: style.group,
      promptText: style.promptText,
    };
    expect(newCampaignTemplate({ name: "A", imageStyle: own }).imageStyle).toEqual(own);
    const base = newCampaignTemplate({ name: "A" });
    expect(CampaignTemplateSchema.safeParse({ ...base, language: "de" }).success).toBe(false);
    expect(CampaignTemplateSchema.safeParse({ ...base, contentRating: "adult" }).success).toBe(
      false,
    );
    expect(
      CampaignTemplateSchema.safeParse({
        ...base,
        imageStyle: { ...style, origin: { app: "write", styleId: "x" } },
      }).success,
    ).toBe(false);
    expect(CampaignTemplateSchema.safeParse({ ...base, genre: "x".repeat(61) }).success).toBe(
      false,
    );
  });

  it("treats a missing rating as general", () => {
    expect(contentRatingOf({})).toBe("general");
    expect(contentRatingOf({ contentRating: "general" })).toBe("general");
    expect(contentRatingOf({ contentRating: "mature" })).toBe("mature");
    expect(contentRatingOf(newCampaignTemplate({ name: "Gammalt" }))).toBe("general");
  });

  it("follows the guide draft when it is saved and read again", () => {
    const fresh = newGuideInterview("en");
    expect(fresh.genre).toBeUndefined();
    expect(fresh.contentRating).toBeUndefined();
    expect(fresh.imageStyle).toBeUndefined();
    const draft = {
      ...fresh,
      genre: "Western",
      contentRating: "mature" as const,
      imageStyle: style,
    };
    const again = GuideInterviewSchema.parse(JSON.parse(JSON.stringify(draft)));
    expect(again.genre).toBe("Western");
    expect(again.contentRating).toBe("mature");
    expect(again.imageStyle).toEqual(style);
    expect(again.language).toBe("en");
  });
});
