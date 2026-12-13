import type { WorldMap, MapNode } from "../worldMap";
import { brushBounds, editContours } from "../forestBrush";
import type { ShapePoint } from "../mapShapes";

export function messengerMap(language: "sv" | "nb" | "en" = "en"): WorldMap {
  const local = (en: string, sv: string, nb: string) => ({ en, sv, nb })[language];
  function place(name: string, x: number, y: number, description: string): MapNode {
    const id = crypto.randomUUID();
    return {
      id,
      placeId: id,
      name,
      x,
      y,
      description,
      kind: "Point of Interest",
      characterIds: [],
      population: "",
      color: "#814728",
      width: 3.5,
      height: 4.7,
      shape: [
        { x: 0.5, y: 0 },
        { x: 1, y: 0.5 },
        { x: 0.5, y: 1 },
        { x: 0, y: 0.5 },
      ],
    };
  }
  const fork = place(
    local("The fork", "Vägskälet", "Veiskillet"),
    12,
    64,
    local(
      "Deliver the letter before dusk. Follow the road or take the shorter forest trail?",
      "Brevet måste fram före skymningen. Följer du landsvägen eller tar du genvägen genom skogen?",
      "Brevet må fram før skumringen. Følger du veien eller tar du snarveien gjennom skogen?",
    ),
  );
  const cart = place(
    local("Abandoned cart", "Övergivna vagnen", "Forlatt vogn"),
    53,
    52,
    local(
      "In the clearing lies a cart with a broken wheel. Its chest bears the seal on your letter.",
      "I gläntan står en vagn med ett trasigt hjul. På kistan ser du samma sigill som på ditt brev.",
      "I lysningen står en vogn med et ødelagt hjul. Kisten har samme segl som brevet ditt.",
    ),
  );
  const gate = place(
    local("City gate", "Stadsporten", "Byporten"),
    89,
    35,
    local(
      "The gatekeeper asks whether you saw the missing cart.",
      "Portvakten frågar om du sett den försvunna vagnen.",
      "Portvakten spør om du har sett den savnede vognen.",
    ),
  );
  function painted(
    kind: "Forest" | "Clearing" | "Field" | "Shrubs",
    name: string,
    stamps: number[][],
  ): MapNode {
    const id = crypto.randomUUID();
    const node: MapNode = {
      id,
      placeId: id,
      name,
      kind,
      x: 50,
      y: 50,
      description: "",
      population: "",
      characterIds: [],
      brush: stamps.map(([x, y, radius]) => ({ x: x!, y: y!, radius: radius!, erase: false })),
    };
    return { ...node, ...brushBounds(node) };
  }
  const forest = painted("Forest", local("Alder Wood", "Alskogen", "Oreskogen"), [
    [186, 258, 73],
    [252, 212, 105],
    [331, 150, 84],
    [391, 196, 104],
    [468, 146, 69],
    [520, 208, 92],
    [600, 250, 67],
    [528, 291, 100],
    [395, 290, 125],
    [278, 330, 92],
    [350, 376, 68],
    [481, 363, 77],
  ]);
  forest.treeStyle = "broadleaf";
  const clearing = painted("Clearing", local("Clearing", "Gläntan", "Lysningen"), [[424, 310, 59]]);
  clearing.parentId = forest.id;
  clearing.isArea = true;
  function field(
    name: string,
    crop: NonNullable<MapNode["crop"]>,
    rowAngle: number,
    corners: [number, number][],
  ) {
    const node = painted("Field", name, []);
    return editContours({ ...node, crop, rowAngle }, [
      corners.map(([x, y]) => ({ x: x / 800, y: y / 600 })),
    ]);
  }
  const rye = field(local("Rye field", "Rågåkern", "Rugåkeren"), "grain", 34, [
    [24, 435],
    [81, 406],
    [121, 449],
    [178, 485],
    [122, 569],
    [33, 550],
  ]);
  const garden = field(local("Cabbage patch", "Kållandet", "Kålåkeren"), "greens", 14, [
    [192, 493],
    [241, 507],
    [316, 521],
    [305, 576],
    [146, 572],
  ]);
  const tilled = field(local("South field", "Söderåkern", "Søråkeren"), "ploughed", 119, [
    [646, 430],
    [709, 330],
    [767, 354],
    [766, 495],
    [694, 478],
  ]);
  const hedge = painted("Shrubs", local("Rose hedge", "Nyponhäcken", "Nypehekken"), [
    [135, 570, 10],
    [144, 553, 12],
    [155, 537, 13],
    [166, 520, 11],
    [176, 501, 13],
    [185, 486, 12],
    [200, 484, 10],
    [217, 489, 12],
    [235, 494, 9],
    [249, 496, 8],
  ]);
  hedge.treeDensity = 1.65;
  const thicket = painted("Shrubs", local("Blackthorn", "Slånsnåren", "Slåpekrattet"), [
    [647, 454, 16],
    [632, 469, 19],
    [604, 491, 24],
    [630, 502, 13],
    [666, 466, 13],
    [582, 505, 13],
    [560, 513, 10],
    [680, 481, 11],
    [690, 494, 10],
  ]);
  const route = (
    a: MapNode,
    b: MapNode,
    type: "road" | "path",
    bends: ShapePoint[],
  ): WorldMap["routes"][number] => ({
    id: crypto.randomUUID(),
    from: a.id,
    to: b.id,
    mode: "Walk",
    type,
    bothWays: true,
    access: "open",
    duration: "",
    geometry: [{ x: a.x, y: a.y }, ...bends, { x: b.x, y: b.y }],
  });
  return {
    mapType: "world",
    background: "#ebe0c6",
    minutesPerCell: 5,
    nodes: [forest, clearing, rye, garden, tilled, hedge, thicket, fork, cart, gate],
    routes: [
      route(fork, gate, "road", [
        { x: 30, y: 81, incoming: { x: 21, y: 79 }, outgoing: { x: 45, y: 85 } },
        { x: 70, y: 78, incoming: { x: 57, y: 88 }, outgoing: { x: 81, y: 68 } },
      ]),
      route(fork, cart, "path", [
        { x: 30, y: 55, incoming: { x: 24, y: 54 }, outgoing: { x: 40, y: 57 } },
      ]),
      route(cart, gate, "path", [
        { x: 73, y: 42, incoming: { x: 65, y: 41 }, outgoing: { x: 79, y: 43 } },
      ]),
    ],
  };
}
