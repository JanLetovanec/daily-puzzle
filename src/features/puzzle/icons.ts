import type { FC, SVGProps } from "react";
import type { HeroClass } from "@/game/heroes";
import type { MonsterKind } from "@/game/monsters";
import type { StatusId, TileStatusId } from "@/game/statuses";
import type { TokenType } from "@/game/tokens";
import bless from "@/assets/actions/bless.svg";
import blessedWater from "@/assets/actions/blessedWater.svg";
import charge from "@/assets/actions/charge.svg";
import diagonalMove from "@/assets/actions/diagonalMove.svg";
import elementalBlade from "@/assets/actions/elementalBlade.svg";
import flamingSlash from "@/assets/actions/flamingSlash.svg";
import guard from "@/assets/actions/guard.svg";
import hallowedGround from "@/assets/actions/hallowedGround.svg";
import haste from "@/assets/actions/haste.svg";
import holyFire from "@/assets/actions/holyFire.svg";
import move from "@/assets/actions/move.svg";
import pound from "@/assets/actions/pound.svg";
import pray from "@/assets/actions/pray.svg";
import shadowBlade from "@/assets/actions/shadowBlade.svg";
import shieldBash from "@/assets/actions/shieldBash.svg";
import slidingShove from "@/assets/actions/slidingShove.svg";
import smite from "@/assets/actions/smite.svg";
import standGround from "@/assets/actions/standGround.svg";
import sweep from "@/assets/actions/sweep.svg";
import ward from "@/assets/actions/ward.svg";
import windUp from "@/assets/actions/windUp.svg";
import zap from "@/assets/actions/zap.svg";
import evasive from "@/assets/statuses/evasive.svg";
import fireBurst from "@/assets/statuses/fireBurst.svg";
import overwatch from "@/assets/statuses/overwatch.svg";
import retaliate from "@/assets/statuses/retaliate.svg";
import arrow from "@/assets/tokens/arrow.svg";
import darkness from "@/assets/tokens/darkness.svg";
import earth from "@/assets/tokens/earth.svg";
import fire from "@/assets/tokens/fire.svg";
import ice from "@/assets/tokens/ice.svg";
import radiance from "@/assets/tokens/radiance.svg";
import shield from "@/assets/tokens/shield.svg";
import storm from "@/assets/tokens/storm.svg";
import sword from "@/assets/tokens/sword.svg";
import goblin from "@/assets/units/goblin.svg";
import helmet from "@/assets/units/helmet.svg";
import imp from "@/assets/units/imp.svg";
import mitre from "@/assets/units/mitre.svg";
import ogre from "@/assets/units/ogre.svg";
import rat from "@/assets/units/rat.svg";

type SvgIcon = FC<SVGProps<SVGSVGElement>>;

export const TOKEN_ICONS: Record<TokenType, SvgIcon> = {
  arrow,
  darkness,
  earth,
  fire,
  ice,
  radiance,
  shield,
  storm,
  sword,
};

export const ACTION_ICONS: Record<string, SvgIcon> = {
  bless,
  blessedWater,
  charge,
  diagonalMove,
  elementalBlade,
  flamingSlash,
  guard,
  hallowedGround,
  haste,
  holyFire,
  move,
  pound,
  pray,
  shadowBlade,
  shieldBash,
  slidingShove,
  smite,
  standGround,
  sweep,
  ward,
  windUp,
  zap,
};

export const STATUS_ICONS: Record<StatusId, SvgIcon> = {
  blocking: guard,
  blockingArea: standGround,
  holy: smite,
  flamingBlade: flamingSlash,
  hasted: haste,
  retaliate,
  overwatch,
  fireBurst,
  evasive,
};

export const TILE_STATUS_ICONS: Record<TileStatusId, SvgIcon> = { hallowed: hallowedGround };

export const HERO_ICONS: Record<HeroClass, SvgIcon> = { Fighter: helmet, Priest: mitre };

export const MONSTER_ICONS: Record<MonsterKind, SvgIcon> = { goblin, imp, ogre, rat };
