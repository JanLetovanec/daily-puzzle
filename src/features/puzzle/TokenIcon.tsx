import type { TokenType } from "@/game/tokens";
import { TOKEN_ICONS } from "./icons";
import styles from "./TokenIcon.module.css";

type TokenIconProps = { type: TokenType; x: number; y: number; size: number };

export function TokenIcon({ type, x, y, size }: TokenIconProps) {
  const Icon = TOKEN_ICONS[type];
  return (
    <Icon
      className={styles.icon}
      x={x - size / 2}
      y={y - size / 2}
      width={size}
      height={size}
    />
  );
}
