export type EventId =
  | '333'
  | '222'
  | '444'
  | '555'
  | '666'
  | '777'
  | '333oh'
  | '333bld'
  | 'pyram'
  | 'skewb'
  | 'minx'
  | 'sq1'
  | 'clock';

/** 0 = clean, 2 = +2 seconds, 'dnf' = no valid time. */
export type Penalty = 0 | 2 | 'dnf';

/** One labelled part of a reconstruction, e.g. "Cross" or "OLL". */
export interface Step {
  label: string;
  /** Move count a good solve of this step takes; 0 means no benchmark. */
  reference: number;
  moves: string;
  /** The solver's own 1-5 rating of how well the step was executed. */
  rating: number;
}

export interface Reconstruction {
  steps: Step[];
  /** Whole-cube rotations made before the first move, e.g. "z2 y'". */
  rotations?: string;
  solution: string;
  moves: number;
  /** Average step efficiency (0-100) against the benchmarks, null if unscored. */
  efficiency: number | null;
  /** Whether the scramble plus the solution returns the cube to solved. */
  solved: boolean;
  created: number;
}

export interface Solve {
  id: string;
  /** Raw elapsed time in milliseconds, before penalties. */
  time: number;
  penalty: Penalty;
  scramble: string;
  event: EventId;
  date: number;
  reconstruction?: Reconstruction;
}

export interface Session {
  id: string;
  name: string;
  event: EventId;
  solves: Solve[];
}

export interface StepTemplate {
  label: string;
  reference: number;
}

export interface Settings {
  inspection: boolean;
  /** Milliseconds the start key must be held before the timer arms. */
  holdMs: number;
  hideWhileSolving: boolean;
  /** Accent colour used across the app, as a #rrggbb string. */
  accent: string;
  /** 0-100: how much of the accent colour washes through the page background. */
  bgTint: number;
}

export interface DB {
  version: 1;
  sessions: Session[];
  activeId: string;
  settings: Settings;
  /** Names of the OLL/PLL cases marked learned on the Algs tab. */
  learned: string[];
}
