import { describe, expect, it } from "vitest";
import { EventLog } from "../../src/events/EventLog";
import { GENERAL_CONTENT_RULE } from "../../src/library/contentRating";
import { emptyCampaignPlayer } from "../../src/library/LibrarySchema";
import { connectedAdventureExample } from "../../src/library/playableCampaign";
import { syncAdventure } from "../../src/library/sceneSync";
import { innVisitExample } from "../../src/scenarios/innVisit";
import { startPlayableCampaign } from "../../src/session/adventureStart";
import type { Provider } from "../../src/session/encounterAI";
import { buildFreeReplyMessages, buildNarrateMessages } from "../../src/session/encounterPrompt";
import { populatePlace } from "../../src/session/residents";
import { startWorldExploration } from "../../src/session/worldStart";
import { StateEngine } from "../../src/state/StateEngine";
import type { Session } from "../../src/state/StateSchema";
import type { CompletionRequest, StreamChunk } from "../../src/llm/types";

function started(rating: "general" | "mature" | undefined) {
  const built = connectedAdventureExample();
  const rest = structuredClone(built.campaign);
  delete rest.contentRating;
  const campaign = syncAdventure(
    { ...rest, ...(rating ? { contentRating: rating } : {}) },
    { characters: built.characters, objects: built.objects, places: built.places, rulesets: [] },
  );
  return startPlayableCampaign(
    campaign,
    campaign.scenes[0]!,
    built.places,
    "rating",
    [built.realm],
    { characters: built.characters, rulesets: [] },
  );
}
const prompts = (session: Session) => {
  const actor = Object.values(session.encounter!.state.actors).find((a) => a.id !== "player")!;
  return [
    buildFreeReplyMessages(session, actor.id, "Hello", []),
    buildNarrateMessages(session, ["The door opens."], "The door opens."),
  ].map((messages) => messages.map((m) => m.content).join("\n"));
};

describe("a game played with AI is told not to write adult content, unless the author allowed it", () => {
  it("copies the adventure's rating into the game", () => {
    expect(started("general").adventure?.narration?.contentRating).toBe("general");
    expect(started("mature").adventure?.narration?.contentRating).toBe("mature");
    // An adventure from before the setting existed is "general".
    expect(started(undefined).adventure?.narration?.contentRating).toBe("general");
  });

  it("puts the instruction in what the model is told for a reply and for narration", () => {
    for (const text of prompts(started("general"))) expect(text).toContain(GENERAL_CONTENT_RULE);
    for (const text of prompts(started(undefined))) expect(text).toContain(GENERAL_CONTENT_RULE);
  });

  it("covers a game that was saved before the setting existed", () => {
    const session = started("general");
    delete session.adventure!.narration!.contentRating;
    for (const text of prompts(session)) expect(text).toContain(GENERAL_CONTENT_RULE);
  });

  it("leaves it out when the author allowed adult content", () => {
    for (const text of prompts(started("mature"))) expect(text).not.toContain(GENERAL_CONTENT_RULE);
  });

  it("is in the call that invents the people of an empty place, and follows the rating", async () => {
    const asked = async (rating: "general" | "mature" | undefined) => {
      const inn = innVisitExample();
      const realm = structuredClone(inn.realm);
      realm.openWorld = { generateResidents: true };
      const common = realm.worldMap!.nodes.find((n) => n.name === "Common room")!;
      common.population = "A few regulars.";
      const { session } = startWorldExploration(
        realm,
        { characters: [], objects: [], places: [], rulesets: [] },
        { player: { ...emptyCampaignPlayer(), name: "Traveller" }, startNodeId: common.id },
        "residents",
      );
      if (rating) session.adventure!.narration = { freeReplies: true, contentRating: rating };
      const requests: CompletionRequest[] = [];
      const provider: Provider = {
        async *streamCompletion(request: CompletionRequest): AsyncGenerator<StreamChunk> {
          requests.push(request);
          yield { type: "text_delta", text: "{}" };
          yield { type: "done", finishReason: "stop" };
        },
      };
      await populatePlace({ engine: new StateEngine(session, new EventLog()), provider });
      return requests.map((r) => r.messages.map((m) => m.content).join("\n")).join("\n");
    };
    expect(await asked(undefined)).toContain(GENERAL_CONTENT_RULE);
    expect(await asked("general")).toContain(GENERAL_CONTENT_RULE);
    expect(await asked("mature")).not.toContain(GENERAL_CONTENT_RULE);
  });
});
