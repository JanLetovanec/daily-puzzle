import type { Availability, OptionChoice } from "@/game/actions";
import type { HeroAction } from "@/game/heroes";
import type { StatusId, TileStatusId } from "@/game/statuses";
import { isHero, type Unit } from "@/game/puzzle";
import { TERMS } from "@/game/terms";
import { TOKEN_INFO, isTokenType, type Token, type TokenType } from "@/game/tokens";
import { ACTION_ICONS, STATUS_ICONS, TILE_STATUS_ICONS, TOKEN_ICONS } from "./icons";
import { RuleDetails, type Detail, type DetailClick } from "./RuleDetails";
import styles from "./TilePanel.module.css";

export type { Detail };

export type ChoiceOption = { id: OptionChoice; name: string };

export type Choice = { prompt: string; options: ChoiceOption[]; onPick: (option: ChoiceOption) => void };

type TilePanelProps = {
  unit?: Unit;
  tileTokens: Token[];
  tileStatuses: TileStatusId[];
  choice?: Choice;
  availability: (action: HeroAction) => Availability;
  selectedAction?: HeroAction;
  detail?: Detail;
  onActionClick: (action: HeroAction) => void;
  onDetailClick: DetailClick;
  onCloseDetails: () => void;
};

const UNAVAILABLE_REASONS: Record<Exclude<Availability, "ready">, string> = {
  failed: "The puzzle has failed. Undo to try again.",
  frozen: "Frozen: cannot act until thawed.",
  rooted: "Rooted: cannot move.",
  used: "Already used.",
  cannotPay: "You cannot pay the cost.",
  noTarget: "No valid target.",
};

function unavailableReason(availability: Availability) {
  return availability === "ready" ? undefined : UNAVAILABLE_REASONS[availability];
}

const STATUS_CHIP_ICONS = { ...STATUS_ICONS, ...TILE_STATUS_ICONS };

const AVAILABILITY_STYLES: Record<Availability, string | undefined> = {
  ready: undefined,
  failed: styles.noTarget,
  frozen: styles.noTarget,
  rooted: styles.noTarget,
  used: styles.used,
  cannotPay: styles.cannotPay,
  noTarget: styles.noTarget,
};

function TokenGlyph({ type, className }: { type: TokenType; className: string }) {
  const Icon = TOKEN_ICONS[type];
  return <Icon className={className} aria-hidden />;
}

function ActionIcon({ actionId }: { actionId: string }) {
  const Icon = ACTION_ICONS[actionId];
  if (!Icon) {
    throw new Error(`Missing icon for action "${actionId}" - add an SVG to src/assets/actions and ACTION_ICONS.`);
  }
  return <Icon className={styles.actionIcon} aria-hidden />;
}

function TokenSection({
  title,
  tokens,
  onDetailClick,
}: {
  title: string;
  tokens: Token[];
  onDetailClick: DetailClick;
}) {
  return (
    <div className={styles.sectionRow}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {tokens.length === 0 ? (
        <p className={styles.hint}>No tokens.</p>
      ) : (
        <div className={styles.chips}>
          {tokens.map((token) => (
            <button
              key={token.type}
              type="button"
              className={styles.chip}
              aria-label={`${token.count} ${TOKEN_INFO[token.type].name}`}
              onClick={() => onDetailClick({ kind: "token", type: token.type })}
            >
              <TokenGlyph type={token.type} className={styles.chipIcon} />
              <span>{token.count}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusRow({
  statuses,
  onDetailClick,
}: {
  statuses: (StatusId | TileStatusId)[];
  onDetailClick: DetailClick;
}) {
  return (
    <div className={styles.sectionRow}>
      <div className={styles.chips}>
        {statuses.map((status) => {
          const Icon = STATUS_CHIP_ICONS[status];
          return (
            <button
              key={status}
              type="button"
              className={styles.statusChip}
              onClick={() => onDetailClick({ kind: "term", id: status })}
            >
              <Icon className={styles.chipIcon} aria-hidden />
              <span>{TERMS[status].name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Description({
  selectedAction,
  detail,
  availability,
  onDetailClick,
}: Pick<TilePanelProps, "selectedAction" | "detail" | "availability" | "onDetailClick">) {
  const shown =
    detail ??
    (selectedAction && {
      kind: "action" as const,
      action: selectedAction,
      hint: unavailableReason(availability(selectedAction)),
    });
  return shown ? <RuleDetails detail={shown} onDetailClick={onDetailClick} /> : null;
}

function ChoicePrompt({ choice }: { choice: Choice }) {
  return (
    <div className={styles.choice}>
      <p className={styles.hint}>{choice.prompt}</p>
      {choice.options.length > 0 && (
        <div className={styles.chips}>
          {choice.options.map((option) => (
            <button
              key={option.id}
              type="button"
              className={styles.choiceOption}
              onClick={() => choice.onPick(option)}
            >
              {isTokenType(option.id) ? (
                <TokenGlyph type={option.id} className={styles.actionIcon} />
              ) : (
                <ActionIcon actionId={option.id} />
              )}
              <span>{option.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TilePanel(props: TilePanelProps) {
  const { unit, tileTokens, tileStatuses, choice, availability, selectedAction, detail } = props;
  const { onActionClick, onDetailClick, onCloseDetails } = props;
  const actions = unit && isHero(unit) ? unit.actions : undefined;
  const hasDetails = selectedAction !== undefined || detail !== undefined;
  return (
    <section className={styles.panel} aria-label="Selected tile">
      <div className={styles.info}>
        {choice ? (
          <ChoicePrompt choice={choice} />
        ) : hasDetails ? (
          <div className={styles.details}>
            <Description {...props} />
            <button type="button" className={styles.close} aria-label="Close details" onClick={onCloseDetails}>
              ×
            </button>
          </div>
        ) : (
          <>
            {unit && (
              <>
                <TokenSection
                  title={isHero(unit) ? unit.name : `${unit.name} (${unit.hp} HP)`}
                  tokens={unit.tokens}
                  onDetailClick={onDetailClick}
                />
                {unit.statuses.length > 0 && (
                  <StatusRow statuses={unit.statuses} onDetailClick={onDetailClick} />
                )}
                <hr className={styles.rule} />
              </>
            )}
            <TokenSection title="Floor" tokens={tileTokens} onDetailClick={onDetailClick} />
            {tileStatuses.length > 0 && <StatusRow statuses={tileStatuses} onDetailClick={onDetailClick} />}
          </>
        )}
      </div>

      {actions && (
        <div className={styles.actionsSection}>
          <hr className={styles.rule} />
          <div className={styles.actions}>
            {actions.map((action) => (
              <button
                key={action.id}
                type="button"
                className={[
                  action.id === selectedAction?.id ? styles.actionSelected : styles.action,
                  AVAILABILITY_STYLES[availability(action)],
                ].join(" ")}
                onClick={() => onActionClick(action)}
              >
                <ActionIcon actionId={action.id} />
                <span>{action.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
