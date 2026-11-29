import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslate } from "../i18n/LanguageProvider";
import {
  suggestText,
  type Suggestion,
  type SuggestionInput,
  type SuggestionMessages,
} from "../../library/textSuggestion";
import { Companion } from "../mascot/Companion";
import { MASCOT_NAMES } from "../mascot/mascot";
import { useMascot } from "../mascot/useMascot";
import "./textSuggestion.css";

/**
 * The one box for AI text suggestions, shared by the guide ("Utveckla med AI") and Storyboard
 * ("Utveckla texten"). It opens on top of the page and pushes nothing aside. The caller brings the
 * connection (`ask`) and decides what "use" and "edit" do with the text; the box never writes by itself.
 */

type Status = "closed" | "loading" | "ready" | "failed";

export type TextSuggestionOptions = {
  /** Sends the messages to a model and gives back its answer. */
  ask: (messages: SuggestionMessages) => Promise<string>;
  /** What the field is, read when a suggestion is asked for. */
  input: () => Omit<SuggestionInput, "wish" | "previous">;
  /** "Use the suggestion": the caller puts it in the field and saves. */
  onUse: (text: string) => void;
  /** "Edit the suggestion": the caller puts it in the field and moves focus there. */
  onEdit: (text: string) => void;
  /** "Keep my text", Escape: nothing changes. The caller may move focus back to the field. */
  onKeep?: () => void;
};

export function useTextSuggestion(options: TextSuggestionOptions) {
  const [status, setStatus] = useState<Status>("closed");
  const [suggestion, setSuggestion] = useState<Suggestion>();
  const [draft, setDraft] = useState("");
  const previous = useRef<string[]>([]);
  const latest = useRef(options);
  latest.current = options;
  // A newer ask wins: an answer that arrives after the box was closed or asked again is dropped.
  const ticket = useRef(0);

  const request = useCallback(async (wish?: string) => {
    const mine = ++ticket.current;
    setStatus("loading");
    const base = latest.current.input();
    setDraft(base.draft);
    try {
      const answer = await suggestText(latest.current.ask, {
        ...base,
        ...(wish ? { wish } : {}),
        previous: previous.current,
      });
      if (mine !== ticket.current) return;
      previous.current = [...previous.current, answer.text].slice(-3);
      setSuggestion(answer);
      setStatus("ready");
    } catch {
      if (mine === ticket.current) setStatus("failed");
    }
  }, []);

  const close = useCallback(() => {
    ticket.current++;
    previous.current = [];
    setStatus("closed");
    setSuggestion(undefined);
  }, []);

  return {
    status,
    suggestion,
    draft,
    open: status !== "closed",
    /** The button: asks for a first suggestion. */
    start: () => {
      previous.current = [];
      void request();
    },
    /** "Another suggestion", with a short wish if the author picked one. */
    another: (wish?: string) => void request(wish),
    use: () => {
      const text = suggestion?.text;
      close();
      if (text) latest.current.onUse(text);
    },
    edit: () => {
      const text = suggestion?.text;
      close();
      if (text) latest.current.onEdit(text);
    },
    keep: () => {
      close();
      latest.current.onKeep?.();
    },
  };
}

/** The button that asks: its name follows whether the field is empty. */
export function SuggestButton({
  draft,
  onClick,
  disabled = false,
  emptyLabel,
  filledLabel,
}: {
  draft: string;
  onClick: () => void;
  disabled?: boolean;
  /** Replaces "✦ Suggest an opening" when the field is empty. */
  emptyLabel?: string;
  filledLabel?: string;
}) {
  const t = useTranslate();
  const empty = draft.trim() === "";
  return (
    <button type="button" className="text-suggest-button" disabled={disabled} onClick={onClick}>
      {empty ? (emptyLabel ?? t("mcSuggestOpening")) : (filledLabel ?? t("mcDevelop"))}
    </button>
  );
}

export function TextSuggestion({
  controller,
  hasSecrets,
  fieldLabel,
}: {
  controller: ReturnType<typeof useTextSuggestion>;
  /** Whether the author has notes marked as secrets. Then the box says whether they are safe. */
  hasSecrets: boolean;
  /** The name of the field, for the name of the dialog. */
  fieldLabel?: string;
}) {
  const t = useTranslate();
  const { mascot, lessHelp } = useMascot();
  const { status, suggestion, draft } = controller;
  const dialog = useRef<HTMLDivElement>(null);
  const before = useRef<Element | null>(null);
  const wasOpen = useRef(false);

  // Focus goes into the box when it opens, and back to where it was when it closes.
  useEffect(() => {
    if (controller.open && !wasOpen.current) {
      before.current = document.activeElement;
      dialog.current?.focus();
    }
    if (!controller.open && wasOpen.current) {
      const previous = before.current;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    }
    wasOpen.current = controller.open;
  }, [controller.open]);

  if (!controller.open) return null;
  const withFigure = mascot !== "none" && !lessHelp;
  const name = mascot === "none" ? "" : MASCOT_NAMES[mascot];
  const label = fieldLabel ? `${t("mcSuggestionTitle")}: ${fieldLabel}` : t("mcSuggestionTitle");
  const wishes = [t("mcWishEveryday"), t("mcWishWrong"), t("mcWishShorter")];
  return (
    <div
      ref={dialog}
      className="text-suggestion"
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          controller.keep();
        }
      }}
    >
      {withFigure ? (
        <Companion mood="idea" text={`${name}: ${t("mcWhatAbout")}`} intro={false} />
      ) : (
        <h2 className="text-suggestion__title">{t("mcSuggestionTitle")}</h2>
      )}
      {status === "loading" && <p className="text-suggestion__status">{t("mcWorking")}</p>}
      {status === "failed" && <p className="text-suggestion__status">{t("mcFailed")}</p>}
      {status === "ready" && suggestion && (
        <>
          <blockquote className="text-suggestion__text">{suggestion.text}</blockquote>
          {draft.trim() !== "" && (
            <p className="text-suggestion__draft">
              <small>{t("mcYourDraft")}</small> {draft}
            </p>
          )}
          <ul className="text-suggestion__checks">
            {hasSecrets && suggestion.secretsClean && <li>✓ {t("mcNoSecrets")}</li>}
            {suggestion.warnings.map((warning) => (
              <li
                key={warning.kind === "secret" ? "secret" : `name:${warning.name}`}
                className="text-suggestion__warning"
              >
                {warning.kind === "secret"
                  ? t("mcSecretWarn", { words: warning.words.join(", ") })
                  : t("mcUnknownName", { name: warning.name })}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="text-suggestion__wishes">
        <button type="button" disabled={status === "loading"} onClick={() => controller.another()}>
          {t("mcAnother")}
        </button>
        {wishes.map((wish) => (
          <button
            key={wish}
            type="button"
            className="text-suggestion__wish"
            disabled={status === "loading"}
            onClick={() => controller.another(wish)}
          >
            {wish}
          </button>
        ))}
      </div>
      <div className="text-suggestion__actions">
        <button
          type="button"
          className="text-suggestion__primary"
          disabled={status !== "ready"}
          onClick={controller.use}
        >
          {t("mcUse")}
        </button>
        <button type="button" disabled={status !== "ready"} onClick={controller.edit}>
          {t("mcEdit")}
        </button>
        <button type="button" onClick={controller.keep}>
          {t("mcKeep")}
        </button>
      </div>
    </div>
  );
}
