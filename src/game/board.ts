export const BOARD_COLUMNS = 5;
export const BOARD_ROWS = 6;

export type Position = { column: number; row: number };

export const ROOK_DIRECTIONS: Position[] = [
  { column: 0, row: -1 },
  { column: 1, row: 0 },
  { column: 0, row: 1 },
  { column: -1, row: 0 },
];

export const DIAGONAL_DIRECTIONS: Position[] = [
  { column: 1, row: -1 },
  { column: 1, row: 1 },
  { column: -1, row: 1 },
  { column: -1, row: -1 },
];

export function samePosition(a: Position, b: Position) {
  return a.column === b.column && a.row === b.row;
}

export function isOnBoard({ column, row }: Position) {
  return column >= 0 && column < BOARD_COLUMNS && row >= 0 && row < BOARD_ROWS;
}

export function allPositions(): Position[] {
  return Array.from({ length: BOARD_ROWS }, (_, row) =>
    Array.from({ length: BOARD_COLUMNS }, (_, column) => ({ column, row })),
  ).flat();
}

export function straightLineTiles(
  origin: Position,
  maxDistance: number,
  isBlocked: (position: Position) => boolean,
  directions = ROOK_DIRECTIONS,
): Position[] {
  return directions.flatMap((direction) => {
    const reachable: Position[] = [];
    for (let distance = 1; distance <= maxDistance; distance++) {
      const next = step(origin, direction, distance);
      if (!isOnBoard(next) || isBlocked(next)) {
        break;
      }
      reachable.push(next);
    }
    return reachable;
  });
}

export function step({ column, row }: Position, direction: Position, distance = 1): Position {
  return { column: column + direction.column * distance, row: row + direction.row * distance };
}

export function adjacentPositions(position: Position): Position[] {
  return ROOK_DIRECTIONS.map((direction) => step(position, direction)).filter(isOnBoard);
}

export function surroundingPositions(position: Position): Position[] {
  return [...ROOK_DIRECTIONS, ...DIAGONAL_DIRECTIONS].map((direction) => step(position, direction)).filter(isOnBoard);
}

export function directionTo(from: Position, to: Position): Position {
  return { column: Math.sign(to.column - from.column), row: Math.sign(to.row - from.row) };
}

export function distanceBetween(from: Position, to: Position) {
  return Math.max(Math.abs(to.column - from.column), Math.abs(to.row - from.row));
}

export function pathTo(from: Position, to: Position): Position[] {
  const direction = directionTo(from, to);
  return Array.from({ length: distanceBetween(from, to) }, (_, index) => step(from, direction, index + 1));
}
