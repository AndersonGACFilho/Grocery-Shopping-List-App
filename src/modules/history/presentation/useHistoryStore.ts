import { create } from 'zustand';
import { CycleSummary } from '../../../core/domain/entities';
import { AppServices } from '../../../app/bootstrap/AppContainer';
import { XlsxExportResult } from '../../../infrastructure/spreadsheet/XlsxCycleExporter';

interface HistoryState {
  cycles: CycleSummary[];
  isLoading: boolean;
  error: string | null;
  expandedCategoryIds: Set<string>;
  expandedProductIds: Set<string>;

  loadHistory: (services: AppServices) => Promise<void>;
  toggleCategoryExpand: (categoryId: string) => void;
  toggleProductExpand: (productId: string) => void;
  exportCycleToXlsx: (
    services: AppServices,
    cycleId: string,
    locale?: string
  ) => Promise<XlsxExportResult>;
}

export const useHistoryStore = create<HistoryState>((set, get) => ({
  cycles: [],
  isLoading: false,
  error: null,
  expandedCategoryIds: new Set(),
  expandedProductIds: new Set(),

  loadHistory: async (services: AppServices) => {
    set({ isLoading: true, error: null });
    try {
      const list = await services.getCycleHistoryUseCase.execute();
      set({ cycles: list, isLoading: false });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load history';
      set({ error: msg, isLoading: false });
    }
  },

  toggleCategoryExpand: (categoryId: string) => {
    const current = new Set(get().expandedCategoryIds);
    if (current.has(categoryId)) {
      current.delete(categoryId);
    } else {
      current.add(categoryId);
    }
    set({ expandedCategoryIds: current });
  },

  toggleProductExpand: (productId: string) => {
    const current = new Set(get().expandedProductIds);
    if (current.has(productId)) {
      current.delete(productId);
    } else {
      current.add(productId);
    }
    set({ expandedProductIds: current });
  },

  exportCycleToXlsx: async (services: AppServices, cycleId: string, locale: string = 'pt-BR') => {
    return services.exportCycleXlsxUseCase.execute(cycleId, locale);
  },
}));
