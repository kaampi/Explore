import { emptySetupMemory, type SetupMemory } from "./guideSetup";

/** What Explore remembers for "About the game". A setting of this browser; the screen works without it. */
const KEY = "explore.guide-setup";

export type StoredSetup = SetupMemory & { language?: "en" | "sv" | "nb" | undefined };

export function loadSetupMemory(): StoredSetup {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<StoredSetup> | null;
    if (!raw || typeof raw !== "object") return emptySetupMemory();
    const strings = (value: unknown): Record<string, string> =>
      value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string",
            ),
          )
        : {};
    return {
      rulesetId: typeof raw.rulesetId === "string" ? raw.rulesetId : undefined,
      voice: strings(raw.voice),
      style: strings(raw.style),
      language:
        raw.language === "en" || raw.language === "sv" || raw.language === "nb"
          ? raw.language
          : undefined,
    };
  } catch {
    return emptySetupMemory();
  }
}

export function saveSetupMemory(memory: StoredSetup): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Without storage nothing is remembered; the screen still works.
  }
}
