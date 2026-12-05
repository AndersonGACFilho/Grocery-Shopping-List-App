import { AppClock } from '../../../core/date/AppClock';
import { PurchaseWithItems, ShoppingList, ShoppingListItem } from '../../../core/domain/entities';
import { FrequentItem, SuggestedList, frequentItems, lastPurchase, suggestLists } from '../../../core/domain/ListSuggestions';
import {
  CartRepository,
  PlannedPurchaseRepository,
  ProductRepository,
  PurchaseRepository,
  ShoppingListRepository,
} from '../../../core/domain/repositories/RepositoryContracts';
import { contentFactorOf, normalizedUnitOf } from '../../../core/domain/UnitPrice';
import { InvalidNameError, InvalidQuantityError, ShoppingListNotFoundError } from '../../../core/errors/DomainErrors';
import { CurrencyCode } from '../../../core/money/Money';
import { itemKeyOf } from '../../../core/pricing/PriceSeries';
import { MarketListTotal, estimateListTotals } from '../../../core/pricing/StoreComparison';
import { generateUuid } from '../../../core/uuid/uuid';
import { PriceModelSource } from '../../markets/application/PriceModelService';

export interface ShoppingListItemInput {
  readonly productId: string;
  readonly quantity: number;
}

function cleanListName(name: string): string {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new InvalidNameError('Shopping list');
  return clean;
}

/** Validated, de-duplicated items in the given order (a repeated product keeps its first position). */
function buildItems(listId: string, items: ReadonlyArray<ShoppingListItemInput>, now: string): ShoppingListItem[] {
  const merged = new Map<string, number>();
  for (const item of items) {
    if (!(item.quantity > 0)) throw new InvalidQuantityError(item.quantity);
    merged.set(item.productId, item.quantity);
  }
  return [...merged.entries()].map(([productId, quantity], position) => ({
    id: generateUuid(), listId, productId, quantity, position, createdAt: now,
  }));
}

const itemsOf = (list: ShoppingList): ShoppingListItemInput[] =>
  [...list.items].sort((a, b) => a.position - b.position).map(({ productId, quantity }) => ({ productId, quantity }));

export class GetShoppingListsUseCase {
  constructor(private readonly listRepo: ShoppingListRepository) {}

  async execute(): Promise<ShoppingList[]> {
    const rank = (list: ShoppingList) => (list.status === 'shopping' ? 0 : 1);
    return (await this.listRepo.getAll()).sort((a, b) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt));
  }
}

export class GetShoppingListUseCase {
  constructor(private readonly listRepo: ShoppingListRepository) {}

  execute(listId: string): Promise<ShoppingList | null> {
    return this.listRepo.getById(listId);
  }
}

export interface CreateShoppingListDto {
  readonly name: string;
  readonly items?: ReadonlyArray<ShoppingListItemInput>;
  readonly baseListId?: string | null;
}

export class CreateShoppingListUseCase {
  constructor(private readonly listRepo: ShoppingListRepository, private readonly clock: AppClock) {}

  async execute(dto: CreateShoppingListDto): Promise<ShoppingList> {
    const now = this.clock.now().toISOString();
    const id = generateUuid();
    const list: ShoppingList = {
      id,
      name: cleanListName(dto.name),
      status: 'draft',
      baseListId: dto.baseListId ?? null,
      timesUsed: 0,
      lastUsedAt: null,
      createdAt: now,
      updatedAt: now,
      items: buildItems(id, dto.items ?? [], now),
    };
    await this.listRepo.save(list);
    return list;
  }
}

export interface UpdateShoppingListDto {
  readonly id: string;
  readonly name?: string;
  readonly items?: ReadonlyArray<ShoppingListItemInput>;
}

export class UpdateShoppingListUseCase {
  constructor(private readonly listRepo: ShoppingListRepository, private readonly clock: AppClock) {}

  async execute(dto: UpdateShoppingListDto): Promise<ShoppingList> {
    const list = await this.listRepo.getById(dto.id);
    if (!list) throw new ShoppingListNotFoundError(dto.id);
    const now = this.clock.now().toISOString();
    const updated: ShoppingList = {
      ...list,
      name: dto.name === undefined ? list.name : cleanListName(dto.name),
      items: dto.items === undefined ? list.items : buildItems(list.id, dto.items, now),
      updatedAt: now,
    };
    await this.listRepo.save(updated);
    return updated;
  }
}

/** "Use as a base": a new draft with the same items. */
export class DuplicateShoppingListUseCase {
  constructor(private readonly listRepo: ShoppingListRepository, private readonly createList: CreateShoppingListUseCase) {}

  async execute(listId: string, name: string): Promise<ShoppingList> {
    const list = await this.listRepo.getById(listId);
    if (!list) throw new ShoppingListNotFoundError(listId);
    return this.createList.execute({ name, items: itemsOf(list), baseListId: list.id });
  }
}

export class DeleteShoppingListUseCase {
  constructor(private readonly listRepo: ShoppingListRepository, private readonly cartRepo: CartRepository) {}

  async execute(listId: string): Promise<void> {
    const session = await this.cartRepo.getSession();
    if (session?.shoppingListId === listId) await this.cartRepo.saveSession({ ...session, shoppingListId: null });
    await this.listRepo.delete(listId);
  }
}

/** "Save as list" from a finished purchase ("Repeat purchase" uses the same items). */
export class CreateListFromPurchaseUseCase {
  constructor(private readonly purchaseRepo: PurchaseRepository, private readonly createList: CreateShoppingListUseCase) {}

  async execute(purchaseId: string, name: string): Promise<ShoppingList> {
    const purchase = await this.purchaseRepo.getPurchaseById(purchaseId);
    return this.createList.execute({
      name,
      items: (purchase?.items ?? []).map((item) => ({ productId: item.productId, quantity: item.quantity })),
    });
  }
}

/** "Save as list" from the cart of the purchase in progress. */
export class SaveCartAsListUseCase {
  constructor(private readonly cartRepo: CartRepository, private readonly createList: CreateShoppingListUseCase) {}

  async execute(name: string): Promise<ShoppingList> {
    const items = await this.cartRepo.getItems();
    return this.createList.execute({ name, items: items.map((item) => ({ productId: item.productId, quantity: item.quantity })) });
  }
}

/**
 * Starts shopping with a list: its items become planned items (shown in the
 * "Planned" section) and the list is attached to the purchase in progress.
 * Products already planned with an explicit edit keep the user's edit.
 */
export class UseListForShoppingUseCase {
  constructor(
    private readonly listRepo: ShoppingListRepository,
    private readonly plannedRepo: PlannedPurchaseRepository,
    private readonly cartRepo: CartRepository,
    private readonly clock: AppClock,
  ) {}

  async execute(listId: string): Promise<ShoppingList> {
    const list = await this.listRepo.getById(listId);
    if (!list) throw new ShoppingListNotFoundError(listId);
    const now = this.clock.now().toISOString();
    const previous = await this.cartRepo.getSession();
    if (previous?.shoppingListId && previous.shoppingListId !== listId) {
      const other = await this.listRepo.getById(previous.shoppingListId);
      if (other?.status === 'shopping') await this.listRepo.save({ ...other, status: 'draft', updatedAt: now });
    }
    const planned = new Map((await this.plannedRepo.getAll()).map((item) => [item.productId, item]));
    for (const item of itemsOf(list)) {
      const existing = planned.get(item.productId);
      if (existing?.quantityWasExplicitlyEdited) continue;
      await this.plannedRepo.save({
        productId: item.productId,
        quantity: item.quantity,
        unitPriceInCents: existing?.unitPriceInCents ?? null,
        currencyCode: existing?.currencyCode ?? null,
        quantityWasExplicitlyEdited: false,
        priceWasExplicitlyEdited: existing?.priceWasExplicitlyEdited ?? false,
        updatedAt: now,
      });
    }
    await this.cartRepo.saveSession({
      shoppingListId: list.id,
      marketId: previous?.marketId ?? null,
      position: previous?.position ?? null,
      purchaseDate: previous?.purchaseDate ?? null,
      currencyCode: previous?.currencyCode ?? null,
      lookupId: previous?.lookupId ?? null,
      startedAt: previous?.startedAt ?? now,
    });
    const shopping = { ...list, status: 'shopping' as const, updatedAt: now };
    await this.listRepo.save(shopping);
    return shopping;
  }
}

/** Detaches the list from the purchase in progress (back to buying without a list). */
export class StopUsingListUseCase {
  constructor(private readonly listRepo: ShoppingListRepository, private readonly cartRepo: CartRepository, private readonly clock: AppClock) {}

  async execute(): Promise<void> {
    const session = await this.cartRepo.getSession();
    if (!session?.shoppingListId) return;
    const list = await this.listRepo.getById(session.shoppingListId);
    if (list?.status === 'shopping') await this.listRepo.save({ ...list, status: 'draft', updatedAt: this.clock.now().toISOString() });
    await this.cartRepo.saveSession({ ...session, shoppingListId: null });
  }
}

export interface PurchaseRecommendations {
  readonly lists: ReadonlyArray<SuggestedList>;
  readonly lastPurchase: PurchaseWithItems | null;
  readonly frequentItems: ReadonlyArray<FrequentItem>;
}

/** What the purchase screen offers while the cart is empty. */
export class GetPurchaseRecommendationsUseCase {
  constructor(
    private readonly listRepo: ShoppingListRepository,
    private readonly purchaseRepo: PurchaseRepository,
    private readonly plannedRepo: PlannedPurchaseRepository,
    private readonly cartRepo: CartRepository,
  ) {}

  async execute(): Promise<PurchaseRecommendations> {
    const [lists, purchases, planned, cart] = await Promise.all([
      this.listRepo.getAll(),
      this.purchaseRepo.getAllPurchases(),
      this.plannedRepo.getAll(),
      this.cartRepo.getItems(),
    ]);
    const excluded = new Set([...planned.map((item) => item.productId), ...cart.map((item) => item.productId)]);
    return {
      lists: suggestLists(lists),
      lastPurchase: lastPurchase(purchases),
      frequentItems: frequentItems(purchases, excluded),
    };
  }
}

/** Expected cost of a list at each market, with how much of it is estimated. */
export class CompareListAcrossMarketsUseCase {
  constructor(private readonly models: PriceModelSource, private readonly productRepo: ProductRepository) {}

  async execute(items: ReadonlyArray<ShoppingListItemInput>, currency: CurrencyCode): Promise<MarketListTotal[]> {
    const [model, products] = await Promise.all([this.models.get(currency), this.productRepo.getAllProducts()]);
    const productsById = new Map(products.map((product) => [product.id, product]));
    const lines = items.flatMap((item) => {
      const product = productsById.get(item.productId);
      if (!product) return [];
      return [{
        itemKey: itemKeyOf({ productId: product.id, normalizedUnit: normalizedUnitOf(product) }),
        quantity: item.quantity,
        contentFactor: contentFactorOf(product),
      }];
    });
    if (lines.length === 0) return [];
    return estimateListTotals(model.fit, lines, model.fit.markets(), model.deflatorErrorVariance);
  }
}
