import type { Position } from "./board";
import type { MonsterStatusId, StatusId } from "./statuses";
import type { Token } from "./tokens";

export type Monster = {
  id: string;
  kind: MonsterKind;
  name: string;
  position: Position;
  hp: number;
  tokens: Token[];
  statuses: StatusId[];
};

export type MonsterKind = "goblin" | "imp" | "ogre" | "rat" | "bat" | "shaman" | "toad";

export type MonsterTemplate = { name: string; hp: number; gimmick: MonsterStatusId };

export const MAX_MONSTER_HP = 3;

export const MONSTER_TEMPLATES: Record<MonsterKind, MonsterTemplate> = {
  rat: { name: "Rat", hp: 1, gimmick: "evasive" },
  goblin: { name: "Goblin", hp: 2, gimmick: "overwatch" },
  imp: { name: "Imp", hp: 1, gimmick: "fireBurst" },
  ogre: { name: "Ogre", hp: 3, gimmick: "retaliate" },
  bat: { name: "Bat", hp: 1, gimmick: "nocturnal" },
  shaman: { name: "Shaman", hp: 2, gimmick: "spiritWard" },
  toad: { name: "Poison Toad", hp: 1, gimmick: "spew" },
};

export function isArmed({ kind, statuses }: Monster) {
  return statuses.includes(MONSTER_TEMPLATES[kind].gimmick);
}
