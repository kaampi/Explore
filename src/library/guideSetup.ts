/**
 * The choices of "About the game" that follow the type of game (docs/guide-setup.sv.md): which
 * narrator voice and which image style are suggested for a rule-set, and what Explore remembers
 * from the last time. Pure functions; the screen and the storage use them.
 */

/** Explore's own voice for each rule-set that comes with it. */
const BUNDLED_VOICE: Readonly<Record<string, string>> = {
  "example-ruleset-fantasy": "example-voice-fantasy",
  "example-ruleset-scifi": "example-voice-scifi",
  "example-ruleset-noir": "example-voice-noir",
  "example-ruleset-horror": "example-voice-horror",
  "example-ruleset-cozy": "example-voice-cozy",
  "example-ruleset-romance": "example-voice-romance",
  "example-ruleset-reality": "example-voice-contemporary",
};

/** Explore's suggested style for each rule-set that comes with it: the id of the style in Comic. */
const BUNDLED_STYLE: Readonly<Record<string, string>> = {
  "example-ruleset-fantasy": "paint-gritty-dark-fantasy",
  "example-ruleset-scifi": "am-1",
  "example-ruleset-noir": "noir-1",
  "example-ruleset-horror": "draw-scratchboard",
  "example-ruleset-cozy": "paint-gouache",
  "example-ruleset-romance": "er-1",
  "example-ruleset-reality": "photo-natural",
};

/** The ids of the styles Explore suggests, for the test that they are all in the catalogue. */
export const BUNDLED_STYLE_IDS: readonly string[] = Object.values(BUNDLED_STYLE);

/**
 * What Explore remembers between adventures, per rule-set. `""` is a choice too: "Standard" for a voice
 * and "No particular style" for a style are remembered as well. This is a setting in Explore, not a
 * part of the rule-set or the adventure, so it does not follow a rule-set that is shared.
 */
export type SetupMemory = {
  rulesetId?: string | undefined;
  voice: Record<string, string>;
  style: Record<string, string>;
};

export const emptySetupMemory = (): SetupMemory => ({ voice: {}, style: {} });

const own = (map: Readonly<Record<string, string>>, key: string | undefined) =>
  key !== undefined && Object.hasOwn(map, key) ? map[key] : undefined;

/**
 * The voice to suggest. The one chosen last time for this rule-set, else the rule-set's own voice if
 * the library has it, else nothing (Standard). "Other …" has no rule-set, so it is always Standard.
 */
export function suggestedVoiceId(
  rulesetId: string | undefined,
  memory: SetupMemory,
  voiceIds: readonly string[],
): string | undefined {
  if (rulesetId === undefined) return undefined;
  const remembered = own(memory.voice, rulesetId);
  if (remembered !== undefined) {
    // A voice that is gone from the library cannot be suggested: fall back to the rule-set's own.
    if (remembered === "") return undefined;
    if (voiceIds.includes(remembered)) return remembered;
  }
  const bundled = own(BUNDLED_VOICE, rulesetId);
  return bundled !== undefined && voiceIds.includes(bundled) ? bundled : undefined;
}

/** Where a suggestion comes from: what the author chose last time for the rule-set, or Explore's own. */
export type SuggestionSource = "remembered" | "bundled";

/**
 * The style to suggest, as an id in the style library, and why. The one chosen last time for this
 * rule-set (`""` is "No particular style", also a choice), else Explore's suggestion for the rule-sets
 * that come with it, else nothing. `styleIds` is the library as it is installed: a style that is not in
 * it is not suggested.
 */
export function styleSuggestion(
  rulesetId: string | undefined,
  memory: SetupMemory,
  styleIds: readonly string[],
): { id: string | undefined; source: SuggestionSource | undefined } {
  if (rulesetId === undefined) return { id: undefined, source: undefined };
  const remembered = own(memory.style, rulesetId);
  if (remembered !== undefined) {
    if (remembered === "") return { id: undefined, source: "remembered" };
    if (styleIds.includes(remembered)) return { id: remembered, source: "remembered" };
  }
  const bundled = own(BUNDLED_STYLE, rulesetId);
  return bundled !== undefined && styleIds.includes(bundled)
    ? { id: bundled, source: "bundled" }
    : { id: undefined, source: undefined };
}

export function suggestedStyleId(
  rulesetId: string | undefined,
  memory: SetupMemory,
  styleIds: readonly string[],
): string | undefined {
  return styleSuggestion(rulesetId, memory, styleIds).id;
}

/** The rule-set to start from: the one chosen last, if it is still in the list, else the first. */
export function suggestedRulesetId(
  rulesetIds: readonly string[],
  memory: SetupMemory,
): string | undefined {
  return memory.rulesetId !== undefined && rulesetIds.includes(memory.rulesetId)
    ? memory.rulesetId
    : rulesetIds[0];
}

/** What is written down when an adventure is made from the screen. Nothing for "Other …". */
export function rememberSetup(
  memory: SetupMemory,
  chosen: {
    rulesetId: string | undefined;
    voiceId: string | undefined;
    styleId: string | undefined;
  },
): SetupMemory {
  if (chosen.rulesetId === undefined) return memory;
  return {
    rulesetId: chosen.rulesetId,
    voice: { ...memory.voice, [chosen.rulesetId]: chosen.voiceId ?? "" },
    style: { ...memory.style, [chosen.rulesetId]: chosen.styleId ?? "" },
  };
}

/**
 * When the type of game changes, a voice or style the author has not chosen themselves follows it.
 * One the author chose on the screen stays.
 */
export function followsType<T>(chosenByAuthor: boolean, current: T, suggested: T): T {
  return chosenByAuthor ? current : suggested;
}
