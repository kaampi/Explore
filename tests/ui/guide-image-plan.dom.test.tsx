// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { copyOfImageStyle, imageStyleById } from "../../src/library/imageStyles";
import { guideImages, savedGuideImages } from "../../src/library/guideImages";
import { newGuideInterview } from "../../src/library/guideInterview";
import {
  newCampaignTemplate,
  newCharacterTemplate,
  type CharacterTemplate,
} from "../../src/library/LibrarySchema";
import type { CharacterReference, ReferenceCard } from "../../src/library/referenceCards";
import { LanguageProvider } from "../../src/ui/i18n/LanguageProvider";
import { GuideImagePlan } from "../../src/ui/studio/GuideImagePlan";

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});
const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const host of hosts.splice(0)) host.remove();
});

const noir = copyOfImageStyle(imageStyleById("noir-1")!);
const reference: CharacterReference = {
  version: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  imageDataUrl: "data:image/png;base64,CARD",
  thumbDataUrl: "data:image/png;base64,THUMB",
  imageHash: "h",
  facts: { hair: "short auburn hair", eyes: "grey-green eyes", other: [] },
  palette: [{ role: "hair", label: "warm auburn", color: "#8a3b12" }],
  source: { kind: "local" },
};
const card = (portraitDataUrl?: string): ReferenceCard => ({
  cardId: "fantasy",
  name: "Fantasy",
  versions: [reference],
  activeVersion: 1,
  latestVersion: 1,
  ...(portraitDataUrl ? { portraitDataUrl } : {}),
});
const character = (cards: ReferenceCard[] = [], extra: Partial<CharacterTemplate> = {}) =>
  newCharacterTemplate({
    id: "gabriel",
    name: "Gabriel",
    appearance: "Tall, with ink on his fingers.",
    personality: "Dry humour.",
    ...(cards.length ? { references: { cards, defaultCardId: cards[0]!.cardId } } : {}),
    ...extra,
  });
const library = (characters: CharacterTemplate[]) => ({
  characters,
  objects: [],
  places: [],
  realms: [],
});

async function prompts(
  images: ReturnType<typeof guideImages>,
  style?: typeof noir,
  language: "en" | "sv" | "nb" = "en",
  appLanguage: "en" | "sv" | "nb" = "en",
) {
  localStorage.setItem("sandboxai:interface-language", appLanguage);
  const host = document.body.appendChild(document.createElement("div"));
  hosts.push(host);
  await act(async () =>
    createRoot(host).render(
      <LanguageProvider>
        <GuideImagePlan images={images} style={style} language={language} />
      </LanguageProvider>,
    ),
  );
  return Array.from(host.querySelectorAll<HTMLTextAreaElement>("textarea")).map((box) => box.value);
}
const draftWith = (people: { name: string; note: string; existingId?: string }[]) => ({
  ...newGuideInterview("en"),
  role: people[0]!,
  people: people.slice(1),
});

describe("the guide's portrait suggestions", () => {
  it("are built on the card that applies when the person has one, and not on the free appearance", async () => {
    const gabriel = character([card()]);
    const draft = draftWith([{ name: "Gabriel", note: "Hides a debt.", existingId: gabriel.id }]);
    const [prompt] = await prompts(guideImages(draft, library([gabriel])), noir);
    expect(prompt).toContain("Hair: short auburn hair");
    expect(prompt).toContain("hair: warm auburn");
    expect(prompt).toContain("Hides a debt.");
    expect(prompt).not.toContain("ink on his fingers");
    expect(prompt).not.toContain("#8a3b12");
  });

  it("are built on the appearance and the note when there is no card, and for a new person", async () => {
    const gabriel = character();
    const draft = draftWith([
      { name: "Gabriel", note: "Hides a debt.", existingId: gabriel.id },
      { name: "Emma", note: "Owns the inn." },
    ]);
    const [first, second] = await prompts(guideImages(draft, library([gabriel])));
    expect(first).toContain("Tall, with ink on his fingers.");
    expect(first).toContain("Hides a debt.");
    expect(second).toContain("Emma: portrait");
    expect(second).toContain("Owns the inn.");
    expect(first).not.toContain("Style:");
  });

  it("end with the adventure's style, in the guide and on a saved adventure, and so do the other pictures", async () => {
    const draft = {
      ...draftWith([{ name: "Emma", note: "Owns the inn." }]),
      opening: { ...newGuideInterview("en").opening, place: { name: "The inn" }, arrival: "Rain." },
    };
    const found = await prompts(guideImages(draft, library([])), noir);
    expect(found.length).toBeGreaterThanOrEqual(2);
    for (const prompt of found) {
      expect(prompt.split("\n\n").at(-1)).toBe(`Style: ${noir.name}. ${noir.promptText}`);
    }
    const gabriel = character([card()]);
    const campaign = newCampaignTemplate({
      name: "A",
      people: [{ characterId: gabriel.id, stats: {} }],
    });
    const [saved] = await prompts(savedGuideImages(campaign, library([gabriel])), noir);
    expect(saved).toContain("Hair: short auburn hair");
    expect(saved!.split("\n\n").at(-1)).toContain(noir.promptText);
  });

  it("show the card's prompt in the adventure's own choice of look", async () => {
    const other: ReferenceCard = {
      ...card(),
      cardId: "scifi",
      versions: [{ ...reference, facts: { hair: "silver crop", other: [] }, palette: [] }],
    };
    const gabriel = character([card(), other]);
    const campaign = newCampaignTemplate({
      name: "A",
      people: [{ characterId: gabriel.id, stats: {} }],
      characterLooks: [{ characterId: gabriel.id, cardId: "scifi" }],
    });
    const [prompt] = await prompts(savedGuideImages(campaign, library([gabriel])));
    expect(prompt).toContain("Hair: silver crop");
    expect(prompt).not.toContain("auburn");
  });

  it("depend on whether the picture is missing for the look the adventure uses, not on a card", async () => {
    // A complete card but no game portrait: the suggestion is still shown.
    const noPortrait = character([card()]);
    const draft = draftWith([{ name: "Gabriel", note: "", existingId: noPortrait.id }]);
    expect(guideImages(draft, library([noPortrait])).some(({ kind }) => kind === "portrait")).toBe(
      true,
    );
    // The card has its own portrait: no suggestion.
    const withPortrait = character([card("data:image/png;base64,PORTRAIT")]);
    expect(
      guideImages(
        draftWith([{ name: "Gabriel", note: "", existingId: withPortrait.id }]),
        library([withPortrait]),
      ).some(({ kind }) => kind === "portrait"),
    ).toBe(false);
    // The character's ordinary portrait counts when there is no card.
    const ordinary = character([], { portraitDataUrl: "data:image/png;base64,ORDINARY" });
    expect(
      guideImages(
        draftWith([{ name: "Gabriel", note: "", existingId: ordinary.id }]),
        library([ordinary]),
      ).some(({ kind }) => kind === "portrait"),
    ).toBe(false);
  });

  it("are written in the adventure's language, whatever the language of the app", async () => {
    const draft = draftWith([{ name: "Emma", note: "Owns the inn." }]);
    const images = guideImages(draft, library([]));
    // The app is Swedish, the adventure is English: the portrait prompt and the style line are English.
    const [english] = await prompts(images, noir, "en", "sv");
    expect(english).toContain("Emma: portrait in vertical 4:5");
    expect(english).toContain(`Style: ${noir.name}.`);
    expect(english).not.toMatch(/porträtt|Stil:/);
    // The other way round: an English app and a Swedish adventure.
    const [swedish] = await prompts(images, noir, "sv", "en");
    expect(swedish).toContain("Emma: stående porträtt i 4:5");
    expect(swedish).toContain(`Stil: ${noir.name}.`);
    expect(swedish).not.toContain("Style:");
    // The scene prompts follow the adventure too.
    const scene = guideImages(
      {
        ...newGuideInterview("en"),
        opening: {
          ...newGuideInterview("en").opening,
          place: { name: "The inn" },
          arrival: "Rain.",
        },
      },
      library([]),
    );
    const [openingPrompt] = await prompts(scene, noir, "en", "sv");
    expect(openingPrompt).toContain("Style:");
    expect(openingPrompt).not.toContain("Stil:");
  });
});
