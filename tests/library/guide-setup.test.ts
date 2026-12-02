import { describe, expect, it } from "vitest";
import {
  emptySetupMemory,
  followsType,
  rememberSetup,
  suggestedRulesetId,
  styleSuggestion,
  suggestedStyleId,
  suggestedVoiceId,
} from "../../src/library/guideSetup";

const voices = ["example-voice-noir", "example-voice-horror", "my-voice"];
const styles = ["noir-1", "draw-scratchboard", "other-style"];

describe("the voice follows the type of game", () => {
  it("is the rule-set's own voice the first time", () => {
    expect(suggestedVoiceId("example-ruleset-noir", emptySetupMemory(), voices)).toBe(
      "example-voice-noir",
    );
  });
  it("is the one chosen last time for the same rule-set, and only for it", () => {
    const memory = rememberSetup(emptySetupMemory(), {
      rulesetId: "example-ruleset-noir",
      voiceId: "my-voice",
      styleId: undefined,
    });
    expect(suggestedVoiceId("example-ruleset-noir", memory, voices)).toBe("my-voice");
    expect(suggestedVoiceId("example-ruleset-horror", memory, voices)).toBe("example-voice-horror");
  });
  it("remembers Standard as a choice", () => {
    const memory = rememberSetup(emptySetupMemory(), {
      rulesetId: "example-ruleset-noir",
      voiceId: undefined,
      styleId: undefined,
    });
    expect(suggestedVoiceId("example-ruleset-noir", memory, voices)).toBeUndefined();
  });
  it("is Standard for Other … and for a rule-set of the author's own, and when a voice is gone", () => {
    expect(suggestedVoiceId(undefined, emptySetupMemory(), voices)).toBeUndefined();
    expect(suggestedVoiceId("my-ruleset", emptySetupMemory(), voices)).toBeUndefined();
    const memory = rememberSetup(emptySetupMemory(), {
      rulesetId: "my-ruleset",
      voiceId: "my-voice",
      styleId: undefined,
    });
    expect(suggestedVoiceId("my-ruleset", memory, voices)).toBe("my-voice");
    expect(suggestedVoiceId("my-ruleset", memory, [])).toBeUndefined();
    expect(suggestedVoiceId("example-ruleset-noir", emptySetupMemory(), [])).toBeUndefined();
  });
});

describe("the image style follows the type of game", () => {
  it("is Explore's suggestion the first time, and remembers the last choice per rule-set", () => {
    expect(suggestedStyleId("example-ruleset-noir", emptySetupMemory(), styles)).toBe("noir-1");
    const memory = rememberSetup(emptySetupMemory(), {
      rulesetId: "example-ruleset-noir",
      voiceId: undefined,
      styleId: "other-style",
    });
    expect(suggestedStyleId("example-ruleset-noir", memory, styles)).toBe("other-style");
    expect(suggestedStyleId("example-ruleset-horror", memory, styles)).toBe("draw-scratchboard");
  });
  it("remembers No particular style, and gives none for Other …", () => {
    const memory = rememberSetup(emptySetupMemory(), {
      rulesetId: "example-ruleset-noir",
      voiceId: undefined,
      styleId: undefined,
    });
    expect(suggestedStyleId("example-ruleset-noir", memory, styles)).toBeUndefined();
    expect(suggestedStyleId(undefined, emptySetupMemory(), styles)).toBeUndefined();
  });
  it("does not suggest a style the library does not have", () => {
    expect(suggestedStyleId("example-ruleset-fantasy", emptySetupMemory(), styles)).toBeUndefined();
  });
});

describe("the rule-set and the author's own choice", () => {
  it("starts from the last one, else the first, and ignores one that is gone", () => {
    const ids = ["a", "b", "c"];
    expect(suggestedRulesetId(ids, emptySetupMemory())).toBe("a");
    expect(suggestedRulesetId(ids, { ...emptySetupMemory(), rulesetId: "c" })).toBe("c");
    expect(suggestedRulesetId(ids, { ...emptySetupMemory(), rulesetId: "gone" })).toBe("a");
    expect(suggestedRulesetId([], emptySetupMemory())).toBeUndefined();
  });
  it("remembers nothing for Other …", () => {
    const memory = emptySetupMemory();
    expect(rememberSetup(memory, { rulesetId: undefined, voiceId: "x", styleId: "y" })).toBe(
      memory,
    );
  });
  it("lets a choice made on the screen stay when the type changes", () => {
    expect(followsType(false, "old", "new")).toBe("new");
    expect(followsType(true, "mine", "new")).toBe("mine");
  });
});

describe("why a style is suggested", () => {
  it("says Explore's own the first time, and what was chosen last time after that, None too", () => {
    expect(styleSuggestion("example-ruleset-noir", emptySetupMemory(), styles)).toEqual({
      id: "noir-1",
      source: "bundled",
    });
    const chosen = rememberSetup(emptySetupMemory(), {
      rulesetId: "example-ruleset-noir",
      voiceId: undefined,
      styleId: "other-style",
    });
    expect(styleSuggestion("example-ruleset-noir", chosen, styles)).toEqual({
      id: "other-style",
      source: "remembered",
    });
    const none = rememberSetup(emptySetupMemory(), {
      rulesetId: "example-ruleset-noir",
      voiceId: undefined,
      styleId: undefined,
    });
    expect(styleSuggestion("example-ruleset-noir", none, styles)).toEqual({
      id: undefined,
      source: "remembered",
    });
  });
  it("has no reason when there is nothing to suggest", () => {
    expect(styleSuggestion(undefined, emptySetupMemory(), styles).source).toBeUndefined();
    expect(styleSuggestion("my-ruleset", emptySetupMemory(), styles).source).toBeUndefined();
    expect(
      styleSuggestion("example-ruleset-fantasy", emptySetupMemory(), styles).source,
    ).toBeUndefined();
  });
});
