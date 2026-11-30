import { useEffect, useRef, useState } from 'react';
import { createController, initialSnapshot, type Controller } from '../instrument/controller';
export function useInstrument() {
  const controller = useRef<Controller | null>(null);
  const instrument = useRef<HTMLDivElement>(null);
  const [state, setState] = useState(initialSnapshot);
  const [ready, setReady] = useState(false);
  const [safari, setSafari] = useState(false);
  useEffect(() => {
    const runtime = createController();
    controller.current = runtime;
    let frame = 0;
    let previous = runtime.getSnapshot();
    const pressed = new Set<string>(), pitches = new Set<number>();
    const unsubscribe = runtime.subscribe(next => {
      for (const owner of next.owners) pressed.add(owner);
      for (const pitch of next.active) pitches.add(pitch);
      if (next.enabled !== previous.enabled || next.mode !== previous.mode || next.parameters !== previous.parameters || next.ports !== previous.ports || next.interaction !== previous.interaction || next.busy !== previous.busy || next.error !== previous.error) {
        cancelAnimationFrame(frame); frame = 0;
        pressed.clear(); pitches.clear(); setState(next);
      } else if (!frame) {
        frame = requestAnimationFrame(() => {
          const latest = runtime.getSnapshot();
          const transient = [...pressed].some(owner => !latest.owners.has(owner)) ||
            [...pitches].some(pitch => !latest.active.has(pitch));
          setState(transient ? { ...latest, owners: new Set([...latest.owners, ...pressed]), active: new Set([...latest.active, ...pitches]) } : latest);
          pressed.clear(); pitches.clear(); frame = 0;
          if (transient) frame = requestAnimationFrame(() => { frame = 0; pressed.clear(); pitches.clear(); setState(runtime.getSnapshot()); });
        });
      }
      previous = next;
    });
    setState(runtime.getSnapshot()); setReady(true);
    setSafari(/Safari/i.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg|OPR|FxiOS|Android/i.test(navigator.userAgent));
    const releaseLive = () => runtime.releaseLive();
    const visibility = () => { if (document.hidden) releaseLive(); };
    window.addEventListener('blur', releaseLive); window.addEventListener('pagehide', runtime.releaseAll);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      unsubscribe(); cancelAnimationFrame(frame); controller.current = null;
      window.removeEventListener('blur', releaseLive); window.removeEventListener('pagehide', runtime.releaseAll);
      document.removeEventListener('visibilitychange', visibility); runtime.dispose();
    };
  }, []);
  const focus = () => instrument.current?.focus({ preventScroll: true });
  return { state, ready, safari, controller, instrument, focus };
}
