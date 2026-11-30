import type { RefObject } from 'react';
import { mappings } from '../../layout';
import { useComputerKeyboard } from '../../hooks/useComputerKeyboard';
import type { Controller, Snapshot } from '../../instrument/controller';

const transposeButtons = [
  { position: 'up', symbol: '↑', label: 'Up (−3 semitones)', step: -3 },
  { position: 'left', symbol: '←', label: 'Left (−4 semitones)', step: -4 },
  { position: 'reset', symbol: '↺', label: 'Reset transposition', step: null },
  { position: 'right', symbol: '→', label: 'Right (+4 semitones)', step: 4 },
  { position: 'down', symbol: '↓', label: 'Down (+3 semitones)', step: 3 },
] as const;
const rows = [5, 4, 3, 2, 1].map(y => ({
  y,
  codes: mappings.filter(key => key.y === y).sort((a, b) => a.x - b.x).map(key => key.code),
}));

type Props = {
  controller: RefObject<Controller | null>;
  state: Snapshot;
  visible: boolean;
  focus: () => void;
};
export function ComputerKeyboard({ controller, state, visible, focus }: Props) {
  const { keys, active, inactive, pointerDown, transpose } = useComputerKeyboard(controller, state, focus);
  if (!visible) return null;
  return (
    <div className="computer_keyboard">
      <div className="transpose_controls" role="group" aria-label="Keyboard transposition">
        {transposeButtons.map(({ position, symbol, label, step }) => (
          <button key={position} type="button" style={{ gridArea: position }}
            aria-label={label} disabled={!state.enabled}
            onClick={event => {
              transpose(step);
              if (event.detail > 0) focus();
            }}>
            {symbol}
          </button>
        ))}
      </div>
      <div className="keys computer_keys" onPointerDown={pointerDown}>
        {rows.map(({ y, codes }) => (
          <div className={`row row_${y}`} key={y}>
            {codes.map(code => {
              const key = keys.get(code)!;
              const activity = active.has(code) ? 'key_active' : inactive.has(code) ? 'key_inactive' : '';
              return (
                <span key={code} className={`key key_${key.x}_${key.y} ${key.colorClass} ${activity}`}
                  data-pitch={key.noteNumber} data-code={code}>
                  <span className="kc">{key.chr}</span><span className="hz">{Math.round(key.frequency)} Hz</span><span className="note">{key.note}</span>
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
