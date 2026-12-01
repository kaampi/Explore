/**
 * One way to ask for a text suggestion, for the guide ("Utveckla med AI", "Föreslå en öppning") and for
 * Storyboard ("Utveckla texten"). See docs/guide-look.sv.md, "Utveckla med AI". The function builds what
 * the model is told, cleans its answer and checks the result. It does not call a model: the caller
 * brings `ask`, so each place keeps its own connection and its own saving. Nothing here is ever
 * used without the author choosing it.
 */

import { contentRuleFor, type AdultContentRating } from "./contentRating";

export type SuggestionLanguage = "sv" | "en" | "nb";

export type SuggestionInput = {
  /** Which field the text will stand in, in words: "the first impression of the place". */
  field: string;
  /** Who reads it. Secrets are about the author, so a text for the player must never carry them. */
  reader: "player" | "author";
  /** What the author has written so far. Empty means a first suggestion. */
  draft: string;
  /**
   * The author's own notes that the player must never learn. For a text the player reads they are
   * NOT sent to the model: it only gets what the player may know (`context` and `known`), so it cannot
   * hand a secret back. They are still used here, to check the answer. Send them (marked as
   * secrets, with a ban) only when `shareSecrets` is set, for a text only the author reads.
   */
  secrets: string[];
  /**
   * Send the notes to the model, marked as secrets. Only for a text that the author alone reads
   * (`reader: "author"`); for a text the player reads it is ignored, so a notes field can never
   * reach the model by mistake. Default: off.
   */
  shareSecrets?: boolean;
  /** What exists in the scene. A suggestion may name only these. */
  known: { people: string[]; items: string[]; places: string[] };
  /** Safe background to build on: the idea, the place, who the player is. */
  context: string[];
  /** A short wish for this try, such as "more everyday". */
  wish?: string;
  /** Earlier suggestions this time, so that the next one is different. */
  previous?: string[];
  language: SuggestionLanguage;
  /** Missing counts as "general": the model is told not to write adult content. */
  contentRating?: AdultContentRating;
};

export type SuggestionMessages = { system: string; user: string };

const LANGUAGE_NAME: Record<SuggestionLanguage, string> = {
  sv: "Swedish",
  en: "English",
  nb: "Norwegian Bokmål",
};

/** Notes reach the model only when asked for, and never in a text the player reads. */
const sharesSecrets = (input: SuggestionInput) =>
  input.shareSecrets === true && input.reader === "author";

const bullets = (lines: string[]) => lines.map((line) => `- ${line}`).join("\n");

/**
 * What the model is told. It says which field the text stands in and who reads it, marks the
 * author's notes as secrets that must not appear, and forbids what lies ahead in the story from
 * happening already. The secrets are never mixed into the context lines.
 */
export function suggestionMessages(input: SuggestionInput): SuggestionMessages {
  const reader =
    input.reader === "player"
      ? "The text is read by the player while they play. They know nothing of the author's notes."
      : "The text is read by the author.";
  const system = [
    "You help an author write one short text for an interactive story.",
    `Write in ${LANGUAGE_NAME[input.language]}. Answer with the text only: no title, no quotation marks, no explanation.`,
    `The text stands in this field: ${input.field}.`,
    reader,
    "Rules:",
    "- Keep it short, in plain words, as if telling it to the player.",
    "- Name only the people, things and places that are listed as existing in the scene.",
    "- Nothing that lies ahead in the story may happen yet. Show a person's state, not the choice the player has not made.",
    "- Use only what is listed here. Do not invent facts about who anyone really is or what they hide.",
    ...(contentRuleFor(input.contentRating) ? [`- ${contentRuleFor(input.contentRating)}`] : []),
    ...(sharesSecrets(input)
      ? [
          "- The author's secrets are for the author only. Never state them, hint at them or name them in the text.",
        ]
      : []),
  ].join("\n");
  const parts: string[] = [];
  if (input.context.length > 0)
    parts.push(`Background you may build on:\n${bullets(input.context)}`);
  const known = [
    ...input.known.people.map((name) => `person: ${name}`),
    ...input.known.items.map((name) => `thing: ${name}`),
    ...input.known.places.map((name) => `place: ${name}`),
  ];
  parts.push(`Exists in the scene:\n${known.length ? bullets(known) : "- nothing named yet"}`);
  if (sharesSecrets(input) && input.secrets.length > 0)
    parts.push(
      `AUTHOR'S SECRETS (never reveal, hint at or name these in the text):\n${bullets(input.secrets)}`,
    );
  parts.push(
    input.draft.trim()
      ? `The author's draft, to develop and improve:\n${input.draft.trim()}`
      : "The field is empty. Suggest a first text.",
  );
  if (input.wish?.trim()) parts.push(`Wish for this try: ${input.wish.trim()}`);
  if (input.previous?.length)
    parts.push(`Earlier suggestions, make this one different:\n${bullets(input.previous)}`);
  return { system, user: parts.join("\n\n") };
}

/** The model's answer as a text: without quotation marks, markdown fences or a lead-in line. */
export function cleanSuggestion(raw: string): string {
  let text = raw.trim();
  text = text.replace(/^```[a-z]*\n?|\n?```$/gi, "").trim();
  text = text.replace(/^(?:here(?:'s| is)[^\n:]*:|förslag:|forslag:|suggestion:)\s*/i, "").trim();
  const quoted = /^[“"”«](.*)[“"”»]$/s.exec(text);
  if (quoted) text = quoted[1]!.trim();
  return text.slice(0, 2000);
}

export type SuggestionWarning =
  { kind: "secret"; words: string[] } | { kind: "unknown-name"; name: string };

const STOP = new Set(
  "the and that with from there their about which would could något någon sitt sina från över under efter bakom detta dessa alltid också redan ingen inget noen noe alltid".split(
    " ",
  ),
);
const wordsOf = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]{6,}/gu) ?? []).filter((word) => !STOP.has(word));

/** The names of those who exist, in lower case, for a loose match. */
function knownNames(known: SuggestionInput["known"]) {
  return [...known.people, ...known.items, ...known.places].map((name) => name.toLowerCase());
}

/**
 * Checks a suggestion against the scene and the notes. It can only catch what is plainly there:
 *  - a distinctive word from the author's secrets that appears in the text;
 *  - a name, a capitalised word in the middle of a sentence, that is not someone or something in the scene.
 * What lies ahead in the story is harder to see; there the rule in the prompt holds, and the author
 * decides, since nothing is used until they choose it. A check that finds nothing is not a promise
 * that nothing is given away, so nothing here ever says so.
 */
export function suggestionWarnings(
  text: string,
  input: Pick<SuggestionInput, "secrets" | "known">,
): SuggestionWarning[] {
  const warnings: SuggestionWarning[] = [];
  // A whole note, or a sentence of one, that is in the text word for word, however short it is.
  const flat = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const flatText = ` ${flat(text)} `;
  const phrases = input.secrets
    .flatMap((note) => [note, ...note.split(/(?<=[.!?…])\s+|\n+/)])
    .map(flat)
    .filter((phrase) => phrase.split(" ").length >= 2);
  const copied = [...new Set(phrases)].filter((phrase) => flatText.includes(` ${phrase} `));
  const secretWords = new Set(input.secrets.flatMap(wordsOf));
  const present = [...new Set(wordsOf(text))].filter((word) => secretWords.has(word));
  // A word that is already part of a longer match is not listed twice.
  const all = [...new Set([...copied, ...present])];
  const found = all.filter((item) => !all.some((other) => other !== item && other.includes(item)));
  if (found.length > 0) warnings.push({ kind: "secret", words: found });
  const names = knownNames(input.known);
  const known = (word: string) => names.some((name) => name.includes(word) || word.includes(name));
  const seen = new Set<string>();
  for (const sentence of text.split(/(?<=[.!?…])\s+/)) {
    const tokens = sentence.split(/\s+/).slice(1);
    for (const token of tokens) {
      const word = token.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
      if (!/^\p{Lu}\p{Ll}{2,}$/u.test(word)) continue;
      const lower = word.toLowerCase();
      if (seen.has(lower) || known(lower)) continue;
      seen.add(lower);
      warnings.push({ kind: "unknown-name", name: word });
    }
  }
  return warnings;
}

export type Suggestion = {
  text: string;
  warnings: SuggestionWarning[];
};

/**
 * Asks for one suggestion. `ask` sends the messages to a model and gives back its answer; it may
 * throw. An empty answer is an error too, and the author's text is then left as it was.
 */
export async function suggestText(
  ask: (messages: SuggestionMessages) => Promise<string>,
  input: SuggestionInput,
): Promise<Suggestion> {
  const text = cleanSuggestion(await ask(suggestionMessages(input)));
  if (!text) throw new Error("The model gave no text.");
  const warnings = suggestionWarnings(text, input);
  return { text, warnings };
}
