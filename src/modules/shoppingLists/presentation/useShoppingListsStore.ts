import { create } from 'zustand';
import { ShoppingList } from '../../../core/domain/entities';
import { AppServices } from '../../../app/bootstrap/AppContainer';

interface ShoppingListsState {
  lists: ShoppingList[];
  isLoading: boolean;
  error: string | null;
  /** Lists hidden while their deletion can still be undone. */
  hiddenIds: ReadonlySet<string>;
  load: (services: AppServices) => Promise<void>;
  hide: (listId: string) => void;
  unhide: (listId: string) => void;
}

export const useShoppingListsStore = create<ShoppingListsState>((set, get) => ({
  lists: [],
  isLoading: false,
  error: null,
  hiddenIds: new Set(),

  load: async (services) => {
    set({ isLoading: true, error: null });
    try {
      set({ lists: await services.shoppingLists.getLists.execute(), isLoading: false });
    } catch (err: unknown) {
      set({ error: err instanceof Error ? err.message : 'Failed to load lists', isLoading: false });
    }
  },

  hide: (listId) => set({ hiddenIds: new Set([...get().hiddenIds, listId]) }),
  unhide: (listId) => {
    const next = new Set(get().hiddenIds);
    next.delete(listId);
    set({ hiddenIds: next });
  },
}));
