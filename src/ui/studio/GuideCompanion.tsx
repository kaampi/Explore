import { useEffect, useRef, useState, type Ref } from "react";
import { companionLine, type CompanionLine } from "../../library/guideCompanion";
import type { GuideInterview, GuideQuestion } from "../../library/guideInterview";
import { useTranslate, type TranslationKey } from "../i18n/LanguageProvider";
import { Companion } from "../mascot/Companion";
import { dismissIntro } from "../mascot/mascot";
import { useMascot } from "../mascot/useMascot";

type T = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** The words of a line, in the author's language and with their own names. At most two sentences. */
export function companionText(t: T, line: CompanionLine): string {
  const player = line.names.name || t("gcThePlayer");
  const place = line.names.place || t("gcThePlace");
  const { question: q, state } = line;
  const values = { player, place };
  if (state === "failed") return t("gcFailed");
  if (state === "skipped") return t("gcSkipped");
  if (state === "previewed") return t("gcPreviewed");
  if (state === "written-preview") return t("gcWrittenPreview");
  if (state === "written")
    return q === "role"
      ? t("gcWrittenRole", values)
      : q === "place"
        ? t("gcWrittenPlace", values)
        : t("gcWritten");
  // Nothing written yet: the assistant asks the question of the step, and has nothing to add.
  return "";
}

/**
 * The assistant at the top of the conversation column, in every step. She asks the question of the
 * step in her bubble, in place of the big heading (it is still the step's heading for a screen reader
 * and for focus), and adds a short line under it that follows what the author is doing (nothing written, written, previewed and back, skipped, failed),
 * and the picture follows the line. While they write she is toned down, in the same size and in the
 * same place, and the box keeps its height so that nothing moves when the line changes. With "None"
 * the same line is a calm box; with "Show less help" there is nothing, and the box is not there.
 */
export function GuideCompanion({
  draft,
  question,
  answer,
  action,
  title,
  headingRef,
  previewed,
  failed,
}: {
  draft: GuideInterview;
  question: GuideQuestion;
  /** The text being worked on: for the action and outcome steps, that action's or outcome's. */
  answer: string;
  /** The action the outcome step is about. */
  action?: string | undefined;
  /** The question of the step, in a whole sentence. The assistant asks it; it is also the heading. */
  title: string;
  headingRef: Ref<HTMLHeadingElement>;
  /** The text of the step that was previewed, for "previewed and back". */
  previewed?: { question: GuideQuestion; text: string } | undefined;
  failed: boolean;
}) {
  const t = useTranslate() as T;
  const { lessHelp, showIntro } = useMascot();
  const [quiet, setQuiet] = useState(false);
  const seen = useRef({ question, answer });
  // Toned down while the author writes: from a change in the text until a moment after the last one.
  // Arriving at a step, or going back to one, is not writing: the assistant is then at full strength.
  useEffect(() => {
    const before = seen.current;
    seen.current = { question, answer };
    if (before.question !== question || before.answer === answer) {
      setQuiet(false);
      return;
    }
    setQuiet(true);
    const id = setTimeout(() => setQuiet(false), 1200);
    return () => clearTimeout(id);
  }, [answer, question]);
  // Without the assistant the question is the heading, as it always was.
  if (lessHelp)
    return (
      <h2 ref={headingRef} tabIndex={-1}>
        {title}
      </h2>
    );
  const line = companionLine({
    draft,
    question,
    answer,
    failed,
    ...(action !== undefined ? { action } : {}),
    ...(previewed && previewed.question === question ? { previewedAnswer: previewed.text } : {}),
  });
  const nudge = companionText(t, line);
  return (
    <div className="guide-companion" data-state={line.state}>
      <Companion
        mood={line.mood}
        quiet={quiet}
        intro={false}
        text={
          <>
            <h2 ref={headingRef} tabIndex={-1} className="guide-companion__question">
              {title}
            </h2>
            {showIntro ? (
              // Once, to someone who never changed the setting: in the place of the line, under the question.
              <div className="guide-companion__intro">
                <p>{t("mcIntro")}</p>
                <button type="button" onClick={dismissIntro}>
                  {t("mcIntroOk")}
                </button>
              </div>
            ) : (
              nudge && <p className="guide-companion__nudge">{nudge}</p>
            )}
          </>
        }
      />
    </div>
  );
}
