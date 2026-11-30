import { useEffect, useRef } from "react";
import { OllamaProvider } from "@llm/providers/OllamaProvider";
import { OpenAICompatibleProvider } from "@llm/providers/OpenAICompatibleProvider";
import {
  arrivalChange,
  arrivalSuggestionInput,
} from "../../library/examples/guideArrivalSuggestion";
import type { GuideInterview } from "../../library/guideInterview";
import { callProvider, type Provider } from "../../session/encounterAI";
import { SuggestButton, TextSuggestion, useTextSuggestion } from "../components/TextSuggestion";
import { useOptionalConnection } from "../connection/ConnectionProvider";
import { initialModel, installedModelName } from "../connection/connection";
import { useTranslate } from "../i18n/LanguageProvider";
import type { EditGuide } from "./GuidePlanEditor";

type Props = { draft: GuideInterview; edit: EditGuide; fieldId: string };

export function GuideArrivalSuggestion(props: Props) {
  const connection = useOptionalConnection();
  if (!connection || connection.discovery.state === "unavailable") return null;
  const { backend, baseUrl, discovery, preferredModel } = connection;
  const model = installedModelName(
    initialModel(preferredModel, discovery.models),
    discovery.models,
  );
  if (!model) return null;

  const provider =
    backend === "strata"
      ? new OpenAICompatibleProvider({ model, baseUrl })
      : new OllamaProvider({ model });
  return (
    <ArrivalSuggestionControl
      key={JSON.stringify([backend, baseUrl, model])}
      {...props}
      provider={provider}
    />
  );
}

function ArrivalSuggestionControl({
  draft,
  edit,
  fieldId,
  provider,
}: Props & { provider: Provider }) {
  const t = useTranslate();
  const request = useRef<AbortController>();
  useEffect(() => () => request.current?.abort(), []);

  const suggestion = useTextSuggestion({
    input: () => arrivalSuggestionInput(draft),
    ask: async ({ system, user }) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      try {
        const result = await callProvider(
          provider,
          {
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
            maxTokens: 450,
          },
          { timeoutMs: 120_000, maxChars: 2000, signal: controller.signal },
        );
        if (result.status !== "ok" || result.finishReason !== "stop")
          throw new Error("The opening suggestion did not complete.");
        return result.text;
      } finally {
        if (request.current === controller) request.current = undefined;
      }
    },
    onUse: (text) => {
      edit(arrivalChange(draft, text));
      document.getElementById(fieldId)?.focus();
    },
    onKeep: () => request.current?.abort(),
  });

  return (
    <>
      <SuggestButton draft={draft.opening.arrival} onClick={suggestion.start} />
      <TextSuggestion controller={suggestion} fieldLabel={t("cgArrival")} />
    </>
  );
}
