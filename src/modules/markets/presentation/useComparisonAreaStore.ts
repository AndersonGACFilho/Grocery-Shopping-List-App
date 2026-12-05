import { create } from 'zustand';

interface ComparisonAreaState {
  /** Changes whenever a setting that moves the comparison area changes. */
  readonly revision: number;
  /** Call after changing the comparison radius or Home: comparison screens refresh at once. */
  readonly invalidate: () => void;
}

export const useComparisonAreaStore = create<ComparisonAreaState>((set) => ({
  revision: 0,
  invalidate: () => set((state) => ({ revision: state.revision + 1 })),
}));
