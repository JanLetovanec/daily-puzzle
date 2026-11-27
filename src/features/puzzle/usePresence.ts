import { useCallback, useState } from "react";

export type Phase = "entering" | "present" | "leaving";

export type Presence<T> = { item: T; key: string; phase: Phase };

type Departure<T> = { item: T; index: number };

function sameItems<T>(first: T[], second: T[]) {
  return first.length === second.length && first.every((item, index) => item === second[index]);
}

export function usePresence<T>(items: T[], keyOf: (item: T) => string, capacity = Infinity) {
  const [previous, setPrevious] = useState(items);
  const [entering, setEntering] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<Departure<T>[]>([]);

  if (!sameItems(items, previous)) {
    const keys = items.map(keyOf);
    const previousKeys = previous.map(keyOf);
    const departed = previous.flatMap((item, index) => (keys.includes(keyOf(item)) ? [] : [{ item, index }]));
    setPrevious(items);
    setEntering(keys.filter((key) => !previousKeys.includes(key)));
    const lingering = [...leaving.filter(({ item }) => !keys.includes(keyOf(item))), ...departed];
    setLeaving(items.length + lingering.length > capacity ? [] : lingering);
  }

  const finishLeaving = useCallback(
    (key: string) => setLeaving((current) => current.filter(({ item }) => keyOf(item) !== key)),
    [keyOf],
  );

  const present: Presence<T>[] = items.map((item) => {
    const key = keyOf(item);
    return { item, key, phase: entering.includes(key) ? "entering" : "present" };
  });
  for (const { item, index } of [...leaving].sort((first, second) => first.index - second.index)) {
    present.splice(index, 0, { item, key: keyOf(item), phase: "leaving" });
  }

  return { present, finishLeaving };
}
