export type TokenType =
  | "earth"
  | "ice"
  | "fire"
  | "storm"
  | "sword"
  | "arrow"
  | "shield"
  | "radiance"
  | "darkness";

export type Token = { type: TokenType; count: number };

export type TokenCategory = "elemental" | "physical" | "abstract";

export type TokenInfo = { name: string; category: TokenCategory };

export const TOKEN_INFO: Record<TokenType, TokenInfo> = {
  earth: { name: "Earth", category: "elemental" },
  ice: { name: "Ice", category: "elemental" },
  fire: { name: "Fire", category: "elemental" },
  storm: { name: "Storm", category: "elemental" },
  sword: { name: "Sword", category: "physical" },
  arrow: { name: "Arrow", category: "physical" },
  shield: { name: "Shield", category: "physical" },
  radiance: { name: "Radiance", category: "abstract" },
  darkness: { name: "Darkness", category: "abstract" },
};

export const ELEMENTS = (Object.keys(TOKEN_INFO) as TokenType[]).filter(
  (type) => TOKEN_INFO[type].category === "elemental",
);

// Listed in cancel priority: Shield cancels Arrows before Swords.
export const OPPOSING_PAIRS: [TokenType, TokenType][] = [
  ["fire", "ice"],
  ["earth", "storm"],
  ["shield", "arrow"],
  ["shield", "sword"],
  ["radiance", "darkness"],
];

export function opposites(type: TokenType): TokenType[] {
  return OPPOSING_PAIRS.flatMap(([first, second]) => {
    if (first === type) {
      return [second];
    }
    return second === type ? [first] : [];
  });
}

export function isTokenType(value: string): value is TokenType {
  return value in TOKEN_INFO;
}

export function countOf(tokens: Token[], type: TokenType): number {
  return tokens.find((token) => token.type === type)?.count ?? 0;
}

export function addCount(tokens: Token[], type: TokenType, amount: number): Token[] {
  const count = countOf(tokens, type) + amount;
  if (count <= 0) {
    return tokens.filter((token) => token.type !== type);
  }
  if (tokens.some((token) => token.type === type)) {
    return tokens.map((token) => (token.type === type ? { type, count } : token));
  }
  return [...tokens, { type, count }];
}
