import { describe, expect, it } from "vitest";
import { choiceHasContent, withoutChoice } from "../../src/library/guideChoices";
import { newGuideChoice } from "../../src/library/guideInterview";

const choice = (label: string, extra: { outcome?: string; targetSceneId?: string } = {}) => ({
  ...newGuideChoice(),
  label,
  ...extra,
});

describe("taking an action out of the guide's draft", () => {
  it("removes only that action and chooses the next one in its place", () => {
    const [a, b, c] = [choice("Ge"), choice("Fråga"), choice("Behåll")];
    const middle = withoutChoice([a, b, c], b.id);
    expect(middle.choices.map((x) => x.label)).toEqual(["Ge", "Behåll"]);
    expect(middle.next).toBe(c.id);
    // The others are the same objects: nothing in them changed.
    expect(middle.choices[0]).toBe(a);
    expect(middle.choices[1]).toBe(c);
  });

  it("chooses the one before when it was the last, and none when it was the only one", () => {
    const [a, b] = [choice("Ge"), choice("Behåll")];
    expect(withoutChoice([a, b], b.id).next).toBe(a.id);
    expect(withoutChoice([a], a.id)).toEqual({ choices: [], next: undefined });
  });

  it("leaves the list alone for an action that is not there", () => {
    const list = [choice("Ge")];
    expect(withoutChoice(list, "missing")).toEqual({ choices: list, next: undefined });
  });

  it("an action holds something when it has an outcome or a link", () => {
    expect(choiceHasContent(choice("Ropa"))).toBe(false);
    expect(choiceHasContent(choice("Ge", { outcome: " " }))).toBe(false);
    expect(choiceHasContent(choice("Ge", { outcome: "Emma tar emot." }))).toBe(true);
    expect(choiceHasContent(choice("Ge", { targetSceneId: "scene-2" }))).toBe(true);
  });
});
