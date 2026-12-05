import { create } from 'zustand';

export interface SnackbarRequest {
  readonly text: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly durationMs?: number;
}

export interface SnackbarMessage extends SnackbarRequest {
  readonly id: number;
  readonly durationMs: number;
}

/** Short messages stay long enough to read; an action (e.g. Undo) gets more time. */
export const SNACKBAR_DURATION_MS = 4000;
export const SNACKBAR_WITH_ACTION_DURATION_MS = 8000;

interface SnackbarState {
  current: SnackbarMessage | null;
  /** Shows a message, replacing the one on screen. Returns its id. */
  show: (request: SnackbarRequest) => number;
  /** Hides the message with this id (or whatever is shown). */
  dismiss: (id?: number) => void;
}

let nextId = 1;

/** One global, non-blocking message above the tab bar. */
export const useSnackbarStore = create<SnackbarState>((set, get) => ({
  current: null,
  show: (request) => {
    const id = nextId++;
    const durationMs = request.durationMs ?? (request.onAction ? SNACKBAR_WITH_ACTION_DURATION_MS : SNACKBAR_DURATION_MS);
    set({ current: { ...request, id, durationMs } });
    return id;
  },
  dismiss: (id) => {
    if (id === undefined || get().current?.id === id) set({ current: null });
  },
}));
