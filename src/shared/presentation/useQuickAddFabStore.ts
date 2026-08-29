import { create } from 'zustand';

export interface QuickAddFabPosition {
  readonly xRatio: number;
  readonly yRatio: number;
}

interface QuickAddFabState {
  position: QuickAddFabPosition;
  setPosition: (position: QuickAddFabPosition) => void;
}

/** In-memory UI preference shared by tabs for the duration of the app session. */
export const useQuickAddFabStore = create<QuickAddFabState>((set) => ({
  position: { xRatio: 0.92, yRatio: 0.82 },
  setPosition: (position) => set({ position }),
}));
