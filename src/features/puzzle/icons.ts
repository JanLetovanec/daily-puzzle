import type { FC, SVGProps } from "react";
import type { HeroClass } from "@/game/heroes";
import type { MonsterKind } from "@/game/monsters";
import type { StatusId, TileStatusId } from "@/game/statuses";
import type { TokenType } from "@/game/tokens";
import absorb from "@/assets/actions/absorb.svg";
import backstab from "@/assets/actions/backstab.svg";
import blastOff from "@/assets/actions/blastOff.svg";
import bless from "@/assets/actions/bless.svg";
import blessedWater from "@/assets/actions/blessedWater.svg";
import blind from "@/assets/actions/blind.svg";
import charge from "@/assets/actions/charge.svg";
import chill from "@/assets/actions/chill.svg";
import closedCircuit from "@/assets/actions/closedCircuit.svg";
import diagonalMove from "@/assets/actions/diagonalMove.svg";
import dustBomb from "@/assets/actions/dustBomb.svg";
import elementalBlade from "@/assets/actions/elementalBlade.svg";
import electrocute from "@/assets/actions/electrocute.svg";
import elementalWalk from "@/assets/actions/elementalWalk.svg";
import embrittle from "@/assets/actions/embrittle.svg";
import excavate from "@/assets/actions/excavate.svg";
import fanTheFlames from "@/assets/actions/fanTheFlames.svg";
import fireball from "@/assets/actions/fireball.svg";
import flamingSlash from "@/assets/actions/flamingSlash.svg";
import flank from "@/assets/actions/flank.svg";
import flashFreeze from "@/assets/actions/flashFreeze.svg";
import freezeGround from "@/assets/actions/freezeGround.svg";
import frostWalk from "@/assets/actions/frostWalk.svg";
import guard from "@/assets/actions/guard.svg";
import hallowedGround from "@/assets/actions/hallowedGround.svg";
import haste from "@/assets/actions/haste.svg";
import holyFire from "@/assets/actions/holyFire.svg";
import ironSkin from "@/assets/actions/ironSkin.svg";
import kindle from "@/assets/actions/kindle.svg";
import magicMissile from "@/assets/actions/magicMissile.svg";
import move from "@/assets/actions/move.svg";
import overcharge from "@/assets/actions/overcharge.svg";
import petrify from "@/assets/actions/petrify.svg";
import pound from "@/assets/actions/pound.svg";
import pray from "@/assets/actions/pray.svg";
import root from "@/assets/actions/root.svg";
import scorch from "@/assets/actions/scorch.svg";
import scrying from "@/assets/actions/scrying.svg";
import searingFlame from "@/assets/actions/searingFlame.svg";
import shadowBlade from "@/assets/actions/shadowBlade.svg";
import shapeEarth from "@/assets/actions/shapeEarth.svg";
import shieldBash from "@/assets/actions/shieldBash.svg";
import skulk from "@/assets/actions/skulk.svg";
import slidingShove from "@/assets/actions/slidingShove.svg";
import smite from "@/assets/actions/smite.svg";
import sneak from "@/assets/actions/sneak.svg";
import spreadFire from "@/assets/actions/spreadFire.svg";
import standGround from "@/assets/actions/standGround.svg";
import steam from "@/assets/actions/steam.svg";
import stomp from "@/assets/actions/stomp.svg";
import stormCloud from "@/assets/actions/stormCloud.svg";
import strongWind from "@/assets/actions/strongWind.svg";
import sweep from "@/assets/actions/sweep.svg";
import tailwind from "@/assets/actions/tailwind.svg";
import teleport from "@/assets/actions/teleport.svg";
import tremorSense from "@/assets/actions/tremorSense.svg";
import ward from "@/assets/actions/ward.svg";
import waterStream from "@/assets/actions/waterStream.svg";
import windUp from "@/assets/actions/windUp.svg";
import zap from "@/assets/actions/zap.svg";
import blinded from "@/assets/statuses/blinded.svg";
import brittle from "@/assets/statuses/brittle.svg";
import darkOoze from "@/assets/statuses/darkOoze.svg";
import electrocuted from "@/assets/statuses/electrocuted.svg";
import evasive from "@/assets/statuses/evasive.svg";
import fireBurst from "@/assets/statuses/fireBurst.svg";
import fog from "@/assets/statuses/fog.svg";
import frozen from "@/assets/statuses/frozen.svg";
import nocturnal from "@/assets/statuses/nocturnal.svg";
import overwatch from "@/assets/statuses/overwatch.svg";
import retaliate from "@/assets/statuses/retaliate.svg";
import rooted from "@/assets/statuses/rooted.svg";
import scryingStatus from "@/assets/statuses/scrying.svg";
import slippery from "@/assets/statuses/slippery.svg";
import spew from "@/assets/statuses/spew.svg";
import spiritWard from "@/assets/statuses/spiritWard.svg";
import tremorSenseStatus from "@/assets/statuses/tremorSense.svg";
import wall from "@/assets/statuses/wall.svg";
import arrow from "@/assets/tokens/arrow.svg";
import darkness from "@/assets/tokens/darkness.svg";
import earth from "@/assets/tokens/earth.svg";
import fire from "@/assets/tokens/fire.svg";
import ice from "@/assets/tokens/ice.svg";
import radiance from "@/assets/tokens/radiance.svg";
import shield from "@/assets/tokens/shield.svg";
import storm from "@/assets/tokens/storm.svg";
import sword from "@/assets/tokens/sword.svg";
import bat from "@/assets/units/bat.svg";
import cryophant from "@/assets/units/cryophant.svg";
import goblin from "@/assets/units/goblin.svg";
import helmet from "@/assets/units/helmet.svg";
import hood from "@/assets/units/hood.svg";
import imp from "@/assets/units/imp.svg";
import lithurge from "@/assets/units/lithurge.svg";
import mitre from "@/assets/units/mitre.svg";
import ogre from "@/assets/units/ogre.svg";
import pyromancer from "@/assets/units/pyromancer.svg";
import rat from "@/assets/units/rat.svg";
import shaman from "@/assets/units/shaman.svg";
import tempestarius from "@/assets/units/tempestarius.svg";
import toad from "@/assets/units/toad.svg";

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
  absorb,
  backstab,
  blastOff,
  bless,
  blessedWater,
  blind,
  charge,
  chill,
  closedCircuit,
  diagonalMove,
  dustBomb,
  elementalBlade,
  electrocute,
  elementalWalk,
  embrittle,
  excavate,
  fanTheFlames,
  fireball,
  flamingSlash,
  flank,
  flashFreeze,
  ironSkin,
  freezeGround,
  frostWalk,
  guard,
  hallowedGround,
  haste,
  holyFire,
  kindle,
  magicMissile,
  move,
  overcharge,
  petrify,
  pound,
  pray,
  root,
  scorch,
  scrying,
  searingFlame,
  shapeEarth,
  shadowBlade,
  shieldBash,
  skulk,
  slidingShove,
  smite,
  sneak,
  spreadFire,
  standGround,
  steam,
  stomp,
  stormCloud,
  strongWind,
  sweep,
  tailwind,
  teleport,
  tremorSense,
  ward,
  waterStream,
  windUp,
  zap,
};

export const STATUS_ICONS: Record<StatusId, SvgIcon> = {
  blocking: guard,
  blockingArea: standGround,
  holy: smite,
  flamingBlade: flamingSlash,
  hasted: haste,
  tremorSense: tremorSenseStatus,
  retaliate,
  overwatch,
  fireBurst,
  evasive,
  nocturnal,
  spiritWard,
  spew,
  blinded,
  electrocuted,
  scrying: scryingStatus,
  frozen,
  brittle,
  rooted,
};

export const TILE_STATUS_ICONS: Record<TileStatusId, SvgIcon> = {
  hallowed: hallowedGround,
  fog,
  slippery,
  wall,
  darkOoze,
};

export const HERO_ICONS: Record<HeroClass, SvgIcon> = {
  Fighter: helmet,
  Priest: mitre,
  Rogue: hood,
  Pyromancer: pyromancer,
  Tempestarius: tempestarius,
  Cryophant: cryophant,
  Lithurge: lithurge,
};

export const MONSTER_ICONS: Record<MonsterKind, SvgIcon> = { goblin, imp, ogre, rat, bat, shaman, toad };
