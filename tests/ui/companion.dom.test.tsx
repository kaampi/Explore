// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { LanguageProvider } from "../../src/ui/i18n/LanguageProvider";
import { Companion } from "../../src/ui/mascot/Companion";
import { AssistantSettings } from "../../src/ui/mascot/AssistantSettings";
import { readLessHelp, readMascot, setLessHelp, setMascot } from "../../src/ui/mascot/mascot";

let root: Root, host: HTMLDivElement;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
const show = (node: React.ReactNode, language?: "sv") => {
  if (language) localStorage.setItem("sandboxai:interface-language", language);
  return act(async () => root.render(<LanguageProvider>{node}</LanguageProvider>));
};
const picture = () => host.querySelector<HTMLImageElement>("img.companion__figure");

it("shows the figure for the state, with its name and state as the picture's text", async () => {
  await show(<Companion mood="thinking" text="What does Emma do?" />);
  expect(picture()!.getAttribute("src")).toBe("/mascots/kaamilla-thinking.png");
  expect(picture()!.alt).toBe("Kaamilla, thinking");
  expect(host.textContent).toContain("What does Emma do?");
  await act(async () =>
    root.render(
      <LanguageProvider>
        <Companion mood="cheer" text="Nice!" />
      </LanguageProvider>,
    ),
  );
  expect(picture()!.getAttribute("src")).toBe("/mascots/kaamilla-laugh.png");
});

it("does the same for the other figures", async () => {
  setMascot("kaamy");
  await show(<Companion mood="idea" text="x" />);
  expect(picture()!.getAttribute("src")).toBe("/mascots/kaamy-coffee.png");
  setMascot("kaambot");
  await show(<Companion mood="cheer" text="x" />);
  expect(picture()!.getAttribute("src")).toBe("/mascots/kaambot-thumbsup.png");
});

it("with None shows the same words in a calm box and no picture", async () => {
  setMascot("none");
  await show(<Companion mood="thinking" text="What does Emma do?" />);
  expect(picture()).toBeNull();
  expect(host.querySelector('[data-companion="none"] .companion__note')!.textContent).toBe(
    "What does Emma do?",
  );
});

it("with Show less help shows nothing at all", async () => {
  setLessHelp(true);
  await show(<Companion mood="thinking" text="What does Emma do?" />);
  expect(host.textContent).toBe("");
  setMascot("none");
  await show(<Companion mood="thinking" text="What does Emma do?" />);
  expect(host.textContent).toBe("");
});

it("does not make the words a live region, so a screen reader does not break in", async () => {
  await show(<Companion mood="thinking" text="Words" />);
  expect(host.querySelector("[aria-live]")).toBeNull();
  expect(host.querySelector('[role="status"], [role="alert"]')).toBeNull();
});

it("tones down while the author writes, in the same element", async () => {
  await show(<Companion mood="thinking" text="Words" quiet />);
  expect(host.querySelector(".companion--quiet")).toBeTruthy();
  expect(host.querySelectorAll(".companion")).toHaveLength(1);
});

it("shows the intro once, then never again, and not to someone who has chosen", async () => {
  await show(<Companion mood="thinking" text="Words" />);
  expect(host.textContent).toContain("This is Kaamilla, your assistant");
  const ok = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === "OK")!;
  await act(async () => ok.click());
  expect(host.textContent).not.toContain("This is Kaamilla");
  await show(<Companion mood="thinking" text="Words" />);
  expect(host.textContent).not.toContain("This is Kaamilla");
  localStorage.clear();
  setMascot("kaamilla");
  await show(<Companion mood="thinking" text="Words" />);
  expect(host.textContent).not.toContain("This is Kaamilla");
});

it("speaks Swedish when the interface is Swedish", async () => {
  await show(<Companion mood="idea" text="Något" />, "sv");
  expect(picture()!.alt).toBe("Kaamilla, har en idé");
  expect(host.textContent).toContain("Det här är Kaamilla, din assistent.");
});

it("Settings: four choices, the checked one follows the choice, and Show less help", async () => {
  await show(<AssistantSettings />);
  const radios = () => Array.from(host.querySelectorAll<HTMLElement>('[role="radio"]'));
  expect(radios().map((r) => r.querySelector("span:last-child")!.textContent)).toEqual([
    "None",
    "Kaamilla",
    "Kaamy",
    "Kaambot",
  ]);
  expect(radios().map((r) => r.getAttribute("aria-checked"))).toEqual([
    "false",
    "true",
    "false",
    "false",
  ]);
  await act(async () => radios()[3]!.click());
  expect(readMascot()).toBe("kaambot");
  expect(radios()[3]!.getAttribute("aria-checked")).toBe("true");
  await act(async () => radios()[0]!.click());
  expect(readMascot()).toBe("none");
  const less = host.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  await act(async () => less.click());
  expect(readLessHelp()).toBe(true);
  expect(less.checked).toBe(true);
});
