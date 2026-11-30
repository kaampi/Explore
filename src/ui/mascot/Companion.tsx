import type { ReactNode } from "react";
import { useTranslate, type TranslationKey } from "../i18n/LanguageProvider";
import { dismissIntro, MASCOT_NAMES, MASCOT_POSES, type Figure, type Mood } from "./mascot";
import { useMascot } from "./useMascot";
import "./mascot.css";

const MOOD_TEXT: Record<Mood, TranslationKey> = {
  thinking: "mcMoodThinking",
  idea: "mcMoodIdea",
  shrug: "mcMoodShrug",
  cheer: "mcMoodCheer",
};

/**
 * What the assistant says, as the guide and Storyboard show it. The same size and place whatever
 * the author has chosen, so nothing moves when it changes:
 *  - a figure: the picture for the state (`mood`), and the words in a bubble beside it;
 *  - "None": the same words in a calm box, without a picture;
 *  - "Show less help": nothing. The question, its hint and the examples are not this component's.
 * The words are plain text and are not read out as they change, so a screen reader does not break in
 * on the author. `quiet` tones it down while the author writes, in the same size and place.
 * `intro` shows the one-time "This is Kaamilla" line, once, to someone who has not touched the setting.
 */
export function Companion({
  mood,
  text,
  quiet = false,
  intro = true,
}: {
  mood: Mood;
  text: ReactNode;
  quiet?: boolean;
  intro?: boolean;
}) {
  const t = useTranslate();
  const { mascot, lessHelp, showIntro } = useMascot();
  if (lessHelp) return null;
  const className = ["companion", quiet ? "companion--quiet" : ""].filter(Boolean).join(" ");
  if (mascot === "none")
    return (
      <div className={className} data-companion="none">
        <div className="companion__note">{text}</div>
      </div>
    );
  const figure: Figure = mascot;
  const name = MASCOT_NAMES[figure];
  return (
    <div className={className} data-companion={figure} data-mood={mood}>
      <img
        className="companion__figure"
        src={MASCOT_POSES[figure][mood]}
        alt={`${name}, ${t(MOOD_TEXT[mood])}`}
      />
      <div className="companion__bubbles">
        <div className="companion__bubble">{text}</div>
        {intro && showIntro && (
          <div className="companion__bubble companion__bubble--intro">
            <p>{t("mcIntro")}</p>
            <button type="button" onClick={dismissIntro}>
              {t("mcIntroOk")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
