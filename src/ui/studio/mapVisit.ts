import type { StudioResume } from "@persistence/IndexedDBRepository";

/** Author navigation only. Never copy a camera position into a world or a player's save. */
export type MapVisit = {
  worldId: string;
  nodeId: string;
  sceneId: string;
  level: string;
  zoom: number;
  left: number;
  top: number;
};

export type EditorResume = StudioResume & { mapVisit?: MapVisit };
