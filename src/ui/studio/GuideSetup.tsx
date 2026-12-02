import { useState } from "react";
import { bundledRulesetCover } from "../../library/genreRulesets";
import type { GuideInterview } from "../../library/guideInterview";
import type { RulesetTemplate, VoiceTemplate } from "../../library/LibrarySchema";
import { suggestedRulesetId, suggestedVoiceId, type SetupMemory } from "../../library/guideSetup";
import {
  copyOfImageStyle,
  imageStyleById,
  imageStyleExample,
  imageStyles,
} from "../../library/imageStyles";
import { styleSuggestion, suggestedStyleId } from "../../library/guideSetup";
import { GuideStylePicker, useGroupName } from "./GuideStylePicker";
import { useTranslate } from "../i18n/LanguageProvider";
import { Companion } from "../mascot/Companion";
import { Button } from "../components/Button";

const OTHER = "__other__";

type Language = GuideInterview["language"];
export type SetupMemoryStored = SetupMemory & { language?: Language | undefined };

/** The answers of the screen, as the guide keeps them. */
export type SetupAnswers = Pick<
  GuideInterview,
  "rulesetId" | "voiceId" | "genre" | "language" | "contentRating" | "imageStyle"
>;

/**
 * "About the game": the first screen of the guide (docs/guide-setup.sv.md). Every question has an
 * answer from the start, so "Continue" works at once, and everything can be changed later from the
 * line in the header. The voice follows the type of game until the author chooses one.
 */
export function GuideSetup({
  draft,
  rulesets,
  voices,
  memory,
  disabled,
  reopened,
  done,
}: {
  draft: GuideInterview;
  rulesets: RulesetTemplate[];
  voices: VoiceTemplate[];
  memory: SetupMemoryStored;
  disabled: boolean;
  /** Opened again from the header: the button says "Done", and the first-time defaults are not applied. */
  reopened: boolean;
  done: (answers: SetupAnswers) => void;
}) {
  const t = useTranslate();
  const rulesetIds = rulesets.map(({ id }) => id);
  const voiceIds = voices.map(({ id }) => id);
  const initialRuleset = reopened
    ? draft.rulesetId
    : (draft.rulesetId ?? suggestedRulesetId(rulesetIds, memory));
  const [ruleset, setRuleset] = useState<string | undefined>(initialRuleset);
  const [other, setOther] = useState(draft.genre ?? "");
  const [otherChosen, setOtherChosen] = useState(
    reopened ? !draft.rulesetId && !!draft.genre : initialRuleset === undefined,
  );
  const [voice, setVoice] = useState<string | undefined>(
    reopened ? draft.voiceId : suggestedVoiceId(initialRuleset, memory, voiceIds),
  );
  const [voiceChosen, setVoiceChosen] = useState(reopened);
  const styleIds = imageStyles().map(({ id }) => id);
  const [style, setStyle] = useState<string | undefined>(
    reopened
      ? (draft.imageStyle?.origin?.styleId ?? draft.imageStyle?.id)
      : suggestedStyleId(initialRuleset, memory, styleIds),
  );
  const [styleChosen, setStyleChosen] = useState(reopened);
  const [picking, setPicking] = useState(false);
  const groupName = useGroupName();
  // Why this style is the one shown: only while it is still the suggestion, not once the author chose.
  const rulesetName = rulesets.find(({ id }) => id === (otherChosen ? undefined : ruleset))?.name;
  const { source } = styleSuggestion(otherChosen ? undefined : ruleset, memory, styleIds);
  const reason =
    styleChosen || !source || !rulesetName
      ? undefined
      : t(source === "remembered" ? "gsStyleRemembered" : "gsStyleSuggested", {
          ruleset: rulesetName,
        });
  const [mature, setMature] = useState(draft.contentRating === "mature");
  const [language, setLanguage] = useState<Language>(draft.language);

  const selectedRuleset = otherChosen ? undefined : ruleset;
  function chooseType(value: string) {
    const next = value === OTHER ? undefined : value;
    setOtherChosen(value === OTHER);
    setRuleset(next);
    if (!voiceChosen) setVoice(suggestedVoiceId(next, memory, voiceIds));
    if (!styleChosen) setStyle(suggestedStyleId(next, memory, styleIds));
  }
  function finish() {
    const genre = otherChosen ? other.trim() : "";
    const answers: SetupAnswers = {
      rulesetId: selectedRuleset,
      voiceId: voice,
      genre: genre || undefined,
      language,
      contentRating: mature ? "mature" : "general",
      imageStyle:
        style && imageStyleById(style) ? copyOfImageStyle(imageStyleById(style)!) : undefined,
    };
    done(answers);
  }

  return (
    <section className="guide-setup" aria-label={t("gsTitle")}>
      <Companion
        mood="thinking"
        text={<h2 className="guide-companion__question">{t("gsTitle")}</h2>}
        intro={false}
      />
      <p className="guide-muted">{t("gsAsk")}</p>
      <fieldset className="guide-setup__group">
        <legend>{t("gsType")}</legend>
        {rulesets.map(({ id, name }) => {
          const cover = bundledRulesetCover(id);
          return (
            <label key={id} className="guide-setup__choice">
              <input
                type="radio"
                name="setup-type"
                value={id}
                checked={!otherChosen && ruleset === id}
                disabled={disabled}
                onChange={() => chooseType(id)}
              />
              {cover && <img src={cover} alt="" width={40} height={40} />}
              <span>{name}</span>
            </label>
          );
        })}
        <label className="guide-setup__choice">
          <input
            type="radio"
            name="setup-type"
            value={OTHER}
            checked={otherChosen}
            disabled={disabled}
            onChange={() => chooseType(OTHER)}
          />
          <span>{t("gsOther")}</span>
        </label>
        <label className="guide-field">
          <span>{t("gsOtherLabel")}</span>
          <input
            value={other}
            maxLength={60}
            disabled={disabled || !otherChosen}
            onChange={(event) => setOther(event.target.value)}
          />
        </label>
      </fieldset>
      <fieldset className="guide-setup__group">
        <legend>{t("gsMature")}</legend>
        <label className="guide-setup__choice">
          <input
            type="radio"
            name="setup-mature"
            checked={!mature}
            disabled={disabled}
            onChange={() => setMature(false)}
          />
          <span>{t("gsNo")}</span>
        </label>
        <label className="guide-setup__choice">
          <input
            type="radio"
            name="setup-mature"
            checked={mature}
            disabled={disabled}
            onChange={() => setMature(true)}
          />
          <span>{t("gsYes")}</span>
        </label>
        <p className="guide-muted">{t("gsMatureHelp")}</p>
      </fieldset>
      <label className="guide-field">
        <span>{t("gsLanguage")}</span>
        <select
          value={language}
          disabled={disabled}
          onChange={(event) => setLanguage(event.target.value as Language)}
        >
          <option value="en">{t("gsLangEn")}</option>
          <option value="sv">{t("gsLangSv")}</option>
          <option value="nb">{t("gsLangNb")}</option>
        </select>
      </label>
      <label className="guide-field">
        <span>{t("gsVoice")}</span>
        <select
          value={voice ?? ""}
          disabled={disabled}
          onChange={(event) => {
            setVoice(event.target.value || undefined);
            setVoiceChosen(true);
          }}
        >
          <option value="">{t("gsVoiceDefault")}</option>
          {voices.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="guide-setup__group">
        <legend>{t("gsStyle")}</legend>
        <div className="guide-setup__style">
          {style && imageStyleById(style) ? (
            <>
              <img src={imageStyleExample(style)} alt="" width={96} height={54} />
              <span>
                <strong>{imageStyleById(style)!.name}</strong>
                <small className="guide-muted"> · {groupName(imageStyleById(style)!.group)}</small>
              </span>
            </>
          ) : (
            <span>{t("gsStyleNone")}</span>
          )}
        </div>
        {/* The line keeps its place when there is nothing to say, so nothing below it moves. */}
        <p className="guide-muted guide-setup__reason">{reason ?? "\u00a0"}</p>
        <div className="guide-buttons">
          <button
            type="button"
            disabled={disabled}
            aria-expanded={picking}
            onClick={() => setPicking(!picking)}
          >
            {picking ? t("gsStyleClose") : t("gsStyleChange")}
          </button>
          <button
            type="button"
            disabled={disabled || style === undefined}
            onClick={() => {
              setStyle(undefined);
              setStyleChosen(true);
            }}
          >
            {t("gsStyleNone")}
          </button>
        </div>
        {picking && (
          <GuideStylePicker
            value={style}
            disabled={disabled}
            onChange={(chosen) => {
              setStyle(chosen.id);
              setStyleChosen(true);
            }}
          />
        )}
      </fieldset>
      <Button type="button" disabled={disabled} onClick={finish}>
        {reopened ? t("gsDone") : t("gsContinue")}
      </Button>
    </section>
  );
}
