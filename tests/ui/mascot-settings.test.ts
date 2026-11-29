// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_MASCOT,
  MASCOT_POSES,
  MOODS,
  dismissIntro,
  readLessHelp,
  readMascot,
  setLessHelp,
  setMascot,
  shouldShowIntro,
} from "../../src/ui/mascot/mascot";

beforeEach(() => localStorage.clear());

describe("the choice of assistant", () => {
  it("is Kaamilla for someone who has never chosen, and an explicit None stays None", () => {
    expect(readMascot()).toBe(DEFAULT_MASCOT);
    expect(DEFAULT_MASCOT).toBe("kaamilla");
    setMascot("none");
    expect(readMascot()).toBe("none");
    setMascot("kaamy");
    expect(readMascot()).toBe("kaamy");
  });

  it("shows the intro once, and not at all after any choice, Kaamilla again too", () => {
    expect(shouldShowIntro()).toBe(true);
    dismissIntro();
    expect(shouldShowIntro()).toBe(false);
    localStorage.clear();
    setMascot("kaamilla");
    expect(shouldShowIntro()).toBe(false);
  });

  it("remembers show less help, and it is off to begin with", () => {
    expect(readLessHelp()).toBe(false);
    setLessHelp(true);
    expect(readLessHelp()).toBe(true);
    setLessHelp(false);
    expect(readLessHelp()).toBe(false);
  });

  it("has a picture for every figure in every state, as the poses table says", () => {
    expect(MASCOT_POSES.kaamilla).toEqual({
      thinking: "/mascots/kaamilla-thinking.png",
      idea: "/mascots/kaamilla-idea.png",
      shrug: "/mascots/kaamilla-shrug.png",
      cheer: "/mascots/kaamilla-laugh.png",
    });
    expect(MASCOT_POSES.kaamy.idea).toBe("/mascots/kaamy-coffee.png");
    expect(MASCOT_POSES.kaamy.cheer).toBe("/mascots/kaamy-thumbsup.png");
    expect(MASCOT_POSES.kaambot.idea).toBe("/mascots/kaambot-books.png");
    expect(MASCOT_POSES.kaambot.thinking).toBe("/mascots/kaambot.png");
    expect(MASCOT_POSES.kaambot.shrug).toBe("/mascots/kaambot.png");
    for (const figure of Object.values(MASCOT_POSES))
      for (const mood of MOODS) expect(figure[mood]).toMatch(/^\/mascots\/.+\.png$/);
  });
});
