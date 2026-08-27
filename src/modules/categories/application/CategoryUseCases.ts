import { CategoryRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { Category } from '../../../core/domain/entities';
import { InvalidNameError, CategoryNotFoundError } from '../../../core/errors/DomainErrors';
import { generateUuid } from '../../../core/uuid/uuid';

const DEFAULT_CATEGORIES_PT = [
  'Sem categoria',
  'Hortifruti',
  'Carnes',
  'Padaria',
  'Laticínios',
  'Mercearia',
  'Bebidas',
  'Congelados',
  'Limpeza',
  'Higiene',
  'Pet',
  'Outros',
];

const DEFAULT_CATEGORIES_EN = [
  'Uncategorized',
  'Produce',
  'Meats',
  'Bakery',
  'Dairy',
  'Grocery',
  'Beverages',
  'Frozen',
  'Cleaning',
  'Personal Care',
  'Pets',
  'Others',
];

const UNCATEGORIZED_CATEGORY_NAMES = new Set(['sem categoria', 'uncategorized']);

export function findUncategorizedCategory(categories: ReadonlyArray<Category>): Category | undefined {
  return categories.find((category) => UNCATEGORIZED_CATEGORY_NAMES.has(category.name.trim().toLocaleLowerCase()));
}

export class InitializeDefaultCategoriesUseCase {
  constructor(private categoryRepo: CategoryRepository) {}

  async execute(locale: string = 'pt-BR'): Promise<Category[]> {
    const existing = await this.categoryRepo.getAllCategories();
    if (existing.length > 0) {
      const uncategorized = findUncategorizedCategory(existing);
      if (uncategorized) return existing;

      const now = new Date().toISOString();
      const category: Category = {
        id: generateUuid(),
        name: locale.startsWith('en') ? 'Uncategorized' : 'Sem categoria',
        createdAt: now,
        updatedAt: now,
      };
      await this.categoryRepo.saveCategory(category);
      return [category, ...existing];
    }

    const defaultNames = locale.startsWith('en') ? DEFAULT_CATEGORIES_EN : DEFAULT_CATEGORIES_PT;
    const now = new Date().toISOString();

    const categoriesToCreate: Category[] = defaultNames.map((name) => ({
      id: generateUuid(),
      name,
      createdAt: now,
      updatedAt: now,
    }));

    await this.categoryRepo.saveCategories(categoriesToCreate);
    return categoriesToCreate;
  }
}

export class GetCategoriesUseCase {
  constructor(private categoryRepo: CategoryRepository) {}

  async execute(): Promise<Category[]> {
    return this.categoryRepo.getAllCategories();
  }
}

export class CreateCategoryUseCase {
  constructor(private categoryRepo: CategoryRepository) {}

  async execute(name: string): Promise<Category> {
    const cleanName = name.trim();
    if (!cleanName) {
      throw new InvalidNameError('Category');
    }

    const now = new Date().toISOString();
    const category: Category = {
      id: generateUuid(),
      name: cleanName,
      createdAt: now,
      updatedAt: now,
    };

    await this.categoryRepo.saveCategory(category);
    return category;
  }
}

export class UpdateCategoryUseCase {
  constructor(private categoryRepo: CategoryRepository) {}

  async execute(id: string, name: string): Promise<Category> {
    const cleanName = name.trim();
    if (!cleanName) {
      throw new InvalidNameError('Category');
    }

    const existing = await this.categoryRepo.getCategoryById(id);
    if (!existing) {
      throw new CategoryNotFoundError(id);
    }

    const updated: Category = {
      ...existing,
      name: cleanName,
      updatedAt: new Date().toISOString(),
    };

    await this.categoryRepo.saveCategory(updated);
    return updated;
  }
}

export class DeleteCategoryUseCase {
  constructor(private categoryRepo: CategoryRepository) {}

  async execute(id: string): Promise<void> {
    const existing = await this.categoryRepo.getCategoryById(id);
    if (!existing) {
      throw new CategoryNotFoundError(id);
    }
    await this.categoryRepo.deleteCategory(id);
  }
}
