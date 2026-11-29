import { describe, expect, it } from "vitest";
import {
  arrivalChange,
  arrivalSuggestionInput,
  notesAsList,
} from "../../src/library/examples/guideArrivalSuggestion";
import { newGuideInterview, type GuideInterview } from "../../src/library/guideInterview";
import { suggestionMessages, suggestionWarnings } from "../../src/library/textSuggestion";

function draft(): GuideInterview {
  const base = newGuideInterview("sv");
  return {
    ...base,
    premise: "En fyr vid havet, en natt med storm",
    secrets: "Emma är en alv.\nHon bär halsbandet som öppnar dörren.",
    role: { name: "Fyrvaktaren", note: "" },
    people: [{ name: "Emma", note: "bartender" }],
    items: [{ name: "halsbandet", note: "" }],
    opening: {
      ...base.opening,
      name: "Värdshuset",
      arrival: "Det regnar på taket.",
      place: { name: "Aurorarummet", placeId: "place-1", cardId: "card-1" },
    },
  };
}

describe("the example that follows the guide's own draft", () => {
  it("reads the opening text, the idea and the people from the draft's real fields", () => {
    const input = arrivalSuggestionInput(draft());
    expect(input.draft).toBe("Det regnar på taket.");
    expect(input.reader).toBe("player");
    expect(input.language).toBe("sv");
    expect(input.known.people).toEqual(["Fyrvaktaren", "Emma"]);
    expect(input.known.items).toEqual(["halsbandet"]);
    expect(input.known.places).toEqual(["Aurorarummet", "Värdshuset"]);
    expect(input.context).toContain("En fyr vid havet, en natt med storm");
  });

  it("turns the notes, which are one string, into a list for the check", () => {
    expect(notesAsList("Emma är en alv.\nHon bär halsbandet som öppnar dörren.")).toEqual([
      "Emma är en alv.",
      "Hon bär halsbandet som öppnar dörren.",
    ]);
    expect(notesAsList("  ")).toEqual([]);
    expect(arrivalSuggestionInput(draft()).secrets).toEqual([
      "Emma är en alv.",
      "Hon bär halsbandet som öppnar dörren.",
    ]);
  });

  it("does not send the notes to the model, but still checks the answer against them", () => {
    const input = arrivalSuggestionInput(draft());
    const { user, system } = suggestionMessages({ ...input });
    expect(user + system).not.toMatch(/alv|halsbandet som öppnar/);
    expect(suggestionWarnings("Emma är en alv. Hon ler.", input)).toContainEqual({
      kind: "secret",
      words: ["emma är en alv"],
    });
  });

  it("Use changes the text of the opening and keeps the place and the rest of the opening", () => {
    const before = draft();
    const change = arrivalChange(before, "Regnet knackar mot rutan.");
    const after = { ...before, ...change };
    expect(after.opening.arrival).toBe("Regnet knackar mot rutan.");
    expect(after.opening.place).toEqual(before.opening.place);
    expect(after.opening.id).toBe(before.opening.id);
    expect(after.opening.name).toBe("Värdshuset");
    expect(after.premise).toBe(before.premise);
    expect(after.secrets).toBe(before.secrets);
    // Only `opening` is in the change, so nothing else in the draft is written.
    expect(Object.keys(change)).toEqual(["opening"]);
  });
});
