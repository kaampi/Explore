import type { EncounterAction, EncounterGame } from "./EncounterSchema";
import { actionBlock } from "./EncounterEngine";
import { encounterCommands } from "./intention";
import { actionLabel } from "./narration";
import { actorRevealed, itemRevealed } from "./itemVisibility";

export type PublicCommand = {
  /** Short number such as "a3". Valid only for the list it came from. */
  ref: string;
  label: string;
  action: EncounterAction;
  /** Why the player cannot do this right now. The action is still listed. */
  blocked?: string;
};

function interactionIsSecret(game: EncounterGame, interactionId: string): boolean {
  const { definition: d, state: s } = game;
  const interaction = d.interactions.find((i) => i.id === interactionId);
  if (!interaction) return true;
  const missingRequired = interaction.requiresFlags.some((flag) => !s.flags.includes(flag));
  const excluded = interaction.excludesFlags.some((flag) => s.flags.includes(flag));
  const takesHiddenItem = [...interaction.success.effects, ...interaction.failure.effects].some(
    (effect) => effect.kind === "take-item" && !itemRevealed(game.definition, s, effect.itemId),
  );
  // Someone who is hidden is not named: a conversation or an action about them is not listed at all.
  const counterparty = interaction.counterpartyId
    ? s.actors[interaction.counterpartyId]
    : undefined;
  const aboutHiddenPerson = !!counterparty && !actorRevealed(s, counterparty);
  return missingRequired || excluded || takesHiddenItem || aboutHiddenPerson;
}

/** Searching is always offered in exploration. Resolve only the first eligible find. */
export function searchAction(game: EncounterGame): EncounterAction | undefined {
  const { definition: d, state: s } = game;
  if (s.phase !== "exploration") return;
  for (const item of d.interactions) {
    if (!item.search || s.attempts.includes(item.id)) continue;
    if (interactionIsSecret(game, item.id)) continue;
    const action = { kind: "interaction" as const, interactionId: item.id };
    if (!actionBlock(d, s, action)) return action;
  }
}

function isHiddenSharedDoorAction(game: EncounterGame, action: EncounterAction): boolean {
  if (action.kind !== "interact") return false;
  const door = game.state.barriers[action.barrierId];
  if (!door?.shared) return false;
  const wantedOperation = door.locked ? "unlock" : "open";
  const useful = !door.open && action.operation === wantedOperation;
  return !useful;
}

/**
 * The one list of things the player may choose. The panel draws its buttons from it and
 * the AI may only point at one of its entries.
 *
 * Secret opportunities (flag conditions not met) are left out. Actions that are blocked for
 * other reasons stay in, with the reason, so the player learns why they do not work.
 */
export function publicCommands(game: EncounterGame): PublicCommand[] {
  const { definition: d, state: s } = game;
  return encounterCommands(game)
    .filter((action) => {
      if (action.kind === "interaction") return !interactionIsSecret(game, action.interactionId);
      return !isHiddenSharedDoorAction(game, action);
    })
    .map((action, index) => {
      const blocked = actionBlock(d, s, action);
      return {
        ref: `a${index + 1}`,
        label: actionLabel(d, s, action),
        action,
        ...(blocked ? { blocked } : {}),
      };
    });
}

/**
 * Up to three things to suggest under "What do you do?", never one that is blocked, in this order:
 * what can be done with the person the player is talking to and is not done, then other things
 * that can be done here and are not done, then doors that can be unlocked or opened, then
 * "Look around". Fights and turns are not suggested; the list of everything is "More choices".
 */
export function suggestedCommands(
  game: EncounterGame,
  addresseeId?: string,
  limit = 3,
): PublicCommand[] {
  const { definition: d, state: s } = game;
  if (s.phase !== "exploration") return [];
  const open = publicCommands(game).filter((command) => !command.blocked);
  const interactionOf = (command: PublicCommand) =>
    command.action.kind === "interaction"
      ? d.interactions.find(
          (i) => i.id === (command.action as { interactionId: string }).interactionId,
        )
      : undefined;
  const undone = (command: PublicCommand) => {
    const interaction = interactionOf(command);
    return !!interaction && !s.attempts.includes(interaction.id);
  };
  const withThem = open.filter(
    (command) =>
      undone(command) && !!addresseeId && interactionOf(command)?.counterpartyId === addresseeId,
  );
  const elsewhere = open.filter(
    (command) =>
      undone(command) && !(addresseeId && interactionOf(command)?.counterpartyId === addresseeId),
  );
  const doors = open.filter((command) => {
    if (command.action.kind !== "interact") return false;
    const door = s.barriers[command.action.barrierId];
    if (!door || door.open) return false;
    return command.action.operation === (door.locked ? "unlock" : "open");
  });
  const look = open.filter((command) => command.action.kind === "look");
  const seen = new Set<string>();
  return [...withThem, ...elsewhere, ...doors, ...look]
    .filter((command) => {
      const key = JSON.stringify(command.action);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

export type CommandKind = "talk" | "item" | "look" | "door" | "move" | "fight";

/** What sort of thing a command is, for its picture: talking, a thing, looking, a door, moving, fighting. */
export function commandKind(game: EncounterGame, command: PublicCommand): CommandKind {
  const action = command.action;
  if (action.kind === "look") return "look";
  if (action.kind === "interact") return "door";
  if (action.kind === "move") return "move";
  if (action.kind === "attack" || action.kind === "defend" || action.kind === "end-turn")
    return "fight";
  if (action.kind === "interaction") {
    const interaction = game.definition.interactions.find((i) => i.id === action.interactionId);
    if (interaction?.counterpartyId) return "talk";
    const touchesThings =
      !!interaction?.requiresItems.length ||
      [...(interaction?.success.effects ?? []), ...(interaction?.failure.effects ?? [])].some(
        (effect) => effect.kind === "take-item" || effect.kind === "transfer-item",
      );
    return touchesThings ? "item" : "look";
  }
  return "look";
}

export type CommandGroup = {
  group: "people" | "things" | "places" | "fight";
  commands: PublicCommand[];
};

/**
 * Everything the player may choose, in four groups: people, things, places in the scene, and
 * fighting. A blocked command is still in its group, with its reason. Empty groups are left out.
 */
export function groupedCommands(game: EncounterGame): CommandGroup[] {
  const groups: CommandGroup[] = [
    { group: "people", commands: [] },
    { group: "things", commands: [] },
    { group: "places", commands: [] },
    { group: "fight", commands: [] },
  ];
  for (const command of publicCommands(game)) {
    const kind = commandKind(game, command);
    const group = { talk: 0, item: 1, look: 2, door: 2, move: 2, fight: 3 }[kind];
    // Examining something that is not a person goes with the things, not with the places.
    const target =
      command.action.kind === "interaction" && kind === "look" ? groups[1]! : groups[group]!;
    target.commands.push(command);
  }
  return groups.filter((entry) => entry.commands.length > 0);
}

/** One thing the engine knows about what a thing does, as words to show: never a flag name. */
export type ItemUse =
  | { kind: "opens"; text: string }
  | { kind: "needs"; text: string }
  | { kind: "action"; text: string };

/** The first sentence of a text, at most 160 characters. */
function sentenceOf(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const sentence = /^[\s\S]*?[.!?…](?=\s|$)/.exec(clean)?.[0] ?? clean;
  return sentence.length <= 160 ? sentence : `${sentence.slice(0, 159).trimEnd()}…`;
}

/**
 * What the engine knows a thing does: the doors it opens (a door that has it as its key), what has
 * to be found out before the thing shows (told as what was learned, and left out when there is no
 * telling), and the actions it is part of. Said in words, for the info card.
 */
export function itemUses(game: EncounterGame, itemId: string): ItemUse[] {
  const { definition: d, state: s } = game;
  const uses: ItemUse[] = [];
  for (const door of Object.values(s.barriers))
    if (door.keyId === itemId) uses.push({ kind: "opens", text: door.name });
  const item = d.items.find((entry) => entry.id === itemId);
  for (const flag of item?.requiresFlags ?? []) {
    const source = d.interactions
      .flatMap((action) => [action.success, action.failure])
      .find((outcome) => outcome.effects.some((e) => e.kind === "flag" && e.flag === flag));
    const text = source ? source.learned?.trim() || sentenceOf(source.text) : "";
    if (text) uses.push({ kind: "needs", text });
  }
  for (const action of d.interactions) {
    const involved =
      action.requiresItems.includes(itemId) ||
      [...action.success.effects, ...action.failure.effects].some(
        (effect) =>
          (effect.kind === "take-item" || effect.kind === "transfer-item") &&
          effect.itemId === itemId,
      );
    if (involved) uses.push({ kind: "action", text: action.label });
  }
  return uses;
}
