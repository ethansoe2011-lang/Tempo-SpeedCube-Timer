export type AlgFamily = 'OLL' | 'PLL';

export interface AlgCase {
  name: string;
  family: AlgFamily;
  algs: string[];
}

export const PLL_CASES: AlgCase[] = [
  {
    name: 'Aa perm',
    family: 'PLL',
    algs: ["x R' U R' D2 R U' R' D2 R2 x'", "R' F R' B2 R F' R' B2 R2"],
  },
  { name: 'Ab perm', family: 'PLL', algs: ["x R2 D2 R U R' D2 R U' R x'"] },
  {
    name: 'E perm',
    family: 'PLL',
    algs: [
      "x' R U' R' D R U R' D' R U R' D R U' R' D' x",
      "R' U' R' D' R U' R' D R U R' D' R U R' D R2",
    ],
  },
  {
    name: 'F perm',
    family: 'PLL',
    algs: ["R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R"],
  },
  { name: 'Ga perm', family: 'PLL', algs: ["R2 U R' U R' U' R U' R2 U' D R' U R D'"] },
  { name: 'Gb perm', family: 'PLL', algs: ["R' U' R U D' R2 U R' U R U' R U' R2 D"] },
  { name: 'Gc perm', family: 'PLL', algs: ["R2 U' R U' R U R' U R2 U D' R U' R' D"] },
  { name: 'Gd perm', family: 'PLL', algs: ["R U R' U' D R2 U' R U' R' U R' U R2 D'"] },
  { name: 'H perm', family: 'PLL', algs: ['M2 U M2 U2 M2 U M2', "M2 U' M2 U2 M2 U' M2"] },
  { name: 'Ja perm', family: 'PLL', algs: ["x R2 F R F' R U2 r' U r U2 x'"] },
  { name: 'Jb perm', family: 'PLL', algs: ["R U R' F' R U R' U' R' F R2 U' R'"] },
  {
    name: 'Na perm',
    family: 'PLL',
    algs: ["R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'"],
  },
  {
    name: 'Nb perm',
    family: 'PLL',
    algs: ["R' U R U' R' F' U' F R U R' F R' F' R U' R"],
  },
  {
    name: 'Ra perm',
    family: 'PLL',
    algs: [
      "R U' R' U' R U R D R' U' R D' R' U2 R'",
      "R U R' F' R U2 R' U2 R' F R U R U2 R'",
    ],
  },
  {
    name: 'Rb perm',
    family: 'PLL',
    algs: ["R' U2 R U2 R' F R U R' U' R' F' R2 U'", "R' U2 R' D' R U' R' D R U R U' R' U' R"],
  },
  {
    name: 'T perm',
    family: 'PLL',
    algs: ["R U R' U' R' F R2 U' R' U' R U R' F'", "R U R' U' R' F R2 U' R' U F' L' U L U2"],
  },
  {
    name: 'Ua perm',
    family: 'PLL',
    algs: ["R U' R U R U R U' R' U' R2", 'M2 U M U2 M\' U M2'],
  },
  {
    name: 'Ub perm',
    family: 'PLL',
    algs: ["R2 U R U R' U' R' U' R' U R'", "M2 U' M U2 M' U' M2"],
  },
  {
    name: 'Y perm',
    family: 'PLL',
    algs: ["F R U' R' U' R U R' F' R U R' U' R' F R F'"],
  },
  {
    name: 'V perm',
    family: 'PLL',
    algs: ["R' U R' U' B' D B' D' B2 R' B' R B R"],
  },
  { name: 'Z perm', family: 'PLL', algs: ["M' U M2 U M2 U M' U2 M2", "M' U M2 U M2 U M' U2 M2 U'"] },
];

export const OLL_CASES: AlgCase[] = [
  { name: 'OLL 1 (Runway)', family: 'OLL', algs: ["R U2 R2 F R F' U2 R' F R F'"] },
  {
    name: 'OLL 2 (Zamboni)',
    family: 'OLL',
    algs: ["F R U R' U' F' f R U R' U' f'", "U' F R U R' U' F' f R U R' U' f'"],
  },
  {
    name: 'OLL 3 (Anti-Mouse)',
    family: 'OLL',
    algs: ["U' f R U R' U' f' U' F R U R' U' F'"],
  },
  {
    name: 'OLL 4 (Mouse)',
    family: 'OLL',
    algs: ["U' f R U R' U' f' U F R U R' U' F'"],
  },
  { name: 'OLL 5 (Lefty Square)', family: 'OLL', algs: ["r' U2 R U R' U r", "U2 l' U2 L U L' U l"] },
  { name: 'OLL 6 (Righty Square)', family: 'OLL', algs: ["r U2 R' U' R U' r'"] },
  { name: 'OLL 7 (Fat Sune)', family: 'OLL', algs: ["r U R' U R U2 r'"] },
  { name: 'OLL 8 (Fat Antisune)', family: 'OLL', algs: ["r' U' R U' R' U2 r", "U2 r' U' R U' R' U2 r"] },
  { name: 'OLL 9 (Kite)', family: 'OLL', algs: ["R U R' U' R' F R2 U R' U' F'"] },
  {
    name: 'OLL 10 (Anti-Kite)',
    family: 'OLL',
    algs: ["R U R' U R' F R F' R U2 R'"],
  },
  { name: 'OLL 11 (Downstairs)', family: 'OLL', algs: ["r' R2 U R' U R U2 R' U M'"] },
  { name: 'OLL 12 (Upstairs)', family: 'OLL', algs: ["M' R' U' R U' R' U2 R U' M"] },
  { name: 'OLL 13 (Gun)', family: 'OLL', algs: ["F U R U' R2 F' R U R U' R'"] },
  { name: 'OLL 14 (Anti-Gun)', family: 'OLL', algs: ["R' F R U R' F' R F U' F'"] },
  {
    name: 'OLL 15 (Squeegee)',
    family: 'OLL',
    algs: ["r' U' r R' U' R U r' U r", "U2 l' U' l L' U' L U l' U l"],
  },
  { name: 'OLL 16 (Anti-Squeegee)', family: 'OLL', algs: ["r U r' R U R' U' r U' r'"] },
  {
    name: 'OLL 17 (Slash)',
    family: 'OLL',
    algs: ["R U R' U R' F R F' U2 R' F R F'"],
  },
  {
    name: 'OLL 18 (Crown)',
    family: 'OLL',
    algs: ["R U2 R2 F R F' U2 M' U R U' r'"],
  },
  { name: 'OLL 19 (Bunny)', family: 'OLL', algs: ["U S' R U R' S U' R' F R F'"] },
  {
    name: 'OLL 20 (Checkers)',
    family: 'OLL',
    algs: ["M U R U R' U' M2 U R U' r'"],
  },
  {
    name: 'OLL 21 (H)',
    family: 'OLL',
    algs: ["F R U R' U' R U R' U' R U R' U' F'"],
  },
  { name: 'OLL 22 (Pi)', family: 'OLL', algs: ["R U2 R2' U' R2 U' R2' U2 R"] },
  { name: 'OLL 23 (Headlights)', family: 'OLL', algs: ["R2 D R' U2 R D' R' U2 R'"] },
  { name: 'OLL 24 (T)', family: 'OLL', algs: ["r U R' U' r' F R F'"] },
  { name: 'OLL 25 (Bowtie)', family: 'OLL', algs: ["F' r U R' U' r' F R"] },
  { name: 'OLL 26 (Anti-Sune)', family: 'OLL', algs: ["R U2 R' U' R U' R'"] },
  { name: 'OLL 27 (Sune)', family: 'OLL', algs: ["R U R' U R U2 R'"] },
  {
    name: 'OLL 28 (Stealth)',
    family: 'OLL',
    algs: ["r U R' U' M U R U' R'"],
  },
  {
    name: 'OLL 29 (Spotted Chameleon)',
    family: 'OLL',
    algs: ["U R U R' U' R U' R' F' U' F R U R'"],
  },
  {
    name: 'OLL 30 (Anti-Spotted Chameleon)',
    family: 'OLL',
    algs: ["U2 F U R U2' R' U' R U2 R' U' F'"],
  },
  { name: 'OLL 31 (Couch)', family: 'OLL', algs: ["R' U' F U R U' R' F' R"] },
  { name: 'OLL 32 (Anti-Couch)', family: 'OLL', algs: ["S R U R' U' R' F R f'"] },
  { name: 'OLL 33 (Shoelaces)', family: 'OLL', algs: ["R U R' U' R' F R F'"] },
  { name: 'OLL 34 (City)', family: 'OLL', algs: ["R U R2' U' R' F R U R U' F'"] },
  { name: 'OLL 35 (Fish Salad)', family: 'OLL', algs: ["R U2 R' R' F R F' R U2 R'"] },
  { name: 'OLL 36 (Wario)', family: 'OLL', algs: ["R' U' R U' R' U R U l U' R' U x"] },
  { name: 'OLL 37 (Mounted Fish)', family: 'OLL', algs: ["F R U' R' U' R U R' F'"] },
  { name: 'OLL 38 (Mario)', family: 'OLL', algs: ["R U R' U R U' R' U' R' F R F'"] },
  { name: 'OLL 39 (Fung)', family: 'OLL', algs: ["L F' L' U' L U F U' L'"] },
  { name: 'OLL 40 (Anti-Fung)', family: 'OLL', algs: ["R' F R U R' U' F' U R"] },
  {
    name: 'OLL 41 (Awkward Fish)',
    family: 'OLL',
    algs: ["R U R' U R U2' R' F R U R' U' F'"],
  },
  {
    name: 'OLL 42 (Lefty Awkward Fish)',
    family: 'OLL',
    algs: ["R' U' R U' R' U2 R F R U R' U' F'"],
  },
  { name: 'OLL 43 (Anti-P)', family: 'OLL', algs: ["f' L' U' L U f"] },
  { name: 'OLL 44 (P)', family: 'OLL', algs: ["f R U R' U' f'"] },
  {
    name: 'OLL 45 (T-Shape)',
    family: 'OLL',
    algs: ["F R U R' U' F'"],
  },
  { name: 'OLL 46 (Seein Headlights)', family: 'OLL', algs: ["R' U' R' F R F' U R"] },
  {
    name: 'OLL 47 (Anti-Breakneck)',
    family: 'OLL',
    algs: ["F' L' U' L U L' U' L U F"],
  },
  {
    name: 'OLL 48 (Breakneck)',
    family: 'OLL',
    algs: ["F R U R' U' R U R' U' F'"],
  },
  { name: 'OLL 49 (Right Back Squeezy)', family: 'OLL', algs: ["r U' r2' U r2 U r2' U' r"] },
  { name: 'OLL 50 (Right Front Squeezy)', family: 'OLL', algs: ["r' U r2 U' r2' U' r2 U r'"] },
  {
    name: 'OLL 51 (Bottlecap)',
    family: 'OLL',
    algs: ["f R U R' U' R U R' U' f'"],
  },
  {
    name: 'OLL 52 (Rice Cooker)',
    family: 'OLL',
    algs: ["R U R' U R U' B U' B' R'", "U2 R' F' U' F U' R U R' U R"],
  },
  { name: 'OLL 53 (Frying Pan)', family: 'OLL', algs: ["r' U' R U' R' U R U' R' U2 r"] },
  {
    name: 'OLL 54 (Anti-Frying Pan)',
    family: 'OLL',
    algs: ["r U R' U R U' R' U R U2' r'"],
  },
  {
    name: 'OLL 55 (Highway)',
    family: 'OLL',
    algs: ["U R' F R U R U' R2' F' R2 U' R' U R U R'"],
  },
  {
    name: 'OLL 56 (Streetlights)',
    family: 'OLL',
    algs: ["F R U R' U' R F' r U R' U' r'"],
  },
  {
    name: 'OLL 57 (Mummy)',
    family: 'OLL',
    algs: ["R U R' U' M' U R U' r'"],
  },
];

export const ALG_CASES: AlgCase[] = [...OLL_CASES, ...PLL_CASES];

/**
 * The cases the four look last layer method covers: the nine of 2-look OLL (orient the edges
 * with OLL 44 and 45, then orient the corners with the seven OCLL cases) and the six of
 * 2-look PLL (permute the corners with T and Y, the edges with Ua, Ub, H and Z).
 */
export const FOUR_LOOK_NAMES: ReadonlySet<string> = new Set([
  'OLL 21 (H)',
  'OLL 22 (Pi)',
  'OLL 23 (Headlights)',
  'OLL 24 (T)',
  'OLL 25 (Bowtie)',
  'OLL 26 (Anti-Sune)',
  'OLL 27 (Sune)',
  'OLL 44 (P)',
  'OLL 45 (T-Shape)',
  'T perm',
  'Y perm',
  'Ua perm',
  'Ub perm',
  'H perm',
  'Z perm',
]);
