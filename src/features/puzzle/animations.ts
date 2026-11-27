import { useEffect, useRef, type RefObject } from "react";
import { directionTo, type Position } from "@/game/board";
import type { StepCause } from "@/game/steps";
import type { Phase } from "./usePresence";

export type Animation = { keyframes: Keyframe[]; options: KeyframeAnimationOptions };

export const SHAKE: Animation = {
  keyframes: [
    { transform: "translateX(0)" },
    { transform: "translateX(-7px)" },
    { transform: "translateX(6px)" },
    { transform: "translateX(-4px)" },
    { transform: "translateX(2px)" },
    { transform: "translateX(0)" },
  ],
  options: { duration: 320, easing: "ease-out" },
};

export const POP: Animation = {
  keyframes: [{ transform: "scale(1)" }, { transform: "scale(1.6)", offset: 0.3 }, { transform: "scale(1)" }],
  options: { duration: 320, easing: "ease-out" },
};

export const GROW_IN: Animation = {
  keyframes: [
    { transform: "scale(0)", opacity: 0 },
    { transform: "scale(1.35)", opacity: 1, offset: 0.6 },
    { transform: "scale(1)", opacity: 1 },
  ],
  options: { duration: 340, easing: "ease-out" },
};

export const VANISH: Animation = {
  keyframes: [
    { transform: "scale(1)", opacity: 1 },
    { transform: "scale(1.15)", opacity: 1, offset: 0.3 },
    { transform: "scale(0.2)", opacity: 0 },
  ],
  options: { duration: 420, delay: 180, easing: "ease-in", fill: "forwards" },
};

export const FADE_OUT: Animation = {
  keyframes: [
    { transform: "scale(1)", opacity: 1 },
    { transform: "scale(0.4)", opacity: 0 },
  ],
  options: { duration: 260, easing: "ease-in", fill: "forwards" },
};

function teleportFrom(x: number, y: number, duration: number): Animation {
  const atOrigin = `translate(${x}px, ${y}px) scale(1)`;
  const hiddenAtDestination = "translate(0px, 0px) scale(0.4)";
  return {
    keyframes: [
      { transform: atOrigin, opacity: 1 },
      { transform: atOrigin, opacity: 0, offset: 0.3 },
      { transform: hiddenAtDestination, opacity: 0, offset: 0.3 },
      { transform: hiddenAtDestination, opacity: 0, offset: 0.6, easing: "ease-out" },
      { transform: "translate(0px, 0px) scale(1)", opacity: 1 },
    ],
    options: { duration },
  };
}

const BUMP_DISTANCE = 14;

function bumpToward({ column, row }: Position): Animation {
  return {
    keyframes: [
      { transform: "translate(0, 0)" },
      { transform: `translate(${column * BUMP_DISTANCE}px, ${row * BUMP_DISTANCE}px)`, offset: 0.3 },
      { transform: "translate(0, 0)" },
    ],
    options: { duration: 240, easing: "ease-out" },
  };
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useAnimateOnChange<T>(
  ref: RefObject<Element | null>,
  value: T,
  isWorthAnimating: (previous: T, next: T) => boolean,
  { keyframes, options }: Animation,
) {
  const previous = useRef(value);

  useEffect(() => {
    if (isWorthAnimating(previous.current, value) && !prefersReducedMotion()) {
      ref.current?.animate(keyframes, options);
    }
    previous.current = value;
  }, [ref, value, isWorthAnimating, keyframes, options]);
}

export function useEnterAnimation(ref: RefObject<Element | null>, phase: Phase) {
  const isEntering = phase === "entering";

  useEffect(() => {
    if (isEntering && !prefersReducedMotion()) {
      ref.current?.animate(GROW_IN.keyframes, GROW_IN.options);
    }
  }, [ref, isEntering]);
}

export function useExitAnimation(
  ref: RefObject<Element | null>,
  phase: Phase,
  key: string,
  onExited: (key: string) => void,
  { keyframes, options }: Animation,
) {
  const isLeaving = phase === "leaving";

  useEffect(() => {
    if (!isLeaving) {
      return;
    }
    if (!ref.current || prefersReducedMotion()) {
      onExited(key);
      return;
    }
    const animation = ref.current.animate(keyframes, options);
    animation.finished.then(
      () => onExited(key),
      () => {},
    );
    return () => animation.cancel();
  }, [ref, isLeaving, key, onExited, keyframes, options]);
}

export function useStepMotion(
  ref: RefObject<Element | null>,
  cause: StepCause | undefined,
  { column, row }: Position,
  tileSize: number,
  teleportDuration: number,
) {
  useEffect(() => {
    if (!cause || prefersReducedMotion()) {
      return;
    }
    if (cause.kind === "teleport") {
      const x = (cause.from.column - column) * tileSize;
      const y = (cause.from.row - row) * tileSize;
      const { keyframes, options } = teleportFrom(x, y, teleportDuration);
      ref.current?.animate(keyframes, options);
    }
    if (cause.kind === "blocked") {
      const { keyframes, options } = bumpToward(cause.direction);
      ref.current?.animate(keyframes, options);
    }
    if (cause.kind === "strike") {
      const { keyframes, options } = bumpToward(directionTo({ column, row }, cause.target));
      ref.current?.animate(keyframes, options);
    }
  }, [ref, cause, column, row, tileSize, teleportDuration]);
}

export function decreased(previous: number, next: number) {
  return next < previous;
}

export function gainedAny<T>(previous: T[], next: T[]) {
  return next.some((item) => !previous.includes(item));
}

export function changed<T>(previous: T, next: T) {
  return previous !== next;
}
