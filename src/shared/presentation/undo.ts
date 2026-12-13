import { SNACKBAR_WITH_ACTION_DURATION_MS, useSnackbarStore } from './useSnackbarStore';

/** The change already happened; "Undo" reverts it. */
export function offerUndo(text: string, undoLabel: string, undo: () => void): void {
  useSnackbarStore.getState().show({ text, actionLabel: undoLabel, onAction: undo });
}

/**
 * The change is only shown: it is committed when the snackbar time runs out,
 * unless the user taps "Undo". Use it for deletions that cannot be reverted.
 */
export function deferWithUndo(text: string, undoLabel: string, commit: () => void, undo: () => void): void {
  let undone = false;
  const timer = setTimeout(() => {
    if (!undone) commit();
  }, SNACKBAR_WITH_ACTION_DURATION_MS);
  useSnackbarStore.getState().show({
    text,
    actionLabel: undoLabel,
    durationMs: SNACKBAR_WITH_ACTION_DURATION_MS,
    onAction: () => {
      undone = true;
      clearTimeout(timer);
      undo();
    },
  });
}
