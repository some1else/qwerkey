import { useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from 'react';
import type { Controller, Snapshot } from '../instrument/controller';
import { mappings, type KeyMapping } from '../layout';

const baseKeys = new Map(mappings.map(key => [key.code, key]));
const minTranspose = -Math.min(...mappings.map(key => key.noteNumber));
const maxTranspose = 127 - Math.max(...mappings.map(key => key.noteNumber));
const pitchNames = ['C ', 'C#', 'D ', 'D#', 'E ', 'F ', 'F#', 'G ', 'G#', 'A ', 'A#', 'B '];
const initialLayout = { offset: 0, keys: baseKeys };

function transposeKey(key: Readonly<KeyMapping>, offset: number): Readonly<KeyMapping> {
  if (offset === 0) return key;
  const noteNumber = key.noteNumber + offset;
  const name = pitchNames[noteNumber % 12]!;
  const black = name.endsWith('#');
  return {
    ...key,
    noteNumber,
    // Qwerkey labels middle C as C3.
    note: name + (Math.floor(noteNumber / 12) - 2),
    frequency: 440 * 2 ** ((noteNumber - 69) / 12),
    black,
    colorClass: black ? 'black_key raised_key' : 'white_key',
  };
}

function useInactiveKeys(active: ReadonlySet<number>, interaction: number) {
  const [inactive, setInactive] = useState<ReadonlySet<number>>(new Set());
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const previous = useRef({ active, interaction });

  useEffect(() => {
    const last = previous.current;
    previous.current = { active, interaction };
    const pending = timers.current;
    if (interaction !== last.interaction) {
      pending.forEach(clearTimeout);
      pending.clear();
      setInactive(new Set());
      return;
    }
    let changed = false;
    for (const code of active) {
      const timer = pending.get(code);
      if (timer === undefined) continue;
      clearTimeout(timer);
      pending.delete(code);
      changed = true;
    }
    for (const code of last.active) {
      if (active.has(code)) continue;
      pending.set(code, setTimeout(() => {
        pending.delete(code);
        setInactive(new Set(pending.keys()));
      }, 3000));
      changed = true;
    }
    if (changed) setInactive(new Set(pending.keys()));
  }, [active, interaction]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);

  return inactive;
}

export function useComputerKeyboard(
  controller: RefObject<Controller | null>,
  state: Snapshot,
  focus: () => void,
) {
  const [layout, setLayout] = useState(initialLayout);
  const current = useRef(initialLayout);
  const active = useMemo(() => {
    const codes = new Set<number>();
    for (const owner of state.owners) {
      if (owner.startsWith('keyboard:') || owner.startsWith('pointer:'))
        codes.add(Number(owner.slice(owner.lastIndexOf(':') + 1)));
    }
    for (const key of layout.keys.values())
      if (state.active.has(key.noteNumber)) codes.add(key.code);
    return codes;
  }, [state.active, state.owners, layout]);
  const inactive = useInactiveKeys(active, state.interaction);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('select, input, textarea, button, [contenteditable], .recorded_buffer')) return;
      const runtime = controller.current;
      if (!runtime?.getSnapshot().enabled) return;
      const key = current.current.keys.get(event.keyCode);
      if (event.key !== 'Tab') event.preventDefault();
      if (key) runtime.press(`keyboard:${key.code}`, { pitch: key.noteNumber });
    };
    const up = (event: KeyboardEvent) => controller.current?.release(`keyboard:${event.keyCode}`);
    const releasePointer = (event: globalThis.PointerEvent) => {
      const runtime = controller.current;
      if (!runtime) return;
      const prefix = `pointer:${event.pointerId}:`;
      for (const owner of runtime.getSnapshot().owners) {
        if (owner.startsWith(prefix)) {
          runtime.release(owner);
          break;
        }
      }
    };
    const pointerEvents = ['pointerup', 'pointercancel', 'lostpointercapture'] as const;
    document.addEventListener('keydown', down);
    document.addEventListener('keyup', up);
    for (const name of pointerEvents) document.addEventListener(name, releasePointer);
    return () => {
      document.removeEventListener('keydown', down);
      document.removeEventListener('keyup', up);
      for (const name of pointerEvents) document.removeEventListener(name, releasePointer);
    };
  }, [controller]);

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    const runtime = controller.current;
    if (event.button !== 0 || !runtime?.getSnapshot().enabled) return;
    const element = event.target instanceof Element ? event.target.closest<HTMLElement>('.key') : null;
    const key = current.current.keys.get(Number(element?.dataset.code));
    if (!element || !key) return;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    focus();
    runtime.press(`pointer:${event.pointerId}:${key.code}`, { pitch: key.noteNumber });
  }

  function transpose(step: number | null) {
    const offset = step === null ? 0 : current.current.offset + step;
    if (offset === current.current.offset || offset < minTranspose || offset > maxTranspose) return;
    const keys = new Map(mappings.map(key => [key.code, transposeKey(key, offset)]));
    current.current = { offset, keys };
    setLayout(current.current);
  }

  return { keys: layout.keys, active, inactive, pointerDown, transpose };
}
