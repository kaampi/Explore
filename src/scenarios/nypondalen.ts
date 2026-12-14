import { InteractionSchema } from "../game/EncounterSchema";
import { adventureMapPlaces } from "../library/adventureMap";
import { emptyCampaignPlayer, newRealmTemplate } from "../library/LibrarySchema";
import { WorldMapSchema } from "../library/worldMap";
import { scaffoldFromWorld } from "../library/worldScaffold";
import type { IndexedDBRepository } from "../persistence/IndexedDBRepository";
import { installExampleOnce } from "./exampleLibrary";

const seal = "nypondalen:seal";
const arrived = "nypondalen:gate";

export function nypondalen() {
  const fork = crypto.randomUUID();
  const wagon = crypto.randomUUID();
  const gate = crypto.randomUUID();
  const road = crypto.randomUUID();
  const trail = crypto.randomUUID();
  const last = crypto.randomUUID();
  const map = WorldMapSchema.parse({
    mapType: "world",
    landscape: {
      enabled: true,
      strokes: [
        {
          kind: "raise",
          radius: 80,
          points: [
            [764, 212],
            [810, 198],
            [858, 180],
          ],
        },
        {
          kind: "forest",
          radius: 78,
          points: [
            [268, 270],
            [380, 182],
            [530, 134],
          ],
        },
        {
          kind: "forest",
          radius: 82,
          points: [
            [810, 746],
            [660, 704],
            [524, 726],
            [425, 797],
          ],
        },
      ],
    },
    nodes: [
      {
        id: fork,
        name: "Vägskälet",
        kind: "Place",
        x: 16,
        y: 58,
        intro:
          "Klockklangen dröjer kvar i dalen. Landsvägen går rakt till porten. På skogsstigen syns djupa hjulspår. Mellan träden skymtar ett rött vagnstak.",
      },
      {
        id: wagon,
        name: "Den övergivna vagnen",
        kind: "Place",
        x: 49,
        y: 31,
        intro:
          "Vagnen lutar mot en nyponbuske. Dragremmarna ligger prydligt hoprullade på kuskbocken. Något blänker under det lossnade hjulet.",
      },
      {
        id: gate,
        name: "Stadsporten",
        kind: "Place",
        x: 85,
        y: 58,
        intro:
          "En vakt står på tå och spanar över din axel. ”Såg du till postvagnen där ute? Min syster kör den i dag.”",
      },
    ],
    routes: [
      {
        id: road,
        from: fork,
        to: gate,
        type: "road",
        description: "Landsvägen",
        duration: "12 minutes",
      },
      {
        id: trail,
        from: fork,
        to: wagon,
        type: "path",
        description: "Skogsstigen",
        duration: "7 minutes",
      },
      {
        id: last,
        from: wagon,
        to: gate,
        type: "path",
        description: "Sista biten till porten",
        duration: "9 minutes",
      },
    ].map((route) => ({
      ...route,
      mode: "walk",
      manualTime: true,
      bothWays: route.id === trail,
      access: "open",
    })),
  });
  const realm = newRealmTemplate({
    name: "Nypondalen",
    source: "player",
    note: "Två vägar till Stadsporten.",
    worldMap: map,
  });
  const places = adventureMapPlaces(realm, []).map((entry) => entry.place);
  const { campaign } = scaffoldFromWorld(
    realm,
    { places, characters: [], objects: [], rulesets: [] },
    { startNodeId: fork, player: { ...emptyCampaignPlayer(), name: "Vandraren" } },
  );
  campaign.name = "Nypondalen · Två vägar till Stadsporten";
  campaign.language = "sv";
  const scene = (node: string) => campaign.scenes.find((s) => s.mapNodeId === node)!;
  campaign.startSceneId = scene(fork).id;
  campaign.goal = { title: "Ta dig till Stadsporten.", requiresFlags: [arrived] };
  const labels = new Map([
    [road, "Ta landsvägen till Stadsporten"],
    [trail, "Följ skogsstigen till vagnen"],
    [last, "Fortsätt till Stadsporten"],
  ]);
  for (const link of campaign.sceneLinks) {
    const route = map.routes.find((r) => {
      const a = scene(r.from).id;
      const b = scene(r.to).id;
      return (
        (a === link.fromSceneId && b === link.toSceneId) ||
        (r.bothWays && b === link.fromSceneId && a === link.toSceneId)
      );
    })!;
    link.mapRouteId = route.id;
    delete link.minutes;
    link.label = link.toSceneId === scene(fork).id ? "Vänd till Vägskälet" : labels.get(route.id)!;
    if (link.toSceneId === scene(gate).id) link.setsFlags = [arrived];
  }

  scene(wagon).encounter!.definition.interactions.push(
    InteractionSchema.parse({
      id: "inspect-wagon",
      label: "Undersök vagnen",
      description: "Se efter vad som blänker under hjulet.",
      once: true,
      costsAction: false,
      excludesFlags: [seal],
      success: {
        text: "Du hittar ett sigill av mässing. På baksidan står det ”Till Liv från din bror”.",
        effects: [{ kind: "flag", flag: seal }],
      },
      failure: { text: "Hjulet skymmer sikten." },
    }),
  );
  scene(gate).encounter!.definition.interactions.push(
    InteractionSchema.parse({
      id: "show-seal",
      label: "Visa vakten sigillet",
      description: "Låt vakten läsa inskriften.",
      requiresFlags: [seal],
      costsAction: false,
      success: {
        text: "”Liv släpper aldrig det här.” Vakten ropar på avlösning och rusar mot skogen.",
      },
      failure: { text: "Vakten tittar bort." },
    }),
  );
  return { realm, places, campaign, characters: [], objects: [] };
}

export function installNypondalen(repo: IndexedDBRepository) {
  return installExampleOnce(repo, "bundled:nypondalen", nypondalen);
}
