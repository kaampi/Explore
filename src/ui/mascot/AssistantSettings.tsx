import { useTranslate } from "../i18n/LanguageProvider";
import {
  MASCOT_IDS,
  MASCOT_NAMES,
  MASCOT_POSES,
  setLessHelp,
  setMascot,
  type MascotId,
} from "./mascot";
import { useMascot } from "./useMascot";
import "./mascot.css";

/** "Assistent" in Settings: the same four choices as in Write, and "Show less help". */
export function AssistantSettings() {
  const t = useTranslate();
  const { mascot, lessHelp } = useMascot();
  const label = (id: MascotId) => (id === "none" ? t("mcAssistantNone") : MASCOT_NAMES[id]);
  return (
    <section className="assistant-settings" aria-labelledby="assistant-settings-title">
      <h3 className="sb-settings-column__title" id="assistant-settings-title">
        {t("mcAssistant")}
      </h3>
      <p className="assistant-settings__help">{t("mcAssistantHelp")}</p>
      <div
        className="assistant-settings__cards"
        role="radiogroup"
        aria-labelledby="assistant-settings-title"
      >
        {MASCOT_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={mascot === id}
            className="assistant-settings__card"
            onClick={() => setMascot(id)}
          >
            {id === "none" ? (
              <span className="assistant-settings__none" aria-hidden="true">
                ∅
              </span>
            ) : (
              <img src={MASCOT_POSES[id].thinking} alt="" />
            )}
            <span>{label(id)}</span>
          </button>
        ))}
      </div>
      <label className="assistant-settings__less">
        <input
          type="checkbox"
          checked={lessHelp}
          onChange={(event) => setLessHelp(event.target.checked)}
        />
        <span>
          {t("mcLessHelp")}
          <small>{t("mcLessHelpNote")}</small>
        </span>
      </label>
    </section>
  );
}
