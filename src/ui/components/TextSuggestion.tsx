import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslate } from "../i18n/LanguageProvider";
import {
  suggestText,
  suggestionWarnings,
  type Suggestion,
  type SuggestionWarning,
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
 * connection (`ask`). The box never writes by itself: "Use the suggestion" is the only way text reaches
 * the author's field, through `onUse`. "Edit the suggestion" opens a copy in the box, which the author
 * can change; the field and what is saved stay as they were until Use. Escape and "Keep my text" leave.
 */

type Status = "closed" | "loading" | "ready" | "failed";

export type TextSuggestionOptions = {
  /** Sends the messages to a model and gives back its answer. */
  ask: (messages: SuggestionMessages) => Promise<string>;
  /** What the field is, read when a suggestion is asked for. */
  input: () => Omit<SuggestionInput, "wish" | "previous">;
  /** "Use the suggestion", the suggestion as it is or the author's edited copy: the only call that writes. */
  onUse: (text: string) => void;
  /** "Keep my text", Escape: nothing changes. The caller may move focus back to the field. */
  onKeep?: () => void;
};

export function useTextSuggestion(options: TextSuggestionOptions) {
  const [status, setStatus] = useState<Status>("closed");
  const [suggestion, setSuggestion] = useState<Suggestion>();
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState("");
  const lastInput = useRef<Omit<SuggestionInput, "wish" | "previous">>();
  const previous = useRef<string[]>([]);
  const latest = useRef(options);
  latest.current = options;
  // A newer ask wins: an answer that arrives after the box was closed or asked again is dropped.
  const ticket = useRef(0);

  const request = useCallback(async (wish?: string) => {
    const mine = ++ticket.current;
    setStatus("loading");
    const base = latest.current.input();
    lastInput.current = base;
    setDraft(base.draft);
    setEditing(false);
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
    setEditing(false);
  }, []);

  const warnings: SuggestionWarning[] =
    editing && lastInput.current
      ? suggestionWarnings(edited, lastInput.current)
      : (suggestion?.warnings ?? []);
  return {
    status,
    suggestion,
    draft,
    editing,
    /** The author's copy of the suggestion while editing. */
    edited,
    setEdited,
    /** What the check found in what would be used: the suggestion, or the copy as edited so far. */
    warnings,
    open: status !== "closed",
    /** The button: asks for a first suggestion. */
    start: () => {
      previous.current = [];
      void request();
    },
    /** "Another suggestion", with a short wish if the author picked one. */
    another: (wish?: string) => void request(wish),
    /** "Edit the suggestion": a copy opens in the box. Nothing is written. */
    edit: () => {
      if (!suggestion) return;
      setEdited(suggestion.text);
      setEditing(true);
    },
    /** "Use the suggestion": the only call that writes, with the copy if one was edited. */
    use: () => {
      const text = (editing ? edited : suggestion?.text)?.trim();
      if (!text) return;
      close();
      latest.current.onUse(text);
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
  fieldLabel,
}: {
  controller: ReturnType<typeof useTextSuggestion>;
  /** The name of the field, for the name of the dialog. */
  fieldLabel?: string;
}) {
  const t = useTranslate();
  const { mascot, lessHelp } = useMascot();
  const { status, suggestion, draft, editing, warnings } = controller;
  const dialog = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLTextAreaElement>(null);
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

  // Editing starts with focus in the copy.
  useEffect(() => {
    if (editing) copy.current?.focus();
  }, [editing]);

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
          {editing ? (
            <textarea
              ref={copy}
              className="text-suggestion__copy"
              aria-label={t("mcYourVersion")}
              rows={6}
              value={controller.edited}
              onChange={(event) => controller.setEdited(event.target.value)}
            />
          ) : (
            <blockquote className="text-suggestion__text">{suggestion.text}</blockquote>
          )}
          {draft.trim() !== "" && (
            <p className="text-suggestion__draft">
              <small>{t("mcYourDraft")}</small> {draft}
            </p>
          )}
          {warnings.length > 0 && (
            <ul className="text-suggestion__checks">
              {warnings.map((warning) => (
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
          )}
        </>
      )}
      {!editing && (
        <div className="text-suggestion__wishes">
          <button
            type="button"
            disabled={status === "loading"}
            onClick={() => controller.another()}
          >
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
      )}
      <div className="text-suggestion__actions">
        <button
          type="button"
          className="text-suggestion__primary"
          disabled={status !== "ready" || (editing && controller.edited.trim() === "")}
          onClick={controller.use}
        >
          {t("mcUse")}
        </button>
        {!editing && (
          <button type="button" disabled={status !== "ready"} onClick={controller.edit}>
            {t("mcEdit")}
          </button>
        )}
        <button type="button" onClick={controller.keep}>
          {t("mcKeep")}
        </button>
      </div>
    </div>
  );
}
