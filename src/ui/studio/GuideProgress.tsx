import {
  outstandingQuestions,
  type GuideInterview,
  type GuideQuestion,
} from "../../library/guideInterview";
import { useTranslate } from "../i18n/LanguageProvider";

const steps = [
  ["idea", "cgStepIdea"],
  ["role", "cgStepRole"],
  ["place", "cgStepPlace"],
  ["arrival", "cgStepArrival"],
  ["action", "cgStepAction"],
  ["outcome", "cgStepOutcome"],
] as const;

export function GuideProgress({
  draft,
  ready,
  reviewing,
  disabled,
  focus,
}: {
  draft: GuideInterview;
  ready: boolean;
  reviewing: boolean;
  disabled: boolean;
  focus: (question: GuideQuestion) => void;
}) {
  const t = useTranslate();
  const missing = outstandingQuestions(draft, "opening");
  const hasAction = draft.choices.some(({ label }) => label.trim());
  return (
    <nav className="guide-progress" aria-label={t("cgSteps")}>
      <ol>
        {steps.map(([question, label], index) => {
          const active = !reviewing && draft.question === question;
          const deferred = draft.deferred.includes(question);
          const complete =
            question === "idea"
              ? Boolean(draft.premise.trim())
              : !missing.includes(question) && (question !== "outcome" || hasAction);
          const state = active
            ? "current"
            : complete
              ? "complete"
              : deferred
                ? "deferred"
                : "upcoming";
          const status =
            state === "complete"
              ? t("cgStepComplete")
              : state === "deferred"
                ? t("cgStepDeferred")
                : undefined;
          const content = (
            <>
              <span className="guide-step-marker" aria-hidden="true">
                {state === "complete" ? "✓" : state === "deferred" ? "○" : index + 1}
              </span>
              <span>
                {t(label)}
                {status && <span className="visually-hidden">, {status}</span>}
              </span>
            </>
          );
          return (
            <li key={question} data-status={state} aria-current={active ? "step" : undefined}>
              {!active && (complete || deferred) ? (
                <button type="button" disabled={disabled} onClick={() => focus(question)}>
                  {content}
                </button>
              ) : (
                <span className="guide-step-label">{content}</span>
              )}
            </li>
          );
        })}
        <li data-status={ready ? "complete" : "upcoming"}>
          <span className="guide-step-label">
            <span className="guide-step-marker" aria-hidden="true">
              {ready ? "✓" : "▶"}
            </span>
            {t("cgStepPlay")}
          </span>
        </li>
      </ol>
      {ready && <p>{t("cgOpeningReady")}</p>}
    </nav>
  );
}
