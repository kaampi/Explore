import { InteractionSchema } from "../game/EncounterSchema";
import { adventureMapPlaces } from "../library/adventureMap";
import { emptyCampaignPlayer, newRealmTemplate } from "../library/LibrarySchema";
import { placeFlag, routeFlag } from "../library/mapDiscoveries";
import { sceneRoutes } from "../library/sceneRoutes";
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
  const cliff = crypto.randomUUID();
  const path = crypto.randomUUID();
  const hatch = crypto.randomUUID();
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
      {
        id: cliff,
        name: "Bergväggen",
        kind: "Place",
        x: 65,
        y: 22,
        intro:
          "Stigen slutar vid ett brant klippstup. Regnet har sköljt jorden ur skrevorna. Tre stenar vid foten är blankslitna.",
      },
      {
        id: hatch,
        name: "Stenluckan",
        kind: "Point of Interest",
        x: 74,
        y: 12,
        visibility: "hidden",
        entrance: "locked",
        description: "En järnring sitter infälld i en stenskiva. Luckan är stängd.",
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
      {
        id: path,
        from: wagon,
        to: cliff,
        type: "path",
        description: "Stigen till bergväggen",
        duration: "4 minutes",
      },
    ].map((route) => ({
      ...route,
      mode: "walk",
      manualTime: true,
      bothWays: route.id === trail || route.id === path,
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
  // Build both directions before hiding the detour. The marker has no scene or way in.
  realm.worldMap!.nodes.find((n) => n.id === cliff)!.visibility = "hidden";
  realm.worldMap!.routes.find((r) => r.id === path)!.access = "hidden";
  campaign.name = "Nypondalen · Den dolda stigen";
  campaign.language = "sv";
  const scene = (node: string) => campaign.scenes.find((s) => s.mapNodeId === node)!;
  campaign.startSceneId = scene(fork).id;
  campaign.goal = { title: "Ta dig till Stadsporten.", requiresFlags: [arrived] };
  const labels = new Map<string, string>([
    [road, "Ta landsvägen till Stadsporten"],
    [trail, "Följ skogsstigen till vagnen"],
    [last, "Fortsätt till Stadsporten"],
    [path, "Följ spåren till bergväggen"],
  ]);
  for (const link of campaign.sceneLinks) {
    const { route } = sceneRoutes(link, campaign.scenes, map)[0]!;
    link.mapRouteId = route.id;
    delete link.minutes;
    link.label = link.toSceneId === scene(fork).id ? "Vänd till Vägskälet" : labels.get(route.id)!;
    if (link.fromSceneId === scene(cliff).id) link.label = "Gå tillbaka till vagnen";
    if (link.toSceneId === scene(gate).id) link.setsFlags = [arrived];
  }

  scene(wagon).encounter!.definition.interactions.push(
    InteractionSchema.parse({
      id: "inspect-wagon",
      search: true,
      label: "Undersök vagnen",
      description: "Se efter vad som blänker under hjulet.",
      once: true,
      costsAction: false,
      excludesFlags: [seal],
      success: {
        text:
          "Du hittar ett sigill av mässing. På baksidan står det ”Till Liv från din bror”. Under busken löper stövelspår längs en smal stig mot bergväggen.",
        learned: "Vid vagnen låg Livs sigill. En stig leder från hjulspåren till bergväggen.",
        effects: [
          { kind: "flag", flag: seal },
          { kind: "flag", flag: routeFlag(path) },
        ],
      },
      failure: { text: "Hjulet skymmer sikten." },
    }),
  );
  scene(cliff).encounter!.definition.interactions.push(
    InteractionSchema.parse({
      id: "inspect-stones",
      label: "Undersök de slitna stenarna",
      search: true,
      description: "Följ slitmärkena upp längs klippan.",
      costsAction: false,
      excludesFlags: [placeFlag(hatch)],
      success: {
        text:
          "Bakom en slöja av murgröna hittar du en järnring. När du för undan bladen ser du fogarna runt en stenlucka. Den är stängd.",
        learned: "En stängd stenlucka med järnring döljer sig i bergväggen.",
        effects: [{ kind: "flag", flag: placeFlag(hatch) }],
      },
      failure: { text: "Du ser bara blank sten." },
    }),
    InteractionSchema.parse({
      id: "try-ring",
      label: "Dra i järnringen",
      description: "Pröva om luckan går att rubba.",
      requiresFlags: [placeFlag(hatch)],
      costsAction: false,
      success: { text: "Luckan sitter fast. Någon knackar två gånger inifrån." },
      failure: { text: "Du tappar greppet." },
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
  return installExampleOnce(repo, "bundled:nypondalen-discovery", nypondalen);
}
