import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { allLabels } from "../../src/ui/i18n/LanguageProvider";
import { questionNames } from "../../src/library/guideInterview";
import { chromium, launchOptions } from "./chromium";

/**
 * The assistant above the question in the guide, drawn by a real browser with the real stylesheets.
 * Whatever she says, in any language and at any width, the question and the field must stay put:
 * the box has a fixed height. Skipped where there is no Playwright with a Chromium.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- the browser is driven through the untyped launcher in ./chromium. */
let browser: any;
beforeAll(async () => {
  if (chromium) browser = await chromium.launch(launchOptions);
}, 60_000);
afterAll(async () => {
  await browser?.close();
});

const css = ["src/ui/tokens.css", "src/ui/studio/adventure-guide.css", "src/ui/mascot/mascot.css"]
  .map((path) => readFileSync(path, "utf8"))
  .join("\n");
const PICTURE =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='88' height='88'><rect width='88' height='88' fill='%23888'/></svg>";
const page = (
  title: string,
  line: string,
  intro: boolean,
  quiet: boolean,
) => `<!doctype html><style>${css}</style>
<body data-shell="light" style="margin:0; background: var(--bg); color: var(--text); font-family: sans-serif">
<section class="adventure-guide"><div class="guide-columns" data-pane="guide">
<section class="guide-question">
  <div class="guide-companion"><div class="companion${quiet ? " companion--quiet" : ""}">
    <img class="companion__figure" src="${PICTURE}" alt="">
    <div class="companion__bubbles">
    <div class="companion__bubble"><h2 class="guide-companion__question">${title}</h2>${intro ? `<div class="guide-companion__intro"><p>${line}</p><button>Okej</button></div>` : line ? `<p class="guide-companion__nudge">${line}</p>` : ""}</div>
    </div></div></div>
  <textarea id="field" rows="4"></textarea>
</section></div></section></body>`;

const lines = (language: "en" | "sv" | "nb") =>
  Object.entries(allLabels[language])
    .filter(([key]) => key.startsWith("gc") && key !== "gcThePlayer" && key !== "gcThePlace")
    .map(([, text]) =>
      String(text).replace(/\{(\w+)\}/g, (_m, name) =>
        name === "action" ? "Ge halsbandet till Emma" : "Emma",
      ),
    );

for (const width of [1280, 390])
  for (const language of ["en", "sv", "nb"] as const)
    it.skipIf(!chromium)(
      `keeps the field in place whatever she says, ${language} at ${width} px, with the introduction and when quiet`,
      async () => {
        const tab = await browser.newPage({
          viewport: { width, height: width === 390 ? 844 : 800 },
        });
        try {
          const tops = new Set<number>();
          const titles = Object.values(questionNames).map((key) =>
            String((allLabels[language] as Record<string, unknown>)[key]),
          );
          const nudges = ["", ...lines(language)];
          const longest = (list: string[]) => [...list].sort((x, y) => y.length - x.length)[0]!;
          const measure = async (title: string, line: string, intro: boolean, quiet: boolean) => {
            await tab.setContent(page(title, line, intro, quiet));
            tops.add(
              await tab.evaluate(
                () => document.getElementById("field")!.getBoundingClientRect().top,
              ),
            );
          };
          // Every question with her longest line, and every line under her longest question.
          for (const title of titles) await measure(title, longest(nudges), false, false);
          for (const line of nudges) {
            await measure(longest(titles), line, false, false);
            await measure(longest(titles), line, false, true);
          }
          // The introduction takes the line's place under the question, and fits in the same box.
          await measure(longest(titles), String(allLabels[language].mcIntro), true, false);
          expect([...tops]).toHaveLength(1);
          // Nothing is cut off at the longest question and line, or in the introduction.
          for (const [title, line, intro] of [
            [longest(titles), longest(nudges), false],
            [longest(titles), String(allLabels[language].mcIntro), true],
          ] as const) {
            await tab.setContent(page(title, line, intro, false));
            const fits = await tab.evaluate(() => {
              const bubbles = document.querySelector(".companion__bubbles") as HTMLElement;
              return bubbles.scrollHeight <= bubbles.clientHeight + 1;
            });
            expect(fits).toBe(true);
          }
        } finally {
          await tab.close();
        }
      },
    );
