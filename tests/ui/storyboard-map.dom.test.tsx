// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { StoryboardEditor } from "../../src/ui/studio/StoryboardEditor";
import { connectedAdventureExample } from "../../src/library/playableCampaign";
import {
  newPlaceTemplate,
  type RealmTemplate,
  type CampaignTemplate,
} from "../../src/library/LibrarySchema";
import { IndexedDBRepository } from "../../src/persistence/IndexedDBRepository";

function fixture() {
  const built = connectedAdventureExample();
  built.realm.worldMap = {
    nodes: [
      ...built.places.map((p, i) => ({
        id: `node-${i}`,
        placeId: p.id,
        name: p.name,
        kind: "Place",
        x: 20 + i * 30,
        y: 30,
        intro: p.note,
        description: "",
        population: "",
        characterIds: [],
      })),
      {
        id: "forest",
        placeId: "forest-place",
        name: "Pine forest",
        kind: "Forest",
        x: 70,
        y: 60,
        description: "Pines",
        population: "",
        characterIds: [],
      },
      {
        id: "cabin",
        placeId: "cabin-place",
        parentId: "forest",
        name: "Hunter’s cabin",
        kind: "Cottage",
        x: 35,
        y: 45,
        intro: "Smoke rises from the chimney.",
        description: "Small cabin",
        population: "",
        characterIds: [],
      },
    ],
    routes: [],
  };
  return built;
}
async function select(input: HTMLSelectElement, value: string) {
  await act(async () => {
    input.value = value;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
async function click(host: HTMLElement, text: string) {
  const b = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === text);
  expect(b, text).toBeTruthy();
  await act(async () => b!.click());
}
it("links the chosen map, lists nested map places only, and refreshes names while preserving scene and action identity", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const built = fixture(),
    host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host),
    unmapped = newPlaceTemplate({ realmId: built.realm.id, name: "Not on the map" });
  let snapshot = built.campaign,
    latest: RealmTemplate = structuredClone(built.realm);
  function Harness() {
    const [campaign, setCampaign] = useState(built.campaign),
      [worlds, setWorlds] = useState([built.realm]);
    snapshot = campaign;
    return (
      <StoryboardEditor
        campaign={campaign}
        places={[...built.places, unmapped]}
        worlds={worlds}
        characters={built.characters}
        objects={built.objects}
        busy={false}
        onChange={setCampaign}
        onPlay={() => {}}
        onClose={() => {}}
        onRefresh={async () => {
          setWorlds([structuredClone(latest)]);
        }}
      />
    );
  }
  try {
    await act(async () => root.render(<Harness />));
    await select(
      host.querySelector<HTMLSelectElement>('[aria-label="Adventure map"]')!,
      built.realm.id,
    );
    let picker = host.querySelector<HTMLSelectElement>('[aria-label="Place on map"]')!;
    expect(Array.from(picker.options).map((o) => o.text)).toContain("Pine forest / Hunter’s cabin");
    expect(picker.textContent).not.toContain("Not on the map");
    await select(picker, "cabin");
    expect(snapshot.scenes[0]!.placeId).toBe("cabin-place");
    expect(snapshot.scenes[0]!.mapNodeId).toBe("cabin");
    expect(snapshot.scenes[0]!.encounter!.definition.interactions[0]!.id).toBe(
      built.campaign.scenes[0]!.encounter!.definition.interactions[0]!.id,
    );
    expect(host.querySelector('svg[aria-label="Map position of Hunter’s cabin"]')).toBeTruthy();
    latest.worldMap!.nodes[3]!.name = "Ranger’s lodge";
    latest.worldMap!.nodes[3]!.intro = "The ranger opens the door.";
    await click(host, "Refresh map places");
    picker = host.querySelector<HTMLSelectElement>('[aria-label="Place on map"]')!;
    expect(picker.value).toBe("cabin");
    expect(picker.selectedOptions[0]!.text).toBe("Pine forest / Ranger’s lodge");
    expect(
      host.querySelector<HTMLTextAreaElement>(".playable-storyboard__inspector textarea")!.value,
    ).toBe("The ranger opens the door.");
    expect(snapshot.scenes[0]!.name).toBe("A missing messenger");
    latest.worldMap!.nodes = latest.worldMap!.nodes.filter((n) => n.id !== "cabin");
    await click(host, "Refresh map places");
    expect(host.textContent).toContain("Missing map place");
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Test"]')!.click());
    expect(
      Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(
        (b) => b.textContent === "Test this scene →",
      )!.disabled,
    ).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
it("opens Map Studio from Storyboard and refreshes the location catalog after returning", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const built = fixture(),
    repo = new IndexedDBRepository(new IDBFactory(), "storyboard-map-studio");
  await repo.saveRealm(built.realm);
  for (const p of built.places) await repo.savePlace(p);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host),
    refresh = vi.fn(async () => {});
  function Harness() {
    const [campaign, setCampaign] = useState<CampaignTemplate>({
      ...built.campaign,
      mapWorldId: built.realm.id,
    });
    return (
      <StoryboardEditor
        campaign={campaign}
        places={built.places}
        worlds={[built.realm]}
        repo={repo}
        onRefresh={refresh}
        characters={built.characters}
        objects={built.objects}
        busy={false}
        onChange={setCampaign}
        onPlay={() => {}}
        onClose={() => {}}
      />
    );
  }
  try {
    await act(async () => root.render(<Harness />));
    await click(host, "Open Map Studio");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(host.querySelector(".map-studio-window .world-map")).toBeTruthy();
    const mapDialog = host.querySelector(".map-studio-window")!.closest("dialog")!;
    await act(async () =>
      mapDialog.querySelector<HTMLButtonElement>('[aria-label="Close dialog"]')!.click(),
    );
    expect(host.querySelector(".map-studio-window")).toBeNull();
    expect(host.querySelector("dialog")!.open).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("restores a nested place and lets the author choose between its scenes", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const built = fixture(),
    repo = new IndexedDBRepository(new IDBFactory(), "nypondalen-nested");
  await repo.saveRealm(built.realm);
  for (const p of built.places) await repo.savePlace(p);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const campaign = {
    ...built.campaign,
    mapWorldId: built.realm.id,
    scenes: built.campaign.scenes.map((scene) => ({
      ...scene,
      mapNodeId: "cabin",
      placeId: "cabin-place",
    })),
  };
  const [day, night] = campaign.scenes;
  const visit = {
    worldId: built.realm.id,
    nodeId: "cabin",
    level: "forest",
    sceneId: day!.id,
    zoom: 2,
    left: 80,
    top: 50,
  };
  try {
    await act(async () => {
      root.render(
        <StoryboardEditor
          campaign={campaign}
          places={built.places}
          worlds={[built.realm]}
          repo={repo}
          initialMapVisit={visit}
          initialSceneId={day!.id}
          characters={built.characters}
          objects={built.objects}
          busy={false}
          onChange={() => {}}
          onPlay={() => {}}
          onClose={() => {}}
        />,
      );
    });
    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
      expect(host.querySelector('.world-map__canvas g[aria-label="Hunter’s cabin"]')).toBeTruthy();
    });
    const map = host.querySelector<HTMLElement>(".map-studio-window")!;
    expect(map.textContent).toContain(`Open in Storyboard · ${day!.name}`);
    await click(map, `Open in Storyboard · ${night!.name}`);
    expect(host.querySelector(".map-studio-window")).toBeNull();
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Test"]')!.click());
    const start = host.querySelector<HTMLSelectElement>('[aria-label="Start from"]')!;
    expect(start.value).toBe(night!.id);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
