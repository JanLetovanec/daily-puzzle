import { describeInterest } from "./interest";
import { actionName, describeLine, moveKey, type Move } from "./moves";
import { describeStep, type SequenceStep } from "./sequence";
import { KIT_SEARCH_MAX_STEPS, type Verification } from "./verify";

const SHOWN_LINES = 3;

function isReordering(line: Move[], other: Move[]) {
  const sortedKeys = (moves: Move[]) => moves.map(moveKey).sort().join(" ");
  return sortedKeys(line) === sortedKeys(other);
}

function otherLinesReport({ otherLines, start }: Verification, line: Move[]): string[] {
  if (!otherLines) {
    return [];
  }
  const { lines, complete } = otherLines;
  if (lines.length === 0) {
    return [complete ? "✓ No other winning line." : "? Ran out of time looking for other winning lines."];
  }
  const reorderings = lines.filter((other) => isReordering(line, other)).length;
  const different = lines.filter((other) => !isReordering(line, other));
  const more = complete ? "" : "+";
  return [
    `! ${lines.length}${more} other winning lines, ${reorderings} of them only reorder yours.`,
    ...[...different, ...lines].slice(0, SHOWN_LINES).map((other) => `    ${describeLine(start, other)}`),
  ];
}

function kitReport({ kit, start }: Verification): string[] {
  const allNeeded = kit.every(({ needed, decoy }) => needed === true || decoy);
  const notSearched = kit.some(({ needed }) => needed === "notSearched");
  return [
    ...(allNeeded ? ["✓ Every used action is needed: there is no win without any one of them."] : []),
    ...(notSearched
      ? [`· Over ${KIT_SEARCH_MAX_STEPS} steps, only the step check covers the actions; no search for wins without each.`]
      : []),
    ...kit.flatMap(({ action, needed, lineWithout, decoy }) => {
      const name = `${action.heroClass} ${actionName(action, action.actionId)}`;
      if (decoy) {
        return [`· Decoy: ${name} is in the kit but not in the solution.`];
      }
      if (needed === false && lineWithout) {
        return [`✗ ${name} is not needed: ${describeLine(start, lineWithout)}`];
      }
      return needed === "outOfTime" ? [`? Ran out of time proving ${name} is needed; only the step check covers it.`] : [];
    }),
  ];
}

export function verificationReport(verification: Verification, steps: SequenceStep[]): string[] {
  const { start, line, unneededSteps } = verification;
  const levelLines = verification.levelProblems.map((problem) => `✗ Level: ${problem}`);
  if (!line) {
    return [...levelLines, `✗ ${verification.problem}`];
  }
  return [
    ...levelLines,
    `✓ The sequence wins: ${describeLine(start, line)}`,
    ...(unneededSteps.length === 0 ? ["✓ Every step is needed: dropping any one of them loses."] : []),
    ...unneededSteps.map((index) => `✗ Dropping step ${index + 1} (${describeStep(steps[index])}) still wins.`),
    ...kitReport(verification),
    ...otherLinesReport(verification, line),
    ...(verification.interest ? [`· ${describeInterest(verification.interest)}`] : []),
  ];
}
