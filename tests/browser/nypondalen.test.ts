import { afterAll, beforeAll, expect, it } from "vitest";
import { createServer, type ViteDevServer } from "vite";
import { newGuideChoice, newGuideInterview, newGuideScene } from "../../src/library/guideInterview";
import { chromium, launchOptions } from "./chromium";

/* eslint-disable @typescript-eslint/no-explicit-any -- the browser is driven through the untyped launcher in ./chromium. */
type Browser = any;

let server: ViteDevServer | undefined;
let browser: Browser | undefined;
let url = "";
beforeAll(async () => {
  if (!chromium) return;
  server = await createServer({ logLevel: "silent", server: { port: 0, host: "127.0.0.1" } });
  await server.listen();
  const address = server.httpServer!.address();
  url = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 5173}/`;
  browser = await chromium.launch(launchOptions);
}, 60_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

// The same viewport, zoom buttons and Chromium process for all three samples.
// Report frame intervals for comparison, never gate CI on the speed of a shared runner.
async function measure(map: Browser, label: string) {
  const values = await map.evaluate(async (root: HTMLElement) => {
    const viewport = root.querySelector<HTMLElement>(".world-map__viewport")!;
    const zoom = (dir: string) =>
      root.querySelector<HTMLButtonElement>(`[aria-label="Zoom ${dir}"]`)!;
    const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
    const start = await frame();
    for (let i = 0; i < 6; i++) {
      zoom("in").click();
      await frame();
    }
    const enlarged = await frame();
    viewport.scrollTo(0, 0);
    for (let i = 1; i <= 20; i++) {
      viewport.scrollTo(i * 5, i * 3);
      await frame();
    }
    const moved = viewport.scrollLeft;
    const end = await frame();
    for (let i = 0; i < 6; i++) {
      zoom("out").click();
      await frame();
    }
    await frame();
    viewport.scrollTo(0, 0);
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    return {
      moved,
      zoomMs: Math.round((enlarged - start) / 7),
      panMs: Math.round((end - enlarged) / 21),
      heapMiB: memory && Math.round(memory.usedJSHeapSize / 1048576),
    };
  });
  expect(values.moved).toBeGreaterThan(0);
  console.log("Nypondalen", label, JSON.stringify(values));
}

it.skipIf(!chromium)(
  "Nypondalen: rename the wagon, test its scene and return to the same map position",
  async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
    try {
      page.setDefaultTimeout(15_000);
      await page.goto(url);
      const draft = newGuideInterview("en");
      draft.title = "Nypondalen";
      draft.premise = "Hitta vägen till Stadsporten.";
      draft.role.name = "Vandraren";
      draft.opening.place.name = "Vägskälet";
      draft.opening.arrival = "Två vägar leder mot staden.";
      const wagon = newGuideScene();
      wagon.name = "Spår i leran";
      wagon.place.name = "Den övergivna vagnen";
      wagon.arrival = "Ett hjul har lossnat.";
      draft.later.push(wagon);
      draft.choices.push({
        ...newGuideChoice(),
        label: "Följ stigen",
        outcome: "Du ser en vagn.",
        targetSceneId: wagon.id,
      });
      // Seed through the guide's approval path, in this browser context's own IndexedDB.
      const setup = `
        const { IndexedDBRepository } = await import("/src/persistence/IndexedDBRepository.ts");
        const repo = new IndexedDBRepository();
      `;
      const original = await page.evaluate(`(async () => {
        ${setup}
        const draft = ${JSON.stringify(draft)};
        await repo.saveGuideInterview(draft, undefined);
        return repo.approveGuideInterview(draft);
      })()`);
      const target = original.scenes[1];
      expect(target.id).not.toBe(original.startSceneId);
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      await button("Build").click();
      await page.getByRole("menuitem", { name: "Adventures", exact: true }).click();
      await page.getByText("Nypondalen", { exact: true }).first().click();
      await button("Open Map Studio").click();
      const map = page.locator(".map-studio-window");
      const wagonNode = map.locator('g[aria-label="Den övergivna vagnen"]');
      await wagonNode.waitFor();
      const loadMap = () =>
        page.evaluate(`(async () => {
          ${setup}
          const [campaign] = await repo.listCampaigns();
          return (await repo.loadRealm(campaign.mapWorldId)).worldMap;
        })()`);
      const old = await loadMap();
      expect(old.landscape).toBeUndefined();
      await measure(map, "original");
      const control = (name: string) => map.getByRole("button", { name, exact: true });
      await control("Grassland").click();
      const ready = map.locator('canvas.map-landscape[data-ready="true"]');
      const fingerprint = () =>
        ready.evaluate((c: HTMLCanvasElement) => {
          const pixels = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
          let hash = 0;
          for (let i = 0; i < pixels.length; i += 28) hash = (hash * 31 + pixels[i]!) | 0;
          return hash;
        });
      const grass = await fingerprint();
      expect(grass).not.toBe(0);
      const brush = map.locator(".landscape-input");
      const paint = async (label: string, x: number, y: number) => {
        await control(label).click();
        await brush.scrollIntoViewIfNeeded();
        const box = await brush.boundingBox();
        await brush.click({ position: { x: x * box.width, y: y * box.height } });
        await ready.waitFor();
      };
      await paint("Raise ground", 0.55, 0.4);
      const hill = await fingerprint();
      expect(hill).not.toBe(grass);
      await paint("Trees", 0.42, 0.5);
      expect(await fingerprint()).not.toBe(hill);
      await control("Undo last stroke").click();
      expect(await fingerprint()).toBe(hill);
      await paint("Cave", 0.55, 0.42);
      await control("Painted trail").click();
      const area = await brush.boundingBox();
      await page.mouse.move(area.x + area.width * 0.55, area.y + area.height * 0.42);
      await page.mouse.down();
      await page.mouse.move(area.x + area.width * 0.45, area.y + area.height * 0.6, { steps: 8 });
      await page.mouse.up();
      await ready.waitFor();
      const trees = async (label: string) => {
        await brush.evaluate((el: SVGRectElement) => {
          const canvas = el.ownerSVGElement!.querySelector("canvas")!;
          const observer = new MutationObserver(() => {
            if (canvas.dataset.ready !== "true") return;
            performance.measure("paint", "strokeEnd");
            observer.disconnect();
          });
          observer.observe(canvas, { attributes: true, attributeFilter: ["data-ready"] });
          el.onpointerup = () => performance.mark("strokeEnd");
        });
        const bounds = await brush.boundingBox();
        await brush.click({ position: { x: bounds.width * 0.38, y: bounds.height * 0.46 } });
        const ms = await ready.evaluate(() => {
          return performance.getEntriesByName("paint").at(-1)!.duration;
        });
        console.log("Nypondalen", label, "brushMs", Math.round(ms));
        await control("Done").click();
      };
      await control("Trees").click();
      await trees("light");
      const picture = await fingerprint();
      await measure(map, "light");
      await control("Save map *").click();
      await control("Save map").waitFor();
      const painted = await loadMap();
      expect(painted.routes).toEqual(old.routes);
      expect(painted.nodes).toEqual(old.nodes);
      expect(painted.landscape.strokes.map((s: { kind: string }) => s.kind)).toEqual([
        "raise",
        "cave",
        "road",
        "forest",
      ]);
      expect(painted.landscape.strokes[2].points.length).toBeGreaterThan(2);
      await wagonNode.press("Enter");
      const name = map.locator(".world-map__inspector").getByLabel("Name", { exact: true });
      await name.fill("Den välta vagnen");
      const zoomIn = map.getByRole("button", { name: "Zoom in", exact: true });
      for (let i = 0; i < 6; i++) await zoomIn.click();
      const viewport = map.locator(".world-map__viewport");
      const readView = () =>
        viewport.evaluate((el: HTMLElement) => [el.scrollLeft, el.scrollTop, el.scrollWidth]);
      await viewport.evaluate((el: HTMLElement) => el.scrollTo(120, 80));
      const before = await readView();
      expect(before[0]).toBeGreaterThan(0);
      expect(before[1]).toBeGreaterThan(0);
      await button("Save and open in Storyboard").click();
      await map.waitFor({ state: "detached" });
      expect(await page.locator('[data-storyboard-field="name"]').inputValue()).toBe(wagon.name);
      await page.locator('[aria-label="Test"]').click();
      expect(await page.locator('[aria-label="Start from"]').inputValue()).toBe(target.id);
      await button("Test this scene →").click();
      await page.locator(".play-view").waitFor();
      expect(await page.locator(".play-top__place").textContent()).toBe(wagon.name);
      await button("Back to map").click();
      await name.waitFor();
      expect(await name.inputValue()).toBe("Den välta vagnen");
      expect(await readView()).toEqual(before);
      // A restored map must be in front of Storyboard and accept real pointer input.
      await map.getByRole("button", { name: "Zoom out", exact: true }).click();
      expect((await readView())[2]).toBeLessThan(before[2]);
      const saved = await page.evaluate(`(async () => {
        ${setup}
        const [campaign] = await repo.listCampaigns();
        const realm = await repo.loadRealm(campaign.mapWorldId);
        return { campaign, nodes: realm.worldMap.nodes, places: await repo.listPlaces() };
      })()`);
      expect(saved.campaign.scenes).toHaveLength(2);
      expect(saved.campaign.scenes[1]).toMatchObject({
        id: target.id,
        mapNodeId: target.mapNodeId,
        placeId: target.placeId,
        name: wagon.name,
      });
      expect(saved.nodes).toHaveLength(2);
      expect(saved.nodes).toContainEqual(
        expect.objectContaining({ id: target.mapNodeId, name: "Den välta vagnen" }),
      );
      const cards = saved.places.filter((p: { realmId: string }) => p.realmId === original.realmId);
      expect(cards).toHaveLength(2);
      expect(await fingerprint()).toBe(picture);

      // Stress the actual editor with rapid edits while previous tiles may still be rendering.
      for (let i = 0; i < 5; i++) await control("Zoom out").click();
      await control("Trees").click();
      await brush.scrollIntoViewIfNeeded();
      const field = await brush.boundingBox();
      for (let row = 0; row < 8; row++) {
        for (let column = 0; column < 12; column++) {
          const x = field.x + (0.2 + column * 0.05) * field.width;
          const y = field.y + (0.25 + row * 0.07) * field.height;
          await page.mouse.click(x, y);
        }
      }
      await ready.waitFor();
      await trees("dense");
      expect(await fingerprint()).not.toBe(picture);
      await measure(map, "dense");
      await control("Save map *").click();
      await control("Save map").waitFor();
      expect((await loadMap()).landscape.strokes).toHaveLength(101);
    } finally {
      await page.close();
    }
  },
  120_000,
);

it.skipIf(!chromium)(
  "Nypondalen: edit a route binding, travel from the map and show the seal at the gate",
  async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
    try {
      page.setDefaultTimeout(15_000);
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      const at = async (place: string, time: string) => {
        const title = page.locator(".play-top__place");
        await title.filter({ hasText: place }).waitFor();
        expect(await page.locator(".play-top__time").textContent()).toContain(time);
      };
      await page.goto(url);
      await button("Build").click();
      await page.getByRole("menuitem", { name: "Adventures", exact: true }).click();
      await button("Nypondalen · The mail coach (Swedish)").click();
      await page.locator('[aria-label="Connections"]').click();
      const trail = "Följ skogsstigen till vagnen";
      const links = page.locator(".storyboard-connection-list button");
      await links.filter({ hasText: trail }).click();
      const route = page.getByRole("combobox", { name: "Travel route", exact: true });
      const id = await route.inputValue();
      expect(id).toBeTruthy();
      expect(await route.locator("option:checked").textContent()).toContain("7 min");
      await route.selectOption("");
      await route.selectOption(id);
      await page.locator('[aria-label="Test"]').click();
      await button("Test this scene →").click();
      await at("Vägskälet", "08:00");
      await button("Show map").click();
      const routes = page.locator("dialog[open] .play-scene__way");
      await routes.first().waitFor();
      const options = await routes.allTextContents();
      expect(options).toEqual(["Ta landsvägen till Stadsporten12 min", trail + "7 min"]);
      await routes.filter({ hasText: trail }).click();
      await at("Den övergivna vagnen", "08:07");
      const ways = page.locator(".play-scene__way");
      expect(await ways.allTextContents()).toContain("Vänd till Vägskälet7 min");
      await button("Search / inspect").click();
      const found = page.getByText(/Du hittar ett sigill/);
      await found.first().waitFor();
      await at("Den övergivna vagnen", "08:07");
      await ways.filter({ hasText: "Fortsätt till Stadsporten" }).click();
      await at("Stadsporten", "08:16");
      await page.getByRole("button", { name: /Visa vakten sigillet/ }).click();
      const reaction = page.getByText(/Vakten ropar på avlösning/);
      await reaction.first().waitFor();
      await at("Stadsporten", "08:16");
    } finally {
      await page.close();
    }
  },
  90_000,
);

it.skipIf(!chromium)(
  "Nypondalen: reveal the trail and the stone hatch in order, then resume at the cliff",
  async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
    try {
      page.setDefaultTimeout(15_000);
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      const search = button("Search / inspect");
      const ways = page.locator(".play-scene__way");
      const atCliff = async () => {
        const title = page.locator(".play-top__place");
        await title.filter({ hasText: "Bergväggen" }).waitFor();
        expect(await page.locator(".play-top__time").textContent()).toContain("08:11");
      };
      const checkMap = async (count: number, paths: number) => {
        await button("Show map").click();
        const preview = page.locator(".play-map-card__preview");
        await preview.click();
        const map = page.locator(".play-map-dialog .play-map__surface");
        await map.waitFor();
        expect(await map.locator("[data-map-place]").count()).toBe(count);
        expect(await map.locator("[data-map-route]").count()).toBe(paths);
        const labels = await map.textContent();
        if (count < 4) expect(labels).not.toContain("Bergväggen");
        else expect(labels).toContain("Bergväggen");
        if (count < 5) expect(labels).not.toContain("Stenluckan");
        else expect(labels).toContain("Stenluckan");
        await page.keyboard.press("Escape");
        await map.waitFor({ state: "detached" });
        if (await preview.isVisible()) await page.keyboard.press("Escape");
        await preview.waitFor({ state: "detached" });
      };
      await page.goto(url);
      await button("Build").click();
      await page.getByRole("menuitem", { name: "Adventures", exact: true }).click();
      await button("Nypondalen · The mail coach (Swedish)").click();
      const scenes = page.locator(".storyboard-outline__scene");
      await scenes.filter({ hasText: "Den övergivna vagnen" }).click();
      const action = page.locator('[data-action-id="inspect-wagon"]');
      await action.locator(":scope > summary").click();
      const trigger = action.getByLabel("Use this action when searching");
      await trigger.uncheck();
      await trigger.check();
      const reveal = action.getByLabel("Reveal on the map on success");
      const target = await reveal.inputValue();
      expect(target).toMatch(/^map:route:/);
      await reveal.selectOption("");
      await reveal.selectOption(target);
      const result = action.locator('[data-action-field="success"]');
      await result.fill("Du ser två olika stövelavtryck under vagnen.");
      await scenes.filter({ hasText: "Vägskälet" }).click();
      await page.locator('[aria-label="Test"]').click();
      await button("Test this scene →").click();
      await search.click();
      await page.getByText("You find nothing new here.", { exact: true }).waitFor();
      await checkMap(3, 3);
      await ways.filter({ hasText: "Följ skogsstigen till vagnen" }).click();
      await ways.filter({ hasText: "Vänd till Vägskälet" }).waitFor();
      expect(await page.locator(".play-view").innerText()).not.toMatch(/bergvägg|stenlucka/i);
      await checkMap(3, 3);
      await search.click();
      const detour = ways.filter({ hasText: "Följ spåren till bergväggen" });
      await detour.waitFor();
      const changed = page.getByText(/två olika stövelavtryck/);
      await changed.first().waitFor();
      await checkMap(4, 4);
      await detour.click();
      await atCliff();
      const ring = page.getByRole("button", { name: /Dra i järnringen/ });
      expect(await ring.count()).toBe(0);
      await checkMap(4, 4);
      await search.click();
      await ring.waitFor();
      await checkMap(5, 4);
      await page.reload();
      await atCliff();
      await checkMap(5, 4);
      await search.click();
      await page.getByText("You find nothing new here.", { exact: true }).waitFor();
      await ring.click();
      const knock = page.getByText(/Någon knackar två gånger/);
      await knock.first().waitFor();
      await atCliff();
      expect(await ways.count()).toBe(1);
      await ways.filter({ hasText: "Gå tillbaka till vagnen" }).click();
      await detour.waitFor();
      expect(await page.locator(".play-top__time").textContent()).toContain("08:15");
    } finally {
      await page.close();
    }
  },
  90_000,
);
