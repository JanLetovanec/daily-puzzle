import { Fragment } from "react";
import type { HeroAction } from "@/game/heroes";
import { TERMS, type RuleText, type TermId } from "@/game/terms";
import { TOKEN_INFO, opposites, type TokenType } from "@/game/tokens";
import { TOKEN_ICONS } from "./icons";
import styles from "./RuleDetails.module.css";

export type Detail =
  | { kind: "token"; type: TokenType }
  | { kind: "term"; id: TermId }
  | { kind: "action"; action: HeroAction; hint?: string };

export type DetailClick = (detail: Detail) => void;

const RULE_MARKUP = /(\{[a-z]+\}|\[\[[a-zA-Z]+(?:\|[^\]]+)?\]\]|\*\*[^*]+\*\*)/;

function isTokenType(value: string): value is TokenType {
  return value in TOKEN_INFO;
}

function isTermId(value: string): value is TermId {
  return value in TERMS;
}

function TokenGlyph({ type }: { type: TokenType }) {
  const Icon = TOKEN_ICONS[type];
  return <Icon className={styles.inlineIcon} aria-hidden />;
}

function TokenLink({ type, onDetailClick }: { type: TokenType; onDetailClick: DetailClick }) {
  return (
    <button type="button" className={styles.inlineLink} onClick={() => onDetailClick({ kind: "token", type })}>
      <TokenGlyph type={type} />
      {TOKEN_INFO[type].name}
    </button>
  );
}

function RulePart({ part, onDetailClick }: { part: string; onDetailClick: DetailClick }) {
  const token = part.match(/^\{([a-z]+)\}$/);
  if (token) {
    if (!isTokenType(token[1])) {
      throw new Error(`Unknown token "${token[1]}" in rule text.`);
    }
    return <TokenLink type={token[1]} onDetailClick={onDetailClick} />;
  }
  const term = part.match(/^\[\[([a-zA-Z]+)(?:\|(.+))?\]\]$/);
  if (term) {
    const id = term[1];
    if (!isTermId(id)) {
      throw new Error(`Unknown term "${id}" in rule text - add it to TERMS.`);
    }
    return (
      <button type="button" className={styles.inlineLink} onClick={() => onDetailClick({ kind: "term", id })}>
        {term[2] ?? TERMS[id].name}
      </button>
    );
  }
  const bold = part.match(/^\*\*(.+)\*\*$/);
  if (bold) {
    return <strong>{bold[1]}</strong>;
  }
  return part;
}

function RuleTextView({ text, onDetailClick }: { text: RuleText; onDetailClick: DetailClick }) {
  return text
    .split(RULE_MARKUP)
    .map((part, index) => <RulePart key={index} part={part} onDetailClick={onDetailClick} />);
}

function RuleLine({ label, text, onDetailClick }: { label: string; text: RuleText; onDetailClick: DetailClick }) {
  return (
    <p>
      <strong>{label}:</strong> <RuleTextView text={text} onDetailClick={onDetailClick} />
    </p>
  );
}

function ActionEntry({ action, hint, onDetailClick }: { action: HeroAction; hint?: string; onDetailClick: DetailClick }) {
  return (
    <div className={styles.description}>
      <strong>{action.name}</strong>
      {hint && <p className={styles.hint}>{hint}</p>}
      {action.cost && <RuleLine label="Cost" text={action.cost} onDetailClick={onDetailClick} />}
      <RuleLine label="Target" text={action.target} onDetailClick={onDetailClick} />
      <RuleLine label="Effect" text={action.effect} onDetailClick={onDetailClick} />
    </div>
  );
}

function TermEntry({ id, onDetailClick }: { id: TermId; onDetailClick: DetailClick }) {
  const term = TERMS[id];
  if ("ends" in term) {
    return (
      <div className={styles.description}>
        <strong>{term.name}</strong>
        <RuleLine label="Effect" text={term.effect} onDetailClick={onDetailClick} />
        <RuleLine label="Ends" text={term.ends} onDetailClick={onDetailClick} />
      </div>
    );
  }
  return (
    <p className={styles.description}>
      <strong>{term.name}:</strong> <RuleTextView text={term.text} onDetailClick={onDetailClick} />
    </p>
  );
}

function TokenEntry({ type, onDetailClick }: { type: TokenType; onDetailClick: DetailClick }) {
  return (
    <p className={styles.description}>
      <strong className={styles.tokenName}>
        <TokenGlyph type={type} />
        {TOKEN_INFO[type].name}:
      </strong>{" "}
      Cancels with{" "}
      {opposites(type).map((cancelled, index) => (
        <Fragment key={cancelled}>
          {index > 0 && ", then "}
          <TokenLink type={cancelled} onDetailClick={onDetailClick} />
        </Fragment>
      ))}
      .
    </p>
  );
}

export function RuleDetails({ detail, onDetailClick }: { detail: Detail; onDetailClick: DetailClick }) {
  switch (detail.kind) {
    case "token":
      return <TokenEntry type={detail.type} onDetailClick={onDetailClick} />;
    case "term":
      return <TermEntry id={detail.id} onDetailClick={onDetailClick} />;
    case "action":
      return <ActionEntry action={detail.action} hint={detail.hint} onDetailClick={onDetailClick} />;
  }
}
