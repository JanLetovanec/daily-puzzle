export type Random = () => number;

export function mulberry32(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function between(random: Random, min: number, max: number) {
  return min + Math.floor(random() * (max - min + 1));
}

export function pick<Item>(random: Random, items: Item[]): Item | undefined {
  return items.length === 0 ? undefined : items[between(random, 0, items.length - 1)];
}

export function shuffled<Item>(random: Random, items: Item[]): Item[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = between(random, 0, index);
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}
