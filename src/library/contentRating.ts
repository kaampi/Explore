/**
 * The instruction against adult content, for every model call made for an adventure
 * (docs/guide-setup.sv.md, question 2). "general" is the default: a missing rating means "general", so
 * an adventure made before the setting existed never gets adult suggestions. It is an instruction,
 * not a guarantee: a model that does not follow instructions can still write it, which is why
 * the author always sees a suggestion before it is used (and why play with AI says no more than this).
 */
export type AdultContentRating = "general" | "mature" | undefined;

export const GENERAL_CONTENT_RULE =
  "Keep everything suitable for a general audience. Do not write or suggest adult content, whatever the model would otherwise allow.";

/** The line to add to what the model is told: nothing when the author has allowed adult content. */
export function contentRuleFor(rating: AdultContentRating): string | undefined {
  return rating === "mature" ? undefined : GENERAL_CONTENT_RULE;
}
