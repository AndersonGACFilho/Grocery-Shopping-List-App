import { AppClock } from '../../../core/date/AppClock';
import { Category, Product } from '../../../core/domain/entities';
import {
  CategoryRepository,
  InflationIndexRepository,
  ProductRepository,
  SettingsRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { CategoryNotFoundError, ProductNotFoundError } from '../../../core/errors/DomainErrors';
import { ProductMeasure, cleanProductMeasure } from '../../../core/domain/UnitPrice';
import { IpcaMatch, matchCategoryToNode, matchProductToSubitem, searchIpcaNodes } from '../../../core/pricing/IpcaMatcher';
import { IpcaNode, IpcaTree } from '../../../core/pricing/IpcaTree';
import { PriceModelInvalidator } from './PriceModelService';

const IGNORED_KEY = 'ipca.ignoredSuggestions';

type MappingTarget = { readonly kind: 'product' | 'category'; readonly id: string };
const targetKey = (target: MappingTarget) => `${target.kind}:${target.id}`;

/** Suggestions the user dismissed, so they are not offered again. */
export class IgnoredIpcaSuggestionStore {
  constructor(private readonly settings: SettingsRepository) {}

  async getAll(): Promise<Set<string>> {
    const value = await this.settings.get(IGNORED_KEY);
    if (!value) return new Set();
    try {
      const parsed: unknown = JSON.parse(value);
      return new Set(Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []);
    } catch {
      return new Set();
    }
  }

  async add(target: MappingTarget): Promise<void> {
    const ignored = await this.getAll();
    ignored.add(targetKey(target));
    await this.settings.set(IGNORED_KEY, JSON.stringify([...ignored]));
  }
}

export interface IpcaSuggestion<T> {
  readonly target: T;
  readonly match: IpcaMatch;
}

export interface IpcaSuggestions {
  readonly products: ReadonlyArray<IpcaSuggestion<Product>>;
  readonly categories: ReadonlyArray<IpcaSuggestion<Category>>;
}

/** Name-based suggestions for unmapped products and categories (confirmed by the user). */
export class SuggestIpcaMappingsUseCase {
  constructor(
    private readonly productRepo: ProductRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly inflationRepo: InflationIndexRepository,
    private readonly ignored: IgnoredIpcaSuggestionStore,
  ) {}

  async execute(): Promise<IpcaSuggestions> {
    const [products, categories, nodes, ignored] = await Promise.all([
      this.productRepo.getAllProducts(),
      this.categoryRepo.getAllCategories(),
      this.inflationRepo.getNodes(),
      this.ignored.getAll(),
    ]);
    if (nodes.length === 0) return { products: [], categories: [] };
    const productSuggestions = products
      .filter((product) => !product.ipcaCategoryId && !ignored.has(targetKey({ kind: 'product', id: product.id })))
      .flatMap((product) => {
        const match = matchProductToSubitem(product.name, nodes);
        return match ? [{ target: product, match }] : [];
      });
    const categorySuggestions = categories
      .filter((category) => !category.ipcaCategoryId && !ignored.has(targetKey({ kind: 'category', id: category.id })))
      .flatMap((category) => {
        const match = matchCategoryToNode(category.name, nodes);
        return match ? [{ target: category, match }] : [];
      });
    return { products: productSuggestions, categories: categorySuggestions };
  }
}

export class IgnoreIpcaSuggestionUseCase {
  constructor(private readonly ignored: IgnoredIpcaSuggestionStore) {}

  execute(kind: 'product' | 'category', id: string): Promise<void> {
    return this.ignored.add({ kind, id });
  }
}

/** The cached IPCA classification (empty until it is first downloaded). */
export class GetIpcaNodesUseCase {
  constructor(private readonly inflationRepo: InflationIndexRepository) {}

  execute(): Promise<IpcaNode[]> {
    return this.inflationRepo.getNodes();
  }
}

export class SearchIpcaNodesUseCase {
  constructor(private readonly inflationRepo: InflationIndexRepository) {}

  async execute(query: string): Promise<IpcaNode[]> {
    return searchIpcaNodes(query, await this.inflationRepo.getNodes());
  }
}

/** The best automatic suggestion for one product name (form "suggested" row). */
export class SuggestProductIpcaNodeUseCase {
  constructor(private readonly inflationRepo: InflationIndexRepository) {}

  async execute(productName: string): Promise<IpcaNode | null> {
    return matchProductToSubitem(productName, await this.inflationRepo.getNodes())?.node ?? null;
  }
}

export class SetProductIpcaCategoryUseCase {
  constructor(
    private readonly productRepo: ProductRepository,
    private readonly invalidator: PriceModelInvalidator,
    private readonly clock: AppClock,
  ) {}

  async execute(productId: string, ipcaCategoryId: string | null): Promise<void> {
    const product = await this.productRepo.getProductById(productId);
    if (!product) throw new ProductNotFoundError(productId);
    await this.productRepo.saveProduct({ ...product, ipcaCategoryId, updatedAt: this.clock.now().toISOString() });
    this.invalidator.invalidate();
  }
}

/** Unit and package of a product: they change how its prices are compared. */
export class SetProductMeasureUseCase {
  constructor(
    private readonly productRepo: ProductRepository,
    private readonly invalidator: PriceModelInvalidator,
    private readonly clock: AppClock,
  ) {}

  async execute(productId: string, measure: ProductMeasure): Promise<Product> {
    const product = await this.productRepo.getProductById(productId);
    if (!product) throw new ProductNotFoundError(productId);
    const updated: Product = { ...product, ...cleanProductMeasure(measure), updatedAt: this.clock.now().toISOString() };
    await this.productRepo.saveProduct(updated);
    this.invalidator.invalidate();
    return updated;
  }
}

export class SetCategoryIpcaCategoryUseCase {
  constructor(
    private readonly categoryRepo: CategoryRepository,
    private readonly invalidator: PriceModelInvalidator,
    private readonly clock: AppClock,
  ) {}

  async execute(categoryId: string, ipcaCategoryId: string | null): Promise<void> {
    const category = await this.categoryRepo.getCategoryById(categoryId);
    if (!category) throw new CategoryNotFoundError(categoryId);
    await this.categoryRepo.saveCategory({ ...category, ipcaCategoryId, updatedAt: this.clock.now().toISOString() });
    this.invalidator.invalidate();
  }
}

export interface IpcaCoverage {
  /** Products deflated by their own node (usually a subitem). */
  readonly byProduct: number;
  /** Products deflated by their category's node. */
  readonly byCategory: number;
  /** Products deflated by "food at home" (or the default rate offline). */
  readonly byAggregate: number;
  /** Latest month with official IPCA for the aggregate (YYYY-MM). */
  readonly latestOfficialMonth: string | null;
  readonly hasClassification: boolean;
}

export class GetIpcaCoverageUseCase {
  constructor(
    private readonly productRepo: ProductRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly inflationRepo: InflationIndexRepository,
  ) {}

  async execute(): Promise<IpcaCoverage> {
    const [products, categories, nodes, rates] = await Promise.all([
      this.productRepo.getAllProducts(),
      this.categoryRepo.getAllCategories(),
      this.inflationRepo.getNodes(),
      this.inflationRepo.getRates(),
    ]);
    const tree = new IpcaTree(nodes);
    const categoryNode = new Map(categories.map((category) => [category.id, category.ipcaCategoryId ?? null]));
    let byProduct = 0;
    let byCategory = 0;
    for (const product of products) {
      if (tree.get(product.ipcaCategoryId)) byProduct += 1;
      else if (tree.get(categoryNode.get(product.categoryId))) byCategory += 1;
    }
    const aggregateId = tree.aggregate()?.id;
    const months = rates.filter((rate) => rate.tableId === '7060' && rate.categoryId === aggregateId).map((rate) => rate.month).sort();
    return {
      byProduct,
      byCategory,
      byAggregate: products.length - byProduct - byCategory,
      latestOfficialMonth: months[months.length - 1] ?? null,
      hasClassification: nodes.length > 0,
    };
  }
}
