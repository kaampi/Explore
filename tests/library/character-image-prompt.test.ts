import { describe, expect, it } from "vitest";
import {
  characterImagePrompt,
  portraitSourceFromCharacter,
  type PortraitSource,
} from "../../src/library/characterImagePrompt";
import { copyOfImageStyle, imageStyleById } from "../../src/library/imageStyles";
import { guideImages } from "../../src/library/guideImages";
import { newGuideInterview } from "../../src/library/guideInterview";
import {
  emptyCampaignPlayer,
  newCampaignTemplate,
  newCharacterTemplate,
  type CampaignTemplate,
  type CharacterTemplate,
} from "../../src/library/LibrarySchema";
import type { CharacterReference, ReferenceCard } from "../../src/library/referenceCards";

const noir = copyOfImageStyle(imageStyleById("noir-1")!);

const version = (n: number, extra: Partial<CharacterReference> = {}): CharacterReference => ({
  version: n,
  createdAt: "2026-01-01T00:00:00.000Z",
  imageDataUrl: `data:image/png;base64,CARD${n}`,
  thumbDataUrl: "data:image/png;base64,THUMB",
  imageHash: `hash${n}`,
  facts: {
    age: "34",
    hair: "short auburn hair",
    eyes: "grey-green eyes",
    build: "lean",
    marks: "a scar over the left eyebrow",
    other: [
      { label: "Clothes", value: "a long green coat" },
      { label: "Voice", value: "low and dry" },
    ],
  },
  palette: [
    { role: "hair", label: "warm auburn", color: "#8a3b12" },
    { role: "eyes", label: "grey-green", color: "#7c8f7a" },
    { role: "clothing", label: "forest green", color: "#1f3d2b" },
  ],
  source: { kind: "local" },
  ...extra,
});
const card = (cardId: string, versions: CharacterReference[], active = 1): ReferenceCard => ({
  cardId,
  name: cardId,
  versions,
  activeVersion: active,
  latestVersion: Math.max(...versions.map((v) => v.version)),
});

function gabriel(cards: ReferenceCard[] = [], defaultCardId = ""): CharacterTemplate {
  return newCharacterTemplate({
    id: "gabriel",
    name: "Gabriel Lindholm",
    approximateAge: 40,
    appearance: "Tall, with a tired face and ink on his fingers.",
    personality: "Dry humour, careful with strangers.",
    ...(cards.length > 0 ? { references: { cards, defaultCardId } } : {}),
  });
}
const sciFi = card(
  "scifi",
  [
    version(1, { facts: { hair: "silver crop", other: [] }, palette: [] }),
    version(2, { styleNote: "Flat colours, thick outlines." }),
  ],
  2,
);
const fantasy = card("fantasy", [version(1)]);
const adventure = (characterLooks?: CampaignTemplate["characterLooks"]) =>
  newCampaignTemplate({ name: "A", ...(characterLooks ? { characterLooks } : {}) });
const portrait = "portrait, head and shoulders, a calm expression";
const ask = (person: PortraitSource, extra: Record<string, unknown> = {}) =>
  characterImagePrompt({
    person,
    subject: portrait,
    language: "en",
    referenceImages: false,
    ...extra,
  });

describe("portraitSourceFromCharacter", () => {
  it("takes name, age, appearance, the personality as the note, and the card that applies", () => {
    const character = gabriel([fantasy, sciFi], "fantasy");
    const source = portraitSourceFromCharacter(character);
    expect(source).toMatchObject({
      name: "Gabriel Lindholm",
      approximateAge: 40,
      appearance: "Tall, with a tired face and ink on his fingers.",
      note: "Dry humour, careful with strangers.",
      cardId: "fantasy",
    });
    expect(source.reference?.version).toBe(1);
  });

  it("uses the adventure's choice with an adventure, and the default without one", () => {
    const character = gabriel([fantasy, sciFi], "fantasy");
    expect(portraitSourceFromCharacter(character).cardId).toBe("fantasy");
    const chosen = adventure([{ characterId: "gabriel", cardId: "scifi" }]);
    const source = portraitSourceFromCharacter(character, chosen);
    expect(source.cardId).toBe("scifi");
    // The card's active version, not the first one.
    expect(source.reference?.version).toBe(2);
    // An adventure with no choice for this character gets the default.
    expect(portraitSourceFromCharacter(character, adventure()).cardId).toBe("fantasy");
  });

  it("has no card for a character without references", () => {
    const source = portraitSourceFromCharacter(gabriel());
    expect(source.reference).toBeUndefined();
    expect(source.cardId).toBeUndefined();
  });
});

describe("characterImagePrompt with a card", () => {
  const person = portraitSourceFromCharacter(gabriel([fantasy], "fantasy"));

  it("is built on the card's facts and the palette in words, and keeps the note", () => {
    const { text } = ask(person);
    expect(text).toContain("Gabriel Lindholm: portrait, head and shoulders, a calm expression");
    expect(text).toContain("Age: 34.");
    expect(text).toContain("Hair: short auburn hair");
    expect(text).toContain("Eyes: grey-green eyes");
    expect(text).toContain("a scar over the left eyebrow");
    expect(text).toContain("Voice: low and dry");
    expect(text).toContain("hair: warm auburn");
    expect(text).toContain("eyes: grey-green");
    // The colours are words, never the codes.
    expect(text).not.toContain("#");
    // The note always comes along.
    expect(text).toContain("Dry humour, careful with strangers.");
    // The card replaces the free appearance text.
    expect(text).not.toContain("ink on his fingers");
  });

  it("leaves the clothes out unless the subject asks for them", () => {
    const plain = ask(person).text;
    expect(plain).not.toContain("long green coat");
    expect(plain).not.toContain("forest green");
    const dressed = characterImagePrompt({
      person,
      subject: "full figure in the harbour, wearing their usual outfit",
      language: "en",
      referenceImages: false,
    }).text;
    expect(dressed).toContain("long green coat");
    expect(dressed).toContain("clothing: forest green");
  });

  it("counts a Swedish or Norwegian clothes word only as a whole word", () => {
    const asks = (subject: string) =>
      characterImagePrompt({
        person,
        subject,
        language: "sv",
        referenceImages: false,
      }).text.includes("long green coat");
    expect(asks("helfigur, i sina vanliga kläder")).toBe(true);
    expect(asks("hon klär sig för kvällen")).toBe(true);
    expect(asks("helfigur i uniform")).toBe(true);
    expect(asks("i sin vanlige antrekk")).toBe(true);
    // "förklär" (an apron) and "klärt" are not clothes words.
    expect(asks("hon förklär sig som tjänare")).toBe(false);
    expect(asks("ett klärt ljus över ansiktet")).toBe(false);
    expect(asks("porträtt, lugnt uttryck")).toBe(false);
  });

  it("says which card and version it is built on", () => {
    expect(ask(person).reference).toEqual({ cardId: "fantasy", version: 1 });
    const chosen = portraitSourceFromCharacter(
      gabriel([fantasy, sciFi], "fantasy"),
      adventure([{ characterId: "gabriel", cardId: "scifi" }]),
    );
    expect(ask(chosen).reference).toEqual({ cardId: "scifi", version: 2 });
  });

  it("speaks Swedish and Norwegian", () => {
    expect(ask(person, { language: "sv" }).text).toContain("Ålder: 34.");
    expect(ask(person, { language: "sv" }).text).toContain("Hår: short auburn hair");
    expect(ask(person, { language: "nb" }).text).toContain("Øyne: grey-green eyes");
  });
});

describe("characterImagePrompt without a card", () => {
  it("has the content of the guide's portrait prompt today: the appearance and the note, and the age", () => {
    const character = gabriel();
    const { text, reference, referenceImage } = ask(portraitSourceFromCharacter(character));
    expect(text).toContain("Tall, with a tired face and ink on his fingers.");
    expect(text).toContain("Dry humour, careful with strangers.");
    expect(text).toContain("Age: about 40.");
    expect(reference).toBeUndefined();
    expect(referenceImage).toBeUndefined();
    // The same two details the guide's own prompt carries.
    const draft = {
      ...newGuideInterview("en"),
      role: { name: "Sam", note: "", existingId: character.id },
    };
    const planned = guideImages(draft, {
      places: [],
      realms: [],
      characters: [{ ...character, portraitDataUrl: undefined }],
      objects: [],
    } as never).find(({ kind }) => kind === "portrait");
    for (const detail of planned?.details ?? []) if (detail) expect(text).toContain(detail);
  });

  it("works for a new person in the guide, with the interview note", () => {
    const { text, reference } = ask({
      name: "Emma",
      appearance: "A grey apron and quick hands.",
      note: "Hides that she owns the inn.",
    });
    expect(text).toContain("Emma: portrait, head and shoulders, a calm expression");
    expect(text).toContain("A grey apron and quick hands.");
    expect(text).toContain("Hides that she owns the inn.");
    expect(reference).toBeUndefined();
  });

  it("works for a player role with no library card, from the adventure's own copies", () => {
    const campaign = newCampaignTemplate({
      name: "A",
      player: {
        ...emptyCampaignPlayer(),
        name: "Sam",
        appearance: "Rain-soaked coat.",
        personality: "Restless.",
      },
    });
    const { text } = ask({
      name: campaign.player!.name,
      appearance: campaign.player!.appearance,
      note: campaign.player!.personality,
    });
    expect(text).toContain("Sam: portrait");
    expect(text).toContain("Rain-soaked coat.");
    expect(text).toContain("Restless.");
  });
});

describe("the style and the reference picture", () => {
  const withCard = portraitSourceFromCharacter(gabriel([fantasy], "fantasy"));
  const withStyleNote = portraitSourceFromCharacter(gabriel([sciFi], "scifi"));
  const lastParagraph = (text: string) => text.split("\n\n").at(-1)!;

  it("puts the style last, and none when there is none", () => {
    const styled = ask(withCard, { style: noir }).text;
    expect(lastParagraph(styled)).toBe(`Style: ${noir.name}. ${noir.promptText}`);
    expect(styled.indexOf("Dry humour")).toBeLessThan(styled.indexOf("Style:"));
    expect(ask(withCard).text).not.toContain("Style:");
    // Without a card, too.
    const bare = ask({ name: "Emma", appearance: "A grey apron." }, { style: noir }).text;
    expect(lastParagraph(bare)).toContain(noir.promptText);
  });

  it("uses the card's own style note instead of the style that is passed in", () => {
    const text = ask(withStyleNote, { style: noir }).text;
    expect(lastParagraph(text)).toBe("Style: Flat colours, thick outlines.");
    expect(text).not.toContain(noir.promptText);
  });

  it("gives the card's picture only when the tool takes reference pictures and there is a card", () => {
    expect(ask(withCard, { referenceImages: true }).referenceImage).toBe(
      "data:image/png;base64,CARD1",
    );
    expect(ask(withCard, { referenceImages: false }).referenceImage).toBeUndefined();
    expect(
      ask({ name: "Emma", appearance: "x" }, { referenceImages: true }).referenceImage,
    ).toBeUndefined();
    // Still says which card it is built on, with or without the picture.
    expect(ask(withCard, { referenceImages: false }).reference).toEqual({
      cardId: "fantasy",
      version: 1,
    });
  });
});
