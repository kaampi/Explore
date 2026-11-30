import type { ChangeEvent } from "react";
import { useTranslate } from "../i18n/LanguageProvider";
import { newGuideScene, type GuideInterview } from "../../library/guideInterview";
import { GuideText, PlaceFields, type EditGuide, type InterviewLibrary } from "./GuidePlanEditor";

const NEW_SCENE = "__new-scene__";

/**
 * "Does this lead to a new scene?", under the outcome. The answer is written to the action's
 * `targetSceneId`, the same field as "Go to a later scene" in the plan, so the two always show the
 * same thing. A new scene is a draft in `draft.later` with its place and first impression asked for
 * right here: both are needed before it can be played.
 */
export function GuideNextScene({
  draft,
  choice,
  library,
  edit,
}: {
  draft: GuideInterview;
  choice: GuideInterview["choices"][number];
  library: InterviewLibrary;
  edit: EditGuide;
}) {
  const t = useTranslate();
  const sceneName = (scene: GuideInterview["later"][number], index: number) =>
    scene.name.trim() || scene.place.name.trim() || `${t("cgLaterScene")} ${index + 1}`;
  const target = draft.later.find(({ id }) => id === choice.targetSceneId);
  const withTarget = (targetSceneId: string) =>
    draft.choices.map((row) => (row.id === choice.id ? { ...row, targetSceneId } : row));
  const change = (patch: Partial<GuideInterview["later"][number]>) =>
    edit({
      later: draft.later.map((row) =>
        row.id === choice.targetSceneId ? { ...row, ...patch } : row,
      ),
    });
  function choose(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;
    if (value === NEW_SCENE) {
      const scene = newGuideScene();
      edit({ later: [...draft.later, scene], choices: withTarget(scene.id) });
    } else edit({ choices: withTarget(value) });
  }
  const complete = !!target && target.place.name.trim() !== "" && target.arrival.trim() !== "";
  return (
    <div className="guide-next-scene">
      <label className="guide-field">
        <span>{t("cgLeadsToScene")}</span>
        <select aria-label={t("cgLeadsToScene")} value={choice.targetSceneId} onChange={choose}>
          <option value="">{t("cgStaysHere")}</option>
          {draft.later.map((scene, index) => (
            <option key={scene.id} value={scene.id}>
              {sceneName(scene, index)}
            </option>
          ))}
          {choice.targetSceneId && !target && (
            <option value={choice.targetSceneId}>{t("cgMissingDestination")}</option>
          )}
          <option value={NEW_SCENE}>{t("cgNewScene")}</option>
        </select>
      </label>
      {target && (
        <>
          <PlaceFields
            id={`guide-${target.id}-place`}
            place={target.place}
            library={library}
            change={(place) => change({ place })}
            compact
          />
          <GuideText
            id={`guide-${target.id}-arrival`}
            label={t("cgStepArrival")}
            value={target.arrival}
            multiline
            change={(arrival) => change({ arrival })}
          />
          {!complete && <p className="guide-muted">{t("cgNewSceneHelp")}</p>}
        </>
      )}
    </div>
  );
}
