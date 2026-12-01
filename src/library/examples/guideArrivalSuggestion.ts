import type { GuideInterview } from "../guideInterview";
import type { SuggestionInput } from "../textSuggestion";

/**
 * An example of how the guide connects the first impression of the opening ("Första intrycket", the
 * `arrival` question) to the shared text suggestion (`useTextSuggestion`). It follows the guide's own
 * draft, `GuideInterview`: the text is `draft.opening.arrival`, and the author's notes are one string,
 * `draft.secrets`. The idea (`draft.premise`) stays out of what the model gets. It is checked by the compiler and by a test, so it
 * does not drift from the draft. Nothing here is used by the guide until the guide chooses to.
 */

/** The notes are one text. The check wants a list: one entry per line or sentence. */
export function notesAsList(notes: string): string[] {
  return notes
    .split(/\n+|(?<=[.!?…])\s+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * What to hand to `useTextSuggestion` as `input`. The notes ("Bara du vet") go in `secrets`, where they
 * are used to check the answer; they are not sent to the model, which only gets what the player may know.
 */
export function arrivalSuggestionInput(
  draft: GuideInterview,
): Omit<SuggestionInput, "wish" | "previous"> {
  const named = (names: string[]) => names.map((name) => name.trim()).filter(Boolean);
  const place = draft.opening.place.name.trim();
  return {
    field: "the first impression: what the player sees and hears when they come in",
    reader: "player",
    draft: draft.opening.arrival,
    secrets: notesAsList(draft.secrets),
    known: {
      people: named([draft.role.name, ...draft.people.map((person) => person.name)]),
      items: named(draft.items.map((item) => item.name)),
      places: named([place, draft.opening.name]),
    },
    // Only what the player may know: where they are and who they are. The idea (`draft.premise`) is
    // the author's and can hold a secret ("Emma is the chosen one"), so it is not sent.
    context: [
      place ? `The place: ${place}` : "",
      draft.role.name.trim() ? `The player is ${draft.role.name.trim()}` : "",
    ].filter((line) => line.trim() !== ""),
    language: draft.language,
    ...(draft.contentRating ? { contentRating: draft.contentRating } : {}),
  };
}

/**
 * What "Use the suggestion" changes in the guide: the text of the opening, and nothing else. The place,
 * the name and the id of the opening stay as they were. Give it to the guide's own `edit`, which saves.
 */
export function arrivalChange(draft: GuideInterview, text: string): Partial<GuideInterview> {
  return { opening: { ...draft.opening, arrival: text } };
}
