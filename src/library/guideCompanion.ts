import type { GuideInterview, GuideQuestion } from "./guideInterview";

/**
 * What the assistant says in the guide, and how she looks, chosen from what the author is doing and
 * not only from which question is on the screen (docs/guide-look.sv.md, "Följeslagaren"). A line is a
 * question or a concrete next step, never a repetition of the instruction, and it uses the author's
 * own names. The words are in `LanguageProvider`; this only says which line, and which picture.
 */
export type CompanionMood = "thinking" | "cheer" | "shrug";

export type CompanionState =
  /** The author has written nothing of their own here yet. */
  | "fresh"
  /** They have written something here, and there is something to preview. */
  | "written-preview"
  /** They have written something here, and there is nothing to preview. */
  | "written"
  /** They previewed this text and came back: it can go on. */
  | "previewed"
  /** The step was skipped. */
  | "skipped"
  /** Something went wrong, for example that saving failed. */
  | "failed";

export type CompanionLine = {
  question: GuideQuestion;
  state: CompanionState;
  mood: CompanionMood;
  /** The author's own names, for the words: a person, the player, the place, the action. */
  names: { name: string; place: string; action: string; hasPerson: boolean };
};

/** The steps that have an opening to preview. */
export const PREVIEWED_QUESTIONS: GuideQuestion[] = ["arrival", "action", "outcome"];

/** What the author has written for a question: the text the line looks at. */
export function answerFor(draft: GuideInterview, question: GuideQuestion): string {
  switch (question) {
    case "idea":
      return draft.premise;
    case "direction":
      return draft.intention;
    case "role":
      return draft.role.name;
    case "place":
      return draft.opening.place.name;
    case "arrival":
      return draft.opening.arrival;
    case "action":
      return draft.choices.find(({ label }) => label.trim())?.label ?? "";
    case "outcome":
      return draft.choices.find(({ outcome }) => outcome.trim())?.outcome ?? "";
    case "world":
      return [
        draft.world.name,
        ...draft.people.map((p) => p.name),
        ...draft.items.map((i) => i.name),
      ].join(" ");
    case "future":
      return draft.later.map((scene) => `${scene.name}${scene.arrival}`).join(" ");
  }
}

export function companionLine(input: {
  draft: GuideInterview;
  question: GuideQuestion;
  /** The text of this step as it is now. Defaults to what `answerFor` finds. */
  answer?: string;
  /** The text the author previewed and came back from, for this step. */
  previewedAnswer?: string | undefined;
  failed?: boolean;
  /** The action the outcome step is about, if it is one. */
  action?: string;
}): CompanionLine {
  const { draft, question } = input;
  const answer = (input.answer ?? answerFor(draft, question)).trim();
  const names = {
    // A person from the author's answers, else the player's name, else nothing: the words say "the player".
    name: draft.people.find(({ name }) => name.trim())?.name.trim() ?? draft.role.name.trim(),
    hasPerson: draft.people.some(({ name }) => name.trim() !== ""),
    place: draft.opening.place.name.trim(),
    action: (input.action ?? draft.choices.find(({ label }) => label.trim())?.label ?? "").trim(),
  };
  let state: CompanionState;
  if (input.failed) state = "failed";
  else if (draft.deferred.includes(question) && answer === "") state = "skipped";
  else if (answer === "") state = "fresh";
  else if (!PREVIEWED_QUESTIONS.includes(question)) state = "written";
  else if (input.previewedAnswer !== undefined && input.previewedAnswer.trim() === answer)
    state = "previewed";
  else state = "written-preview";
  const mood: CompanionMood =
    state === "previewed"
      ? "cheer"
      : state === "skipped" || state === "failed"
        ? "shrug"
        : "thinking";
  return { question, state, mood, names };
}
