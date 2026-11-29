import { describe, expect, it } from "vitest";
import {
  cleanSuggestion,
  suggestText,
  suggestionMessages,
  suggestionWarnings,
  type SuggestionInput,
} from "../../src/library/textSuggestion";

const input = (over: Partial<SuggestionInput> = {}): SuggestionInput => ({
  field: "the first impression of the inn",
  reader: "player",
  draft: "Rain on the roof. Emma looks up.",
  secrets: ["Emma is the chosen one who will carry the necklace"],
  known: { people: ["Emma"], items: ["necklace"], places: ["The Aurora Inn"] },
  context: ["A quiet harbour inn at night"],
  language: "en",
  ...over,
});

describe("what the model is told", () => {
  it("says which field the text is for and who reads it", () => {
    const { system } = suggestionMessages(input());
    expect(system).toContain("the first impression of the inn");
    expect(system).toContain("read by the player");
    expect(suggestionMessages(input({ reader: "author" })).system).toContain("read by the author");
  });

  it("does not send the author's notes to the model for a text the player reads", () => {
    const { user, system } = suggestionMessages(input());
    expect(user).not.toContain("chosen one");
    expect(user).not.toContain("AUTHOR'S SECRETS");
    expect(system).not.toMatch(/secrets/i);
    expect(system).toMatch(/do not invent facts/i);
    // What the player may know is still sent.
    expect(user).toContain("A quiet harbour inn at night");
    expect(user).toContain("person: Emma");
  });

  it("never sends them for a text the player reads, even when asked to share them", () => {
    const asked = suggestionMessages(input({ shareSecrets: true }));
    expect(asked.user).not.toContain("chosen one");
    expect(asked.user).not.toContain("AUTHOR'S SECRETS");
    expect(asked.system).not.toMatch(/secrets/i);
  });

  it("sends them marked as secrets, with a ban, only for the author's own text and only when asked to", () => {
    expect(suggestionMessages(input({ reader: "author" })).user).not.toContain("chosen one");
    const { user, system } = suggestionMessages(input({ reader: "author", shareSecrets: true }));
    expect(user).toContain("AUTHOR'S SECRETS");
    expect(user).toContain("never reveal");
    expect(system).toMatch(/secrets are for the author only/i);
    const background = user.split("AUTHOR'S SECRETS")[0]!;
    expect(background).not.toContain("chosen one");
  });

  it("forbids what lies ahead in the story from happening already", () => {
    expect(suggestionMessages(input()).system).toMatch(/nothing that lies ahead/i);
  });

  it("lists what exists in the scene, asks to develop a draft or to suggest a first text", () => {
    const filled = suggestionMessages(input()).user;
    expect(filled).toContain("person: Emma");
    expect(filled).toContain("thing: necklace");
    expect(filled).toContain("place: The Aurora Inn");
    expect(filled).toContain("develop and improve");
    expect(filled).toContain("Rain on the roof.");
    expect(suggestionMessages(input({ draft: "  " })).user).toContain("Suggest a first text");
  });

  it("passes a wish and the earlier suggestions, and writes in the language asked for", () => {
    const { user, system } = suggestionMessages(
      input({ wish: "more everyday", previous: ["First try."], language: "sv" }),
    );
    expect(user).toContain("Wish for this try: more everyday");
    expect(user).toContain("First try.");
    expect(system).toContain("Swedish");
  });

  it("works without secrets and without any named thing", () => {
    const { user } = suggestionMessages(
      input({
        reader: "author",
        secrets: [],
        shareSecrets: true,
        known: { people: [], items: [], places: [] },
      }),
    );
    expect(user).not.toContain("AUTHOR'S SECRETS");
    expect(user).toContain("nothing named yet");
  });
});

describe("the answer", () => {
  it("is cleaned of quotation marks, fences and a lead-in line", () => {
    expect(cleanSuggestion('"Rain taps the glass."')).toBe("Rain taps the glass.");
    expect(cleanSuggestion("Here is a suggestion: Rain taps the glass.")).toBe(
      "Rain taps the glass.",
    );
    expect(cleanSuggestion("```\nRain taps the glass.\n```")).toBe("Rain taps the glass.");
  });
});

describe("the check", () => {
  it("warns when a distinctive word from the author's secrets is in the text", () => {
    const found = suggestionWarnings(
      "Emma touches the necklace. She feels chosen somehow.",
      input(),
    );
    expect(found).toContainEqual({ kind: "secret", words: ["necklace", "chosen"] });
    expect(suggestionWarnings("Rain taps the glass.", input())).toEqual([]);
  });

  it("catches a short secret copied word for word, which no six-letter word rule would", () => {
    const short = input({ secrets: ["Emma är en alv"] });
    expect(suggestionWarnings("Emma är en alv. Hon ler.", short)).toEqual([
      { kind: "secret", words: ["emma är en alv"] },
    ]);
    expect(suggestionWarnings("Emma ler mot gästerna.", short)).toEqual([]);
  });

  it("finds a sentence of a longer note and not unrelated text", () => {
    const notes = input({ secrets: ["Hon bär en nyckel. Hon är en alv i förklädnad."] });
    const found = suggestionWarnings(
      "Något sägs: hon är en alv i förklädnad, viskar någon.",
      notes,
    );
    expect(found[0]).toMatchObject({ kind: "secret" });
    expect((found[0] as { words: string[] }).words).toContain("hon är en alv i förklädnad");
    expect(suggestionWarnings("Regnet piskar mot fönstret.", notes)).toEqual([]);
  });

  it("warns about a name that is not in the scene, and not about those that are", () => {
    const found = suggestionWarnings(
      "Rain taps the glass. Emma waves, and Gustav nods from the corner.",
      input({ secrets: [] }),
    );
    expect(found).toEqual([{ kind: "unknown-name", name: "Gustav" }]);
  });

  it("does not take the first word of a sentence for a name", () => {
    expect(suggestionWarnings("Rain taps. Outside it is dark.", input({ secrets: [] }))).toEqual(
      [],
    );
  });
});

describe("asking", () => {
  it("returns the cleaned text with its warnings, and never a promise that the notes are safe", async () => {
    const calls: string[] = [];
    const clean = await suggestText(async ({ user }) => {
      calls.push(user);
      return '"Rain taps the glass. Emma waves."';
    }, input());
    expect(clean).toEqual({ text: "Rain taps the glass. Emma waves.", warnings: [] });
    const leaking = await suggestText(async () => "Emma, the chosen one, waves.", input());
    expect(leaking.warnings.some((w) => w.kind === "secret")).toBe(true);
    expect("secretsClean" in leaking).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("fails on an empty answer and passes on a failure of the model", async () => {
    await expect(suggestText(async () => "  ", input())).rejects.toThrow();
    await expect(
      suggestText(async () => {
        throw new Error("offline");
      }, input()),
    ).rejects.toThrow("offline");
  });
});
