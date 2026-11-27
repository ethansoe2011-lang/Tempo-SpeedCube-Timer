import { useEffect, useRef, useState } from 'react';
import type { EventId } from '../lib/types';
import { EVENTS, eventLabel } from '../lib/scramble';
import { CheckIcon, ChevronDownIcon } from './Icons';

interface Props {
  eventId: EventId;
  onSelect: (event: EventId) => void;
}

export default function EventMenu({ eventId, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };

    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return (
    <div className="event-menu" ref={wrapRef}>
      <button
        className="event-trigger"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Event: ${eventLabel(eventId)}`}
      >
        <span>{eventLabel(eventId)}</span>
        <ChevronDownIcon />
      </button>

      {open && (
        <div className="event-list" role="menu" aria-label="Event">
          {EVENTS.map((item) => (
            <button
              key={item.id}
              role="menuitemradio"
              aria-checked={item.id === eventId}
              className="event-option"
              onClick={() => {
                onSelect(item.id);
                setOpen(false);
              }}
            >
              <span>{item.name}</span>
              {item.id === eventId && <CheckIcon />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
