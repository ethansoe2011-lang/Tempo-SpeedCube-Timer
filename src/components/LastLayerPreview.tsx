import { useMemo } from 'react';
import { FACE_COLORS, cubeNet, lastLayerView } from '../lib/cube';

interface Props {
  scramble: string;
  width?: number;
  className?: string;
  label?: string;
  /**
   * `orientation` draws the top colour yellow against dark grey, which is all an OLL case
   * needs. `permutation` keeps the side colours, because which side each sticker belongs
   * to is the whole of a PLL case.
   */
  scheme?: 'orientation' | 'permutation';
}

const YELLOW = '#f6f039';
const GREY = '#575e69';
const INK = '#0b0c0e';

const TOP = 0.55; // where the 3x3 top face starts inside the viewBox
const DEPTH = 0.42; // how far the side stickers reach out from the top face
const FLARE = 0.2; // side stickers widen as they go out, like a box seen from above
const STROKE = 0.07;

type Point = [number, number];

/** The four corners of one side sticker, on the given edge of the top face. */
function sideQuad(edge: 'top' | 'bottom' | 'left' | 'right', index: number): Point[] {
  const a = index;
  const b = index + 1;
  const near = TOP;
  const far = TOP + 3;

  switch (edge) {
    case 'top':
      return [
        [near + a, near],
        [near + b, near],
        [near + b + FLARE, near - DEPTH],
        [near + a - FLARE, near - DEPTH],
      ];
    case 'bottom':
      return [
        [near + a, far],
        [near + a - FLARE, far + DEPTH],
        [near + b + FLARE, far + DEPTH],
        [near + b, far],
      ];
    case 'left':
      return [
        [near, near + a],
        [near, near + b],
        [near - DEPTH, near + b + FLARE],
        [near - DEPTH, near + a - FLARE],
      ];
    case 'right':
      return [
        [far, near + a],
        [far + DEPTH, near + a - FLARE],
        [far + DEPTH, near + b + FLARE],
        [far, near + b],
      ];
  }
}

const points = (quad: Point[]) => quad.map(([x, y]) => `${x},${y}`).join(' ');

export default function LastLayerPreview({ scramble, width = 108, className, label, scheme = 'orientation' }: Props) {
  const grid = useMemo(() => lastLayerView(cubeNet(scramble, 3)), [scramble]);

  const fill = (color: string | null) => {
    if (!color) return GREY;
    if (color === 'U') return YELLOW;
    return scheme === 'orientation' ? GREY : FACE_COLORS[color as keyof typeof FACE_COLORS];
  };

  const stickers: { key: string; quad: Point[]; fill: string }[] = [];

  // The side row: top edge is grid row 0, bottom row 4, left column 0, right column 4.
  for (let i = 0; i < 3; i += 1) {
    stickers.push({ key: `top-${i}`, quad: sideQuad('top', i), fill: fill(grid[0][i + 1]) });
    stickers.push({ key: `bottom-${i}`, quad: sideQuad('bottom', i), fill: fill(grid[4][i + 1]) });
    stickers.push({ key: `left-${i}`, quad: sideQuad('left', i), fill: fill(grid[i + 1][0]) });
    stickers.push({ key: `right-${i}`, quad: sideQuad('right', i), fill: fill(grid[i + 1][4]) });
  }

  return (
    <svg
      className={className}
      viewBox="0 0 4 4"
      width={width}
      height={width}
      role="img"
      aria-label={label ?? `Last layer case: ${scramble}`}
    >
      {stickers.map(({ key, quad, fill: colour }) => (
        <polygon key={key} points={points(quad)} fill={colour} stroke={INK} strokeWidth={STROKE} strokeLinejoin="round" />
      ))}

      {[0, 1, 2].map((row) =>
        [0, 1, 2].map((col) => (
          <rect
            key={`face-${row}-${col}`}
            x={TOP + col}
            y={TOP + row}
            width={1}
            height={1}
            rx={0.1}
            fill={fill(grid[row + 1][col + 1])}
            stroke={INK}
            strokeWidth={STROKE}
          />
        )),
      )}
    </svg>
  );
}
