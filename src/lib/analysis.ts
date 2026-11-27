import { cubeNet, cubeSizeForEvent, isSolvedNet } from './cube';
import type { EventId, Reconstruction, Step, StepTemplate } from './types';

export const CFOP_TEMPLATE: StepTemplate[] = [
  { label: 'Cross', reference: 8 },
  { label: 'F2L 1', reference: 8 },
  { label: 'F2L 2', reference: 8 },
  { label: 'F2L 3', reference: 8 },
  { label: 'F2L 4', reference: 8 },
  { label: 'OLL', reference: 9 },
  { label: 'PLL', reference: 12 },
];

export const SINGLE_TEMPLATE: StepTemplate[] = [{ label: 'Solution', reference: 0 }];

export function templateForEvent(event: EventId): StepTemplate[] {
  return event === '333' || event === '333oh' || event === '333bld' ? CFOP_TEMPLATE : SINGLE_TEMPLATE;
}

const MOVE_TOKEN = /^(?:\d*[URFDLB]w?|[urfdlb]|[MES])['2]{0,2}$/;

const ROTATION_TOKEN = /^[xyz]['2]?$/;

/** Keeps only whole-cube rotations (x, y, z and their prime/double forms). */
export function normalizeRotations(input: string): string {
  return input
    .split(/\s+/)
    .map((token) => token.replace(/[(),]/g, ''))
    .filter((token) => ROTATION_TOKEN.test(token))
    .join(' ');
}

/** Valid move tokens only, so stray notes in the input do not inflate the count. */
export function splitMoves(input: string): string[] {
  return input
    .split(/\s+/)
    .map((token) => token.replace(/[(),]/g, ''))
    .filter((token) => MOVE_TOKEN.test(token));
}

export function countMoves(input: string): number {
  return splitMoves(input).length;
}

/** Percentage of the benchmark a step used: 8 moves against 8 = 100%. */
export function efficiency(moves: number, reference: number): number | null {
  if (reference <= 0 || moves <= 0) return null;
  return Math.min(100, Math.round((reference / moves) * 100));
}

const STEP_TIPS: Record<string, string> = {
  Cross: 'try planning the full cross during inspection',
  OLL: 'review the algorithm and its recognition',
  PLL: 'review the algorithm and its recognition',
};

function stepTip(label: string): string {
  if (label.startsWith('F2L')) return 'look for a shorter pair solution';
  return STEP_TIPS[label] ?? 'look for cancellations with the next step';
}

export interface ReconstructionAnalysis {
  /** Turns per second across the whole solution, null when the time is unknown. */
  tps: number | null;
  improvements: string[];
}

export function analyzeReconstruction(reconstruction: Reconstruction, timeMs: number): ReconstructionAnalysis {
  const seconds = timeMs / 1000;
  const tps = reconstruction.moves > 0 && seconds > 0 ? reconstruction.moves / seconds : null;

  const improvements: string[] = [];
  const flagged = new Set<string>();

  const overBenchmark = reconstruction.steps
    .map((step) => {
      const moves = countMoves(step.moves);
      return { step, moves, excess: moves - step.reference };
    })
    .filter(({ step, moves, excess }) => step.reference > 0 && moves > 0 && excess > 0)
    .sort((a, b) => b.excess - a.excess);

  for (const { step, moves, excess } of overBenchmark) {
    if (improvements.length >= 4) break;
    improvements.push(
      `${step.label}: ${moves} moves, ${excess} over the ${step.reference}-move benchmark — ${stepTip(step.label)}.`,
    );
    flagged.add(step.label);
  }

  for (const step of reconstruction.steps) {
    if (improvements.length >= 4) break;
    if (flagged.has(step.label)) continue;
    if (step.rating > 0 && step.rating <= 2 && countMoves(step.moves) > 0) {
      improvements.push(`${step.label} is rated ${step.rating}/5 — drill it until it feels automatic.`);
      flagged.add(step.label);
    }
  }

  if (tps !== null && tps < 2 && improvements.length < 4) {
    improvements.push(`Only ${tps.toFixed(2)} turns per second — that usually means pauses; work on lookahead.`);
  }

  return { tps, improvements };
}

export function buildReconstruction(
  steps: Step[],
  event: EventId,
  scramble: string,
  rotations = '',
): Reconstruction {
  const normalizedRotations = normalizeRotations(rotations);
  const solution = [normalizedRotations, ...steps.map((step) => step.moves.trim().replace(/\s+/g, ' '))]
    .filter(Boolean)
    .join(' ');

  const moves = countMoves(solution);
  const scores = steps
    .map((step) => efficiency(countMoves(step.moves), step.reference))
    .filter((score): score is number => score !== null);

  const size = cubeSizeForEvent(event);
  const solved = size !== null && moves > 0 ? isSolvedNet(cubeNet(`${scramble} ${solution}`, size)) : false;

  return {
    steps,
    rotations: normalizedRotations,
    solution,
    moves,
    efficiency: scores.length > 0 ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null,
    solved,
    created: Date.now(),
  };
}
