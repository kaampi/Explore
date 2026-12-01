import { describe, expect, it } from "vitest";
import { EventLog } from "../../src/events/EventLog";
import { LLMAdapter } from "../../src/llm/LLMAdapter";
import type { CompletionRequest, LLMProvider, StreamChunk } from "../../src/llm/types";
import { GENERAL_CONTENT_RULE } from "../../src/library/contentRating";
import {
  emptyCampaignScene,
  newCampaignTemplate,
  type CampaignTemplate,
} from "../../src/library/LibrarySchema";
import {
  exampleCharacterTemplate,
  examplePlaceTemplate,
  exampleRealmDunbaar,
} from "../../src/library/exampleTemplates";
import { sessionFromCampaignScene } from "../../src/session/campaignStart";
import { SessionEngine } from "../../src/session/SessionEngine";
import { StateEngine } from "../../src/state/StateEngine";

/** A scene with no encounter: it is played as a conversation. */
function conversation(rating: CampaignTemplate["contentRating"]) {
  const place = examplePlaceTemplate();
  const emma = exampleCharacterTemplate();
  const campaign = newCampaignTemplate({
    name: "The Aurora Room",
    startPrompt: "A hidden jazz bar in a quiet city.",
    realmId: place.realmId,
    people: [{ characterId: emma.id, stats: {} }],
    scenes: [
      {
        ...emptyCampaignScene(),
        placeId: place.id,
        people: [
          {
            characterId: emma.id,
            position: "behind the bar",
            mood: "reserved",
            clothing: "an apron",
            holding: "",
            trust: "20",
            familiarity: "10",
          },
        ],
      },
    ],
    ...(rating ? { contentRating: rating } : {}),
  });
  const result = sessionFromCampaignScene(
    {
      campaign,
      scene: campaign.scenes[0]!,
      places: [place],
      realms: [exampleRealmDunbaar()],
      characters: [emma],
      objects: [],
      voices: [],
      rulesets: [],
    },
    "rating-conversation",
  );
  if (!result.ok) throw new Error(result.reason);
  return { session: result.session, speaker: Object.keys(result.session.characters)[0]! };
}

/** What the model is told in a turn. */
async function told(session: ReturnType<typeof conversation>["session"], speaker: string) {
  const requests: CompletionRequest[] = [];
  const provider: LLMProvider = {
    name: "recorder",
    capabilities: { streaming: true, structuredOutput: true, cancellation: true },
    async *streamCompletion(request: CompletionRequest): AsyncGenerator<StreamChunk> {
      requests.push(request);
      yield { type: "text_delta", text: "Hello." };
      yield { type: "done", finishReason: "stop" };
    },
  };
  const log = new EventLog();
  const engine = new SessionEngine(
    new StateEngine(session, log),
    new LLMAdapter({ primary: provider }),
    log,
    () => [],
  );
  await engine.runTurn("t1", speaker, "Hello");
  expect(requests.length).toBeGreaterThan(0);
  return requests.map((r) => r.messages.map((m) => m.content).join("\n")).join("\n");
}

describe("a scene played as a conversation is told what the adventure allows", () => {
  it("carries the adventure's rating on the session", () => {
    expect(conversation("general").session.contentRating).toBe("general");
    expect(conversation("mature").session.contentRating).toBe("mature");
    // An adventure with no rating is general.
    expect(conversation(undefined).session.contentRating).toBe("general");
  });

  it("puts the instruction in what the model is told for general, and for a rating that is missing", async () => {
    const general = conversation("general");
    expect(await told(general.session, general.speaker)).toContain(GENERAL_CONTENT_RULE);
    // A play saved before the setting existed: it came from an adventure, so it is general.
    const older = conversation("general");
    delete older.session.contentRating;
    expect(await told(older.session, older.speaker)).toContain(GENERAL_CONTENT_RULE);
  });

  it("leaves the instruction out for mature", async () => {
    const mature = conversation("mature");
    expect(await told(mature.session, mature.speaker)).not.toContain(GENERAL_CONTENT_RULE);
  });

  it("does not add it to a one-off scene, which is no adventure", async () => {
    const { session, speaker } = conversation("general");
    delete session.campaignId;
    delete session.contentRating;
    expect(await told(session, speaker)).not.toContain(GENERAL_CONTENT_RULE);
  });
});
