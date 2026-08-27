import {
  ProductRepository,
  PurchaseRepository,
  CategoryRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { Product, ProductOccurrence } from '../../../core/domain/entities';
import {
  InvalidNameError,
  ProductNotFoundError,
  CategoryNotFoundError,
} from '../../../core/errors/DomainErrors';
import { generateUuid } from '../../../core/uuid/uuid';
import { CurrencyCode, MoneyInCents } from '../../../core/money/Money';

export interface CreateProductDto {
  readonly name: string;
  readonly categoryId: string;
  readonly initialPriceInCents?: MoneyInCents | null;
  readonly initialPriceCurrencyCode?: CurrencyCode | null;
}

export interface UpdateProductDto {
  readonly id: string;
  readonly name?: string;
  readonly categoryId?: string;
  readonly lastPriceInCents?: MoneyInCents | null;
  readonly lastPriceCurrencyCode?: CurrencyCode | null;
}

export class GetProductsUseCase {
  constructor(private productRepo: ProductRepository) {}

  async execute(): Promise<Product[]> {
    return this.productRepo.getAllProducts();
  }
}

export class CreateProductUseCase {
  constructor(
    private productRepo: ProductRepository,
    private categoryRepo: CategoryRepository
  ) {}

  async execute(dto: CreateProductDto): Promise<Product> {
    const cleanName = dto.name.trim();
    if (!cleanName) {
      throw new InvalidNameError('Product');
    }

    const category = await this.categoryRepo.getCategoryById(dto.categoryId);
    if (!category) {
      throw new CategoryNotFoundError(dto.categoryId);
    }

    const now = new Date().toISOString();
    const product: Product = {
      id: generateUuid(),
      name: cleanName,
      categoryId: dto.categoryId,
      lastPriceInCents: dto.initialPriceInCents ?? null,
      lastPriceCurrencyCode: dto.initialPriceCurrencyCode ?? null,
      lastPurchaseDate: null,
      createdAt: now,
      updatedAt: now,
    };

    await this.productRepo.saveProduct(product);
    return product;
  }
}

export class UpdateProductUseCase {
  constructor(
    private productRepo: ProductRepository,
    private categoryRepo: CategoryRepository
  ) {}

  async execute(dto: UpdateProductDto): Promise<Product> {
    const existing = await this.productRepo.getProductById(dto.id);
    if (!existing) {
      throw new ProductNotFoundError(dto.id);
    }

    const name = dto.name !== undefined ? dto.name.trim() : existing.name;
    if (!name) {
      throw new InvalidNameError('Product');
    }

    const categoryId = dto.categoryId !== undefined ? dto.categoryId : existing.categoryId;
    const category = await this.categoryRepo.getCategoryById(categoryId);
    if (!category) {
      throw new CategoryNotFoundError(categoryId);
    }

    const lastPriceInCents =
      dto.lastPriceInCents !== undefined ? dto.lastPriceInCents : existing.lastPriceInCents;

    const updated: Product = {
      ...existing,
      name,
      categoryId,
      lastPriceInCents,
      lastPriceCurrencyCode: dto.lastPriceCurrencyCode !== undefined ? dto.lastPriceCurrencyCode : existing.lastPriceCurrencyCode,
      updatedAt: new Date().toISOString(),
    };

    await this.productRepo.saveProduct(updated);
    return updated;
  }
}

export class DeleteProductUseCase {
  constructor(private productRepo: ProductRepository) {}

  async execute(id: string): Promise<void> {
    const existing = await this.productRepo.getProductById(id);
    if (!existing) {
      throw new ProductNotFoundError(id);
    }
    await this.productRepo.deleteProduct(id);
  }
}

export class GetProductPriceHistoryUseCase {
  constructor(
    private purchaseRepo: PurchaseRepository,
    private productRepo: ProductRepository
  ) {}

  async execute(productId: string): Promise<{ product: Product; history: ProductOccurrence[] }> {
    const product = await this.productRepo.getProductById(productId);
    if (!product) {
      throw new ProductNotFoundError(productId);
    }

    const history = await this.purchaseRepo.getProductPriceHistory(productId);
    return { product, history };
  }
}
