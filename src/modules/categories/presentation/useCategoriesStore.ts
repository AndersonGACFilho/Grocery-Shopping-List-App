import { create } from 'zustand';
import { Category } from '../../../core/domain/entities';
import { AppServices } from '../../../app/bootstrap/AppContainer';

interface CategoriesState {
  categories: Category[];
  isLoading: boolean;
  error: string | null;
  loadCategories: (services: AppServices) => Promise<void>;
  createCategory: (services: AppServices, name: string) => Promise<Category>;
  updateCategory: (services: AppServices, id: string, name: string) => Promise<Category>;
  deleteCategory: (services: AppServices, id: string) => Promise<void>;
}

export const useCategoriesStore = create<CategoriesState>((set, get) => ({
  categories: [],
  isLoading: false,
  error: null,

  loadCategories: async (services: AppServices) => {
    set({ isLoading: true, error: null });
    try {
      const list = await services.getCategoriesUseCase.execute();
      set({ categories: list, isLoading: false });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load categories';
      set({ error: msg, isLoading: false });
    }
  },

  createCategory: async (services: AppServices, name: string) => {
    const category = await services.createCategoryUseCase.execute(name);
    set({ categories: [...get().categories, category] });
    return category;
  },

  updateCategory: async (services: AppServices, id: string, name: string) => {
    const updated = await services.updateCategoryUseCase.execute(id, name);
    set({
      categories: get().categories.map((c) => (c.id === id ? updated : c)),
    });
    return updated;
  },

  deleteCategory: async (services: AppServices, id: string) => {
    await services.deleteCategoryUseCase.execute(id);
    set({
      categories: get().categories.filter((c) => c.id !== id),
    });
  },
}));
