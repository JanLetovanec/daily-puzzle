import type { Position } from "@/game/board";
import { HERO_TEMPLATES } from "@/game/heroes";
import {
  changeMonsterHp,
  changeTileTokens,
  changeUnitTokens,
  hasWall,
  heroAt,
  placedMonsterAt,
  toggleHeroAction,
  toggleHeroStatus,
  type Level,
} from "@/game/level";
import { MAX_MONSTER_HP, MONSTER_TEMPLATES } from "@/game/monsters";
import { tokensOnTile } from "@/game/puzzle";
import { HERO_STATUS_IDS, tokenNeededFor, type MonsterStatusId } from "@/game/statuses";
import { TERMS } from "@/game/terms";
import { TOKEN_INFO, countOf, type Token, type TokenType } from "@/game/tokens";
import { ACTION_ICONS, TOKEN_ICONS } from "@/features/puzzle/icons";
import { RuleDetails, type Detail, type DetailClick } from "@/features/puzzle/RuleDetails";
import styles from "./LevelEditor.module.css";

const TOKEN_TYPES = Object.keys(TOKEN_INFO) as TokenType[];

type TokenChange = (type: TokenType, amount: number) => void;

function TokenCounters({
  tokens,
  onChange,
  onDetailClick,
}: {
  tokens: Token[];
  onChange: TokenChange;
  onDetailClick: DetailClick;
}) {
  return (
    <div className={styles.counters}>
      {TOKEN_TYPES.map((type) => {
        const Icon = TOKEN_ICONS[type];
        const count = countOf(tokens, type);
        return (
          <div key={type} className={count > 0 ? styles.counterOwned : styles.counter} title={TOKEN_INFO[type].name}>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => onDetailClick({ kind: "token", type })}
              aria-label={`Explain ${TOKEN_INFO[type].name}`}
            >
              <Icon className={styles.counterIcon} aria-hidden />
            </button>
            <button
              type="button"
              className={styles.counterButton}
              onClick={() => onChange(type, -1)}
              disabled={count === 0}
              aria-label={`Remove ${TOKEN_INFO[type].name}`}
            >
              −
            </button>
            <span className={styles.counterCount}>{count}</span>
            <button
              type="button"
              className={styles.counterButton}
              onClick={() => onChange(type, 1)}
              aria-label={`Add ${TOKEN_INFO[type].name}`}
            >
              +
            </button>
          </div>
        );
      })}
    </div>
  );
}

function HpCounter({ hp, onChange }: { hp: number; onChange: (amount: number) => void }) {
  return (
    <div className={styles.counterOwned} title="Hit points">
      <span className={styles.hpLabel}>HP</span>
      <button
        type="button"
        className={styles.counterButton}
        onClick={() => onChange(-1)}
        disabled={hp <= 1}
        aria-label="Lower HP"
      >
        −
      </button>
      <span className={styles.counterCount}>{hp}</span>
      <button
        type="button"
        className={styles.counterButton}
        onClick={() => onChange(1)}
        disabled={hp >= MAX_MONSTER_HP}
        aria-label="Raise HP"
      >
        +
      </button>
    </div>
  );
}

function GimmickHelp({ gimmick, onDetailClick }: { gimmick: MonsterStatusId; onDetailClick: DetailClick }) {
  const token = tokenNeededFor(gimmick);
  return (
    <>
      <RuleDetails detail={{ kind: "term", id: gimmick }} onDetailClick={onDetailClick} />
      {token && (
        <small className={styles.muted}>
          Give it {TOKEN_INFO[token].name} (on it or its tile), or {TERMS[gimmick].name} ends when play starts.
        </small>
      )}
    </>
  );
}

type EditPanelProps = {
  level: Level;
  tile: Position;
  onChange: (level: Level) => void;
  onDetailClick: DetailClick;
};

export function DetailsBox({ detail, onDetailClick }: { detail?: Detail; onDetailClick: DetailClick }) {
  return (
    <section className={styles.detailsBox} aria-label="Details">
      {detail ? (
        <RuleDetails detail={detail} onDetailClick={onDetailClick} />
      ) : (
        <p className={styles.muted}>Click a token icon, status or action name to see what it does.</p>
      )}
    </section>
  );
}

export function EditPanel({ level, tile, onChange, onDetailClick }: EditPanelProps) {
  const hero = heroAt(level, tile);
  const monster = placedMonsterAt(level, tile);
  const unitName = hero?.heroClass ?? (monster && MONSTER_TEMPLATES[monster.kind].name);
  const unitTokens = hero?.tokens ?? monster?.tokens;
  const changeUnit: TokenChange = (type, amount) => onChange(changeUnitTokens(level, tile, type, amount));
  const changeTile: TokenChange = (type, amount) => onChange(changeTileTokens(level, tile, type, amount));

  return (
    <aside className={styles.panel}>
      <h2 className={styles.panelTitle}>
        Tile {tile.column},{tile.row}
      </h2>
      {hasWall(level, tile) ? (
        <p className={styles.muted}>A wall: units and sight stop here, like the board edge.</p>
      ) : (
        <>
          <div className={styles.twoColumns}>
            {unitName && unitTokens && (
              <section className={styles.panelSection}>
                <h3 className={styles.sectionTitle}>{unitName} tokens</h3>
                <TokenCounters tokens={unitTokens} onChange={changeUnit} onDetailClick={onDetailClick} />
              </section>
            )}
            <section className={styles.panelSection}>
              <h3 className={styles.sectionTitle}>Tile tokens</h3>
              <TokenCounters tokens={tokensOnTile(level, tile)} onChange={changeTile} onDetailClick={onDetailClick} />
            </section>
          </div>
          {monster && (
            <section className={styles.panelSection}>
              <h3 className={styles.sectionTitle}>{unitName}</h3>
              <div className={styles.counters}>
                <HpCounter hp={monster.hp} onChange={(amount) => onChange(changeMonsterHp(level, tile, amount))} />
              </div>
              <GimmickHelp gimmick={MONSTER_TEMPLATES[monster.kind].gimmick} onDetailClick={onDetailClick} />
            </section>
          )}
          {hero && (
            <div className={styles.twoColumns}>
              <section className={styles.panelSection}>
                <h3 className={styles.sectionTitle}>{hero.heroClass} statuses</h3>
                {HERO_STATUS_IDS.map((status) => (
                  <div key={status} className={styles.checkRow}>
                    <input
                      type="checkbox"
                      checked={hero.statuses.includes(status)}
                      onChange={() => onChange(toggleHeroStatus(level, tile, status))}
                      aria-label={`${TERMS[status].name} status`}
                    />
                    <button
                      type="button"
                      className={styles.nameButton}
                      onClick={() => onDetailClick({ kind: "term", id: status })}
                    >
                      {TERMS[status].name}
                    </button>
                  </div>
                ))}
                <small className={styles.muted}>
                  A status without its token (on the hero or its tile) ends when play starts.
                </small>
              </section>
              <section className={styles.panelSection}>
                <h3 className={styles.sectionTitle}>{hero.heroClass} actions</h3>
                {HERO_TEMPLATES[hero.heroClass].actions.map((action) => {
                  const Icon = ACTION_ICONS[action.id];
                  return (
                    <div key={action.id} className={styles.checkRow}>
                      <input
                        type="checkbox"
                        checked={hero.actions.includes(action.id)}
                        onChange={() => onChange(toggleHeroAction(level, tile, action.id))}
                        aria-label={`${action.name} action`}
                      />
                      <button
                        type="button"
                        className={styles.nameButton}
                        onClick={() => onDetailClick({ kind: "action", action })}
                      >
                        <Icon className={styles.actionIcon} aria-hidden />
                        {action.name}
                      </button>
                    </div>
                  );
                })}
              </section>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
