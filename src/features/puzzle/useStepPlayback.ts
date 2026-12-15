import { useEffect, useState } from "react";
import type { Step, StepCause } from "@/game/steps";

export const STEP_DURATION_MS = 220;
export const TELEPORT_DURATION_MS = 500;
export const PUSH_DURATION_MS = 350;
export const STRIKE_DURATION_MS = 320;
export const BURST_DURATION_MS = 450;

const LONGER_STEPS: Partial<Record<StepCause["kind"], number>> = {
  teleport: TELEPORT_DURATION_MS,
  push: PUSH_DURATION_MS,
  shove: PUSH_DURATION_MS,
  strike: STRIKE_DURATION_MS,
  burst: BURST_DURATION_MS,
};

function durationOf({ kind }: StepCause) {
  return LONGER_STEPS[kind] ?? STEP_DURATION_MS;
}

type Playback = { steps: Step[]; index: number };

export function useStepPlayback() {
  const [playback, setPlayback] = useState<Playback>();

  useEffect(() => {
    if (!playback) {
      return;
    }
    const timer = setTimeout(() => {
      const next = playback.index + 1;
      setPlayback(next < playback.steps.length ? { ...playback, index: next } : undefined);
    }, durationOf(playback.steps[playback.index].cause));
    return () => clearTimeout(timer);
  }, [playback]);

  return {
    step: playback?.steps[playback.index],
    isPlaying: playback !== undefined,
    play: (steps: Step[]) => setPlayback({ steps, index: 0 }),
    skip: () => setPlayback(undefined),
  };
}
