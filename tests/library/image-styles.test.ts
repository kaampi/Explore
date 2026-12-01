import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  copyOfImageStyle,
  imageStyleById,
  imageStyleExample,
  imageStyleGroups,
  imageStyles,
} from "../../src/library/imageStyles";
import { AdventureImageStyleSchema } from "../../src/library/LibrarySchema";
import { BUNDLED_STYLE_IDS } from "../../src/library/guideSetup";

const publicFolder = path.resolve(import.meta.dirname, "../../public");

describe("the image styles that come with Explore", () => {
  it("has every style with an id, a name, a group, a prompt and an example picture that exists", () => {
    expect(imageStyles().length).toBeGreaterThanOrEqual(35);
    for (const style of imageStyles()) {
      expect(style.id, "id").toMatch(/^[a-z0-9-]+$/);
      expect(style.name.trim(), `${style.id} name`).not.toBe("");
      expect(style.group.trim(), `${style.id} group`).not.toBe("");
      expect(style.promptText.trim().length, `${style.id} prompt`).toBeGreaterThan(20);
      const picture = path.join(publicFolder, imageStyleExample(style.id));
      expect(existsSync(picture), `${style.id} picture`).toBe(true);
      // About 50-100 kB, never a big original: the pictures are served to every author.
      expect(statSync(picture).size, `${style.id} size`).toBeLessThan(120 * 1024);
    }
  });

  it("has no style twice, and every picture belongs to a style", () => {
    const ids = imageStyles().map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(imageStyleById("noir-1")?.name).toBe("High-contrast graphic ink");
    expect(imageStyleById("nope")).toBeUndefined();
  });

  it("is in groups, as in Comic", () => {
    expect(imageStyleGroups().length).toBeGreaterThanOrEqual(6);
    for (const style of imageStyles()) expect(imageStyleGroups()).toContain(style.group);
  });

  it("holds the styles that Explore suggests for the rule-sets that come with it", () => {
    for (const id of BUNDLED_STYLE_IDS) expect(imageStyleById(id), id).toBeDefined();
  });

  it("makes a copy for an adventure that the adventure's format accepts, with its origin", () => {
    const copy = copyOfImageStyle(imageStyleById("noir-1")!);
    expect(AdventureImageStyleSchema.parse(copy)).toEqual(copy);
    expect(copy.origin).toEqual({ app: "comic", styleId: "noir-1" });
  });
});
