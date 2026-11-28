import { useMemo } from 'react';
import type { EventId } from '../lib/types';
import { FACE_COLORS, FACE_ORDER, cubeNet, cubeSizeForEvent, type FaceName } from '../lib/cube';

interface Props {
  scramble: string;
  eventId: EventId;
  width?: number;
  className?: string;
  /** Overrides the default "scrambled cube" description for screen readers. */
  label?: string;
}

const OFFSETS: Record<FaceName, [number, number]> = {
  U: [1, 0],
  L: [0, 1],
  F: [1, 1],
  R: [2, 1],
  B: [3, 1],
  D: [1, 2],
};

export default function CubePreview({ scramble, eventId, width = 104, className, label }: Props) {
  const size = cubeSizeForEvent(eventId);
  const net = useMemo(() => (size ? cubeNet(scramble, size) : null), [scramble, size]);

  if (!size || !net) return null;

  const gap = size > 4 ? 0.07 : 0.045;
  const radius = size > 4 ? 0.05 : 0.14;

  return (
    <svg
      className={className}
      viewBox={`0 0 ${4 * size} ${3 * size}`}
      width={width}
      height={(width * 3) / 4}
      role="img"
      aria-label={label ?? `Scrambled cube preview: ${scramble}`}
    >
      {FACE_ORDER.map((face) => {
        const [ox, oy] = OFFSETS[face];
        return net[face].map((row, r) =>
          row.map((color, c) => (
            <rect
              key={`${face}-${r}-${c}`}
              x={ox * size + c + gap}
              y={oy * size + r + gap}
              width={1 - gap * 2}
              height={1 - gap * 2}
              rx={radius}
              fill={FACE_COLORS[color]}
            />
          )),
        );
      })}
    </svg>
  );
}
