import type { CampaignTemplate, CharacterTemplate } from "./LibrarySchema";
import { referenceFor } from "./characterReference";
import type { CharacterReference, PaletteColor } from "./referenceCards";

/**
 * The prompt to copy into an image tool for a picture of a person (docs/reference-card.sv.md, "Den
 * gemensamma funktionen för bildprompter"). Two pure functions: they send nothing and save nothing, and
 * they have no interface. The guide, Storyboard and the reference card's own page use them.
 *
 * With a reference card the prompt is built from the card's facts and palette (the colours by their
 * labels, in words); the card's clothes stay out unless the subject asks for them. Without a card it
 * is built from the age, the appearance and the note, as the guide's portrait prompt always was.
 * The note always comes along. The style comes last.
 */

/** What a prompt is built from: a library character, a new person in the guide, or a player role. */
export type PortraitSource = {
  name: string;
  approximateAge?: number | undefined;
  appearance?: string | undefined;
  /** The interview note for a new person, otherwise the character's personality. */
  note?: string | undefined;
  /** The active version of the card that applies. */
  reference?: CharacterReference | undefined;
  cardId?: string | undefined;
};

/**
 * A library character as a prompt source. With an adventure the card is the adventure's choice,
 * without one it is the character's default (`referenceFor`).
 */
export function portraitSourceFromCharacter(
  character: CharacterTemplate,
  campaign?: CampaignTemplate,
): PortraitSource {
  const { card, reference } = referenceFor(character, campaign);
  return {
    name: character.name,
    ...(character.approximateAge !== undefined ? { approximateAge: character.approximateAge } : {}),
    appearance: character.appearance,
    note: character.personality,
    ...(card && reference ? { reference, cardId: card.cardId } : {}),
  };
}

export type PromptLanguage = "en" | "sv" | "nb";

/** A style as the guide keeps it on an adventure, or as the catalogue has it. */
export type PromptStyle = { name: string; promptText: string };

export type CharacterImagePrompt = {
  /** The prompt to copy. */
  text: string;
  /** The card's picture, only when the tool takes reference pictures and there is a card. */
  referenceImage?: string;
  /** Which card and which version the prompt is built on. */
  reference?: { cardId: string; version: number };
};

const words = {
  en: {
    age: (age: string) => `Age: ${age}.`,
    facts: {
      height: "Height",
      build: "Build",
      hair: "Hair",
      eyes: "Eyes",
      skin: "Skin",
      marks: "Distinguishing marks",
    },
    roles: { skin: "skin", hair: "hair", eyes: "eyes", clothing: "clothing", other: "other" },
    colours: "Colours",
    note: "About them",
    style: "Style",
    years: (n: number) => `about ${n}`,
  },
  sv: {
    age: (age: string) => `Ålder: ${age}.`,
    facts: {
      height: "Längd",
      build: "Kroppsbyggnad",
      hair: "Hår",
      eyes: "Ögon",
      skin: "Hy",
      marks: "Särskilda kännetecken",
    },
    roles: { skin: "hy", hair: "hår", eyes: "ögon", clothing: "kläder", other: "övrigt" },
    colours: "Färger",
    note: "Om personen",
    style: "Stil",
    years: (n: number) => `ungefär ${n}`,
  },
  nb: {
    age: (age: string) => `Alder: ${age}.`,
    facts: {
      height: "Høyde",
      build: "Kroppsbygning",
      hair: "Hår",
      eyes: "Øyne",
      skin: "Hud",
      marks: "Særlige kjennetegn",
    },
    roles: { skin: "hud", hair: "hår", eyes: "øyne", clothing: "klær", other: "annet" },
    colours: "Farger",
    note: "Om personen",
    style: "Stil",
    years: (n: number) => `omtrent ${n}`,
  },
} as const;

/** A subject that asks for what the person wears. Then the card's clothes come along. */
const ASKS_FOR_CLOTHES =
  /\b(clothes|clothing|outfit|wearing|wears|dressed|costume|uniform|attire)\b|(?<!\p{L})(kläder|klädd|klär|dräkt|uniform|klær|kledd|antrekk)(?!\p{L})/iu;
/** A fact on the card that is about clothes, whatever the author called it. */
const CLOTHES_LABEL = /cloth|outfit|dress|wear|costume|uniform|attire|kläd|dräkt|klær|antrekk/i;

const clean = (value: string | undefined) => value?.trim() ?? "";

function cardLines(
  reference: CharacterReference,
  language: PromptLanguage,
  withClothes: boolean,
): string[] {
  const w = words[language];
  const { facts } = reference;
  const keyed = (["height", "build", "hair", "eyes", "skin", "marks"] as const).flatMap((key) =>
    clean(facts[key]) ? [`${w.facts[key]}: ${clean(facts[key])}`] : [],
  );
  const other = facts.other.flatMap(({ label, value }) =>
    clean(value) && (withClothes || !CLOTHES_LABEL.test(label))
      ? [`${clean(label) || w.roles.other}: ${clean(value)}`]
      : [],
  );
  // The colours go in as their labels, in words. A colour with no label has nothing to say in words.
  const colours = reference.palette.flatMap((entry: PaletteColor) =>
    clean(entry.label) && (withClothes || entry.role !== "clothing")
      ? [`${w.roles[entry.role]}: ${clean(entry.label)}`]
      : [],
  );
  return [
    ...keyed,
    ...other,
    ...(colours.length > 0 ? [`${w.colours}: ${colours.join("; ")}.`] : []),
  ];
}

/** The line that ends a prompt for any picture: the adventure's style, in the language of the prompt. */
export function styleLine(style: PromptStyle, language: PromptLanguage): string {
  const text = [clean(style.name), clean(style.promptText)].filter(Boolean).join(". ");
  return text ? `${words[language].style}: ${text}` : "";
}

/**
 * The prompt for a picture of a person. `subject` says what the picture shows ("portrait, head and
 * shoulders, a calm expression" or "in the harbour in the rain, worried"). `referenceImages` is whether
 * the image tool takes a reference picture.
 */
export function characterImagePrompt(input: {
  person: PortraitSource;
  subject: string;
  style?: PromptStyle | undefined;
  language: PromptLanguage;
  referenceImages: boolean;
}): CharacterImagePrompt {
  const { person, subject, style, language, referenceImages } = input;
  const w = words[language];
  const reference = person.reference;
  const withClothes = ASKS_FOR_CLOTHES.test(subject);
  const age =
    clean(reference?.facts.age) ||
    (person.approximateAge !== undefined ? w.years(person.approximateAge) : "");
  const lines = [
    [clean(person.name), clean(subject)].filter(Boolean).join(": "),
    age ? w.age(age) : "",
    // With a card the picture comes from its facts and palette; without one, from the appearance.
    ...(reference ? cardLines(reference, language, withClothes) : [clean(person.appearance)]),
    clean(person.note) ? `${w.note}: ${clean(person.note)}` : "",
  ];
  // The card's own style note goes before the style that is passed in.
  const styleParagraph = clean(reference?.styleNote)
    ? `${w.style}: ${clean(reference?.styleNote)}`
    : style
      ? styleLine(style, language)
      : "";
  const text = [lines.filter(Boolean).join("\n"), styleParagraph].filter(Boolean).join("\n\n");
  return {
    text,
    ...(referenceImages && reference ? { referenceImage: reference.imageDataUrl } : {}),
    ...(reference && person.cardId
      ? { reference: { cardId: person.cardId, version: reference.version } }
      : {}),
  };
}
