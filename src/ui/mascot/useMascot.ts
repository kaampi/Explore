import { useSyncExternalStore } from "react";
import {
  readLessHelp,
  readMascot,
  shouldShowIntro,
  subscribeMascot,
  type MascotId,
} from "./mascot";

/** The author's choice of assistant, and whether to show less help, kept up to date. */
export function useMascot(): { mascot: MascotId; lessHelp: boolean; showIntro: boolean } {
  const mascot = useSyncExternalStore(subscribeMascot, readMascot, readMascot);
  const lessHelp = useSyncExternalStore(subscribeMascot, readLessHelp, readLessHelp);
  const showIntro = useSyncExternalStore(subscribeMascot, shouldShowIntro, shouldShowIntro);
  return { mascot, lessHelp, showIntro };
}
