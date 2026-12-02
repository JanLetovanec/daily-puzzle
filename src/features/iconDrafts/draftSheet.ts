export type IconKind = "action" | "unit" | "status" | "token";

export type DraftVariant = { key: string; svg: string; note?: string; recommended?: boolean };

export type ExistingIcon = { name: string; svg: string };

export type DraftGroup = { name: string; kind: IconKind; compare: ExistingIcon[]; variants: DraftVariant[] };

export type DraftSheet = { title: string; groups: DraftGroup[] };

export type Review = { picked: string[]; notes: Record<string, string>; overall: string };

export const EMPTY_REVIEW: Review = { picked: [], notes: {}, overall: "" };

function groupLine({ name, variants }: DraftGroup, { picked, notes, overall }: Review) {
  const keys = variants.map(({ key }) => key);
  const picks = keys.filter((key) => picked.includes(key)).join(", ") || "no pick";
  const comments = [
    ...keys.filter((key) => notes[key]?.trim()).map((key) => `${key}: ${notes[key].trim()}`),
    ...(overall.trim() ? [overall.trim()] : []),
  ];
  return `- ${name}: ${picks}${comments.length > 0 ? ` (${comments.join("; ")})` : ""}`;
}

export function reviewText(sheet: DraftSheet, reviews: Record<string, Review>) {
  const lines = sheet.groups
    .filter(({ variants }) => variants.length > 0)
    .map((group) => groupLine(group, reviews[group.name] ?? EMPTY_REVIEW));
  return [`Icon review: ${sheet.title}`, ...lines].join("\n");
}
