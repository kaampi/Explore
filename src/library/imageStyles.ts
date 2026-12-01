import catalog from "./imageStyles.json";
import type { AdventureImageStyle } from "./LibrarySchema";

/**
 * The image styles that come with Explore: a copy of kaampi Comic's built-in styles, made by
 * `scripts/import-comic-styles.mjs` (docs/guide-setup.sv.md). Only what Explore uses: the id in Comic,
 * the name, the group, the prompt text and one example picture in `public/styles/<id>.webp`.
 * Comic's series settings are not copied. A copy of a style on an adventure is an `AdventureImageStyle`.
 */
export type ImageStyle = {
  /** The style's id in Comic. */
  id: string;
  name: string;
  /** The group in Comic, in English: "Modern Comics", "Painting" … */
  group: string;
  promptText: string;
};

const styles: readonly ImageStyle[] = catalog;

/** Every style, in Comic's order. */
export function imageStyles(): readonly ImageStyle[] {
  return styles;
}

export function imageStyleById(id: string): ImageStyle | undefined {
  return styles.find((style) => style.id === id);
}

/** The groups in the order they first appear. */
export function imageStyleGroups(): string[] {
  return [...new Set(styles.map((style) => style.group))];
}

/** Where the example picture of a style is served. */
export function imageStyleExample(id: string): string {
  return `/styles/${id}.webp`;
}

/**
 * The copy that is saved on an adventure: the text and the name, with `origin` saying where it came from
 * so it can be matched to a shared style later. The picture is not part of the copy.
 */
export function copyOfImageStyle(style: ImageStyle): AdventureImageStyle {
  return {
    id: style.id,
    name: style.name,
    group: style.group,
    promptText: style.promptText,
    origin: { app: "comic", styleId: style.id },
  };
}
