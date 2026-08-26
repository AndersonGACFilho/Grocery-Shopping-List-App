import { create } from 'zustand';
import { Product } from '../../../core/domain/entities';
import { AppServices } from '../../../app/bootstrap/AppContainer';
import { CreateProductDto, UpdateProductDto } from '../application/ProductUseCases';

interface ProductsState {
  products: Product[];
  isLoading: boolean;
  error: string | null;
  searchQuery: string;
  selectedCategoryId: string | null;

  loadProducts: (services: AppServices) => Promise<void>;
  createProduct: (services: AppServices, dto: CreateProductDto) => Promise<Product>;
  updateProduct: (services: AppServices, dto: UpdateProductDto) => Promise<Product>;
  deleteProduct: (services: AppServices, id: string) => Promise<void>;
  setSearchQuery: (query: string) => void;
  setSelectedCategoryId: (categoryId: string | null) => void;
}

export const useProductsStore = create<ProductsState>((set, get) => ({
  products: [],
  isLoading: false,
  error: null,
  searchQuery: '',
  selectedCategoryId: null,

  loadProducts: async (services: AppServices) => {
    set({ isLoading: true, error: null });
    try {
      const list = await services.getProductsUseCase.execute();
      set({ products: list, isLoading: false });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load products';
      set({ error: msg, isLoading: false });
    }
  },

  createProduct: async (services: AppServices, dto: CreateProductDto) => {
    const product = await services.createProductUseCase.execute(dto);
    set({ products: [...get().products, product] });
    return product;
  },

  updateProduct: async (services: AppServices, dto: UpdateProductDto) => {
    const updated = await services.updateProductUseCase.execute(dto);
    set({
      products: get().products.map((p) => (p.id === dto.id ? updated : p)),
    });
    return updated;
  },

  deleteProduct: async (services: AppServices, id: string) => {
    await services.deleteProductUseCase.execute(id);
    set({
      products: get().products.filter((p) => p.id !== id),
    });
  },

  setSearchQuery: (query: string) => set({ searchQuery: query }),
  setSelectedCategoryId: (categoryId: string | null) => set({ selectedCategoryId: categoryId }),
}));
