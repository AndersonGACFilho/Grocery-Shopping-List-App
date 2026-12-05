import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Runs `task` when mounted, whenever the app returns to the foreground and,
 * while it stays in the foreground, every `intervalMs`. Failures are the
 * task's own business: it should catch them.
 */
export function useForegroundTask(task: () => void, intervalMs: number): void {
  const latest = useRef(task);
  latest.current = task;

  useEffect(() => {
    const run = () => latest.current();
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer === null) timer = setInterval(run, intervalMs);
    };
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    run();
    start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        run();
        start();
      } else {
        stop();
      }
    });
    return () => {
      stop();
      subscription.remove();
    };
  }, [intervalMs]);
}
