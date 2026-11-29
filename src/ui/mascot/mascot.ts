/**
 * The assistant who keeps the author company: Kaamilla, Kaamy or Kaambot, or none. It is the same
 * figure as in kaampi Write, with the same choice. The choice is for the whole app and is kept per
 * app, as in Write. See docs/guide-look.sv.md, "Följeslagaren".
 */
export type MascotId = "none" | "kaamilla" | "kaamy" | "kaambot";
export type Figure = Exclude<MascotId, "none">;
export const MASCOT_IDS: MascotId[] = ["none", "kaamilla", "kaamy", "kaambot"];
/** Proper names, the same in every language. */
export const MASCOT_NAMES: Record<Figure, string> = {
  kaamilla: "Kaamilla",
  kaamy: "Kaamy",
  kaambot: "Kaambot",
};

/** What the figure is doing in the picture: the state of the work, not the words. */
export type Mood = "thinking" | "idea" | "shrug" | "cheer";
export const MOODS: Mood[] = ["thinking", "idea", "shrug", "cheer"];

/** The picture for each state, as the poses table of the design lists them. */
export const MASCOT_POSES: Record<Figure, Record<Mood, string>> = {
  kaamilla: {
    thinking: "/mascots/kaamilla-thinking.png",
    idea: "/mascots/kaamilla-idea.png",
    shrug: "/mascots/kaamilla-shrug.png",
    cheer: "/mascots/kaamilla-laugh.png",
  },
  kaamy: {
    thinking: "/mascots/kaamy-thinking.png",
    idea: "/mascots/kaamy-coffee.png",
    shrug: "/mascots/kaamy-shrug.png",
    cheer: "/mascots/kaamy-thumbsup.png",
  },
  kaambot: {
    thinking: "/mascots/kaambot.png",
    idea: "/mascots/kaambot-books.png",
    shrug: "/mascots/kaambot.png",
    cheer: "/mascots/kaambot-thumbsup.png",
  },
};

const CHOICE_KEY = "explore.mascot";
const INTRO_KEY = "explore.mascot-intro-seen";
const LESS_KEY = "explore.mascot-less-help";

/** Kaamilla for someone who has never touched the setting. An explicit "none" stays none. */
export const DEFAULT_MASCOT: Figure = "kaamilla";

export function parseMascot(value: string | null | undefined): MascotId {
  return value === "kaamilla" || value === "kaamy" || value === "kaambot" ? value : "none";
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private window: the choice holds until the page is closed */
  }
}

export function readMascot(): MascotId {
  const stored = read(CHOICE_KEY);
  return stored === null ? DEFAULT_MASCOT : parseMascot(stored);
}
/** Whether the author has ever chosen. A choice, including Kaamilla again, retires the intro. */
export function hasChosenMascot(): boolean {
  return read(CHOICE_KEY) !== null;
}
export function readLessHelp(): boolean {
  return read(LESS_KEY) === "1";
}
export function readIntroSeen(): boolean {
  return read(INTRO_KEY) === "1";
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
export function subscribeMascot(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === CHOICE_KEY || event.key === LESS_KEY || event.key === INTRO_KEY) listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/** Any choice in Settings, Kaamilla again too, shows the author knows the setting: no intro after it. */
export function setMascot(mascot: MascotId) {
  write(CHOICE_KEY, mascot);
  write(INTRO_KEY, "1");
  notify();
}
export function setLessHelp(on: boolean) {
  write(LESS_KEY, on ? "1" : "0");
  notify();
}
export function dismissIntro() {
  write(INTRO_KEY, "1");
  notify();
}
/** The intro is shown once, only to someone who has not touched the setting and has not seen it. */
export function shouldShowIntro(): boolean {
  return readMascot() === DEFAULT_MASCOT && !hasChosenMascot() && !readIntroSeen();
}
