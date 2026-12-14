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
      await map.locator('g[aria-label="Den övergivna vagnen"]').press("Enter");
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
    } finally {
      await page.close();
    }
  },
  90_000,
);
