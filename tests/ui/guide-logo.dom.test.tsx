// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../../src/ui/App";
import { IndexedDBRepository } from "@persistence/IndexedDBRepository";
import { newGuideInterview } from "../../src/library/guideInterview";

let root: Root, container: HTMLDivElement;

async function click(element: Element) {
  await act(async () => {
    (element as HTMLElement).click();
  });
}
async function type(element: HTMLTextAreaElement | HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      element.tagName === "TEXTAREA"
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype,
      "value",
    )!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function waitFor(check: () => boolean, what: string) {
  const deadline = Date.now() + 3000;
  while (!check()) {
    if (Date.now() > deadline)
      throw new Error(`Did not settle (${what}): ${container.textContent?.slice(-600)}`);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
}
const byLabel = (label: string) =>
  Array.from(container.querySelectorAll("button")).find(
    (b) => (b.getAttribute("aria-label") || b.textContent?.trim()) === label,
  );
const guideOpen = () => !!container.querySelector(".adventure-guide");
const logo = () => container.querySelector<HTMLButtonElement>("button.sb-brand")!;
const answerField = () =>
  container.querySelector<HTMLTextAreaElement>(".adventure-guide .guide-question textarea")!;
async function openGuide() {
  // The guide is opened from the Build menu.
  const build = Array.from(container.querySelectorAll(".sb-main-nav button")).find((b) =>
    b.textContent?.trim().startsWith("Build"),
  );
  expect(build, "the Build menu").toBeTruthy();
  await click(build!);
  const item = Array.from(document.querySelectorAll('[role="menuitem"]')).find(
    (entry) => entry.textContent?.trim() === "Create with the guide…",
  );
  expect(item, "the menu entry that opens the guide").toBeTruthy();
  await click(item!);
  await waitFor(() => guideOpen() && !!answerField(), "guide open");
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal("indexedDB", new IDBFactory());
  const demoRepo = new IndexedDBRepository();
  await demoRepo.installExampleMona();
  await demoRepo.deleteCharacter("example-mona-sanchez");
  await demoRepo.close();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value() {
      this.open = true;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value() {
      this.open = false;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value() {} });
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockImplementation(async (url) => {
      const address = String(url);
      if (address.startsWith("/api/ecosystem/status")) {
        const parsed = new URL(address, "http://localhost");
        return Response.json({
          appId: parsed.searchParams.get("app"),
          address: parsed.searchParams.get("address"),
          state: "unknown",
          checkedAt: 1,
        });
      }
      if (address.endsWith("/api/tags")) return Response.json({ models: [] });
      throw new Error(`Unexpected request: ${address}`);
    }),
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<App />));
  await waitFor(() => !!container.querySelector(".sb-home"), "home");
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("a click on the logo closes the guide like Stäng guiden, and what was written is still there", async () => {
  await openGuide();
  await type(answerField(), "A lighthouse keeper who has not slept for three days");
  // Nothing has been closed or saved by hand: the logo does it.
  await click(logo());
  await waitFor(() => !guideOpen(), "guide closed by the logo");
  expect(container.querySelector(".sb-home")).toBeTruthy();
  await openGuide();
  expect(answerField().value).toBe("A lighthouse keeper who has not slept for three days");
});

it("the logo and Stäng guiden do the same: both leave the writing saved", async () => {
  await openGuide();
  await type(answerField(), "First try");
  const close = Array.from(container.querySelectorAll("button")).find((b) =>
    /close guide/i.test(b.textContent ?? ""),
  )!;
  await click(close);
  await waitFor(() => !guideOpen(), "guide closed by the button");
  await openGuide();
  expect(answerField().value).toBe("First try");
  await type(answerField(), "Second try, closed with the logo");
  await click(logo());
  await waitFor(() => !guideOpen(), "guide closed by the logo");
  await openGuide();
  expect(answerField().value).toBe("Second try, closed with the logo");
});

it("without the guide open the logo works as before", async () => {
  expect(guideOpen()).toBe(false);
  await click(logo());
  expect(container.querySelector(".sb-home")).toBeTruthy();
  expect(byLabel("kaampi Explore home")).toBeTruthy();
});

it("previews Emma's full opening and keeps only the chosen wording after closing with the logo", async () => {
  const original = "Emma sees the necklace in your hand.\n\nRain taps against the windows.";
  const proposed = "Emma’s gaze settles on the necklace. Rain rattles the window.";
  const chosen = "Emma looks down at the necklace.\n\nRain drums on the glass.";
  const draft = newGuideInterview("en");
  draft.question = "arrival";
  draft.subject = "opening";
  draft.premise = "Emma is the only heir.";
  draft.secrets = "She traded away the lighthouse.";
  draft.opening.place.name = "The inn";
  const repo = new IndexedDBRepository();
  await repo.saveGuideInterview(draft, undefined);

  const requests: string[] = [];
  const fallback = vi.mocked(fetch).getMockImplementation()!;
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const address = String(input);
    if (address.endsWith("/api/tags")) return Response.json({ models: [{ name: "guide:latest" }] });
    if (address.endsWith("/api/show")) return Response.json({ capabilities: ["completion"] });
    if (address.endsWith("/api/chat")) {
      requests.push(String(init?.body));
      return new Response(
        [
          JSON.stringify({ message: { content: proposed } }),
          JSON.stringify({ done: true, done_reason: "stop" }),
          "",
        ].join("\n"),
      );
    }
    return fallback(input, init);
  });
  await act(async () => root.unmount());
  root = createRoot(container);
  await act(async () => root.render(<App />));
  await waitFor(() => !!container.querySelector(".sb-home"), "home with Ollama");

  const button = (label: string) => {
    const found = byLabel(label);
    expect(found, label).toBeTruthy();
    return found!;
  };
  const openingPreview = () =>
    container.querySelector("dialog[open] .guide-opening-text")?.textContent;
  const suggestionCopy = () =>
    container.querySelector<HTMLTextAreaElement>(".text-suggestion__copy")!;
  const ask = async () => {
    await click(button("✦ Develop with AI"));
    await waitFor(
      () => container.querySelector(".text-suggestion blockquote")?.textContent === proposed,
      "AI suggestion",
    );
  };

  await openGuide();
  await waitFor(() => !!byLabel("✦ Suggest an opening"), "AI connection");
  await type(answerField(), original);
  await click(button("Preview the opening"));
  expect(openingPreview()).toBe(original);
  await click(button("Back to writing"));
  expect(document.activeElement).toBe(answerField());
  expect(requests).toHaveLength(0);

  await ask();
  expect(requests[0]).toContain("Emma sees the necklace");
  expect(requests[0]).not.toContain(draft.premise);
  expect(requests[0]).not.toContain(draft.secrets);
  await click(button("Edit the suggestion"));
  await type(suggestionCopy(), chosen);
  expect(answerField().value).toBe(original);
  expect((await repo.loadGuideInterview())?.opening.arrival).toBe(original);
  await click(button("Keep my text"));
  expect(answerField().value).toBe(original);

  await ask();
  await click(button("Edit the suggestion"));
  await type(suggestionCopy(), chosen);
  await click(button("Use the suggestion"));
  expect(answerField().value).toBe(chosen);
  await click(logo());
  await waitFor(() => !guideOpen(), "guide closed by the logo");
  await openGuide();
  expect(answerField().value).toBe(chosen);
  await click(button("Preview the opening"));
  expect(openingPreview()).toBe(chosen);
  const saved = await repo.loadGuideInterview();
  expect(saved?.opening.place).toEqual(draft.opening.place);
  expect(saved?.secrets).toBe(draft.secrets);
  await repo.close();
});
