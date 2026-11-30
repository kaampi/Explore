import type { GuideInterview } from "./guideInterview";

type Choice = GuideInterview["choices"][number];

/** A choice that holds something more than its name: an outcome, or a link to a later scene. */
export function choiceHasContent(choice: Choice): boolean {
  return choice.outcome.trim() !== "" || choice.targetSceneId.trim() !== "";
}

/**
 * Taking a choice out of the guide's draft. Only the list of choices changes: no scene and no other
 * choice is touched, so a later scene the choice pointed to stays in the draft. `next` is the choice
 * to show in its place in the outcome step: the one that followed it, else the one before, else none.
 */
export function withoutChoice(
  choices: Choice[],
  id: string,
): { choices: Choice[]; next: string | undefined } {
  const index = choices.findIndex((choice) => choice.id === id);
  if (index < 0) return { choices, next: undefined };
  const rest = choices.filter((choice) => choice.id !== id);
  const after = rest[index] ?? rest[index - 1];
  return { choices: rest, next: after?.id };
}
