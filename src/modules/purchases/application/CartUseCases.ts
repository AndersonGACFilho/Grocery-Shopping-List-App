import { emptyCartSession, CartSessionPatch } from '../../../core/domain/Cart';
import { CartItem, CartSession, Product } from '../../../core/domain/entities';
import { CartRepository, ProductRepository } from '../../../core/domain/repositories/RepositoryContracts';
import { AppClock } from '../../../core/date/AppClock';

export interface RestoredCartItem extends CartItem {
  readonly product: Product;
}

export interface RestoredCart {
  readonly items: ReadonlyArray<RestoredCartItem>;
  readonly session: CartSession | null;
}

export type CartItemInput = Omit<CartItem, 'updatedAt'>;

/** Detaches something the purchase in progress was attached to (the list in use, a queued lookup...). */
export interface CartSessionDetacher {
  execute(): Promise<void>;
}

/**
 * Loads the purchase in progress saved before the app was closed. Items whose
 * product was deleted in the meantime are dropped from the saved cart.
 */
export class RestoreCartUseCase {
  constructor(private readonly cartRepo: CartRepository, private readonly productRepo: ProductRepository) {}

  async execute(): Promise<RestoredCart> {
    const [items, session, products] = await Promise.all([
      this.cartRepo.getItems(),
      this.cartRepo.getSession(),
      this.productRepo.getAllProducts(),
    ]);
    const productsById = new Map(products.map((product) => [product.id, product]));
    const restored: RestoredCartItem[] = [];
    for (const item of items) {
      const product = productsById.get(item.productId);
      if (product) restored.push({ ...item, product });
      else await this.cartRepo.removeItem(item.productId);
    }
    return { items: restored, session };
  }
}

/** Saves one cart item; the first item starts the session. */
export class SaveCartItemUseCase {
  constructor(private readonly cartRepo: CartRepository, private readonly clock: AppClock) {}

  async execute(item: CartItemInput): Promise<void> {
    const now = this.clock.now().toISOString();
    if (!(await this.cartRepo.getSession())) await this.cartRepo.saveSession(emptyCartSession(now));
    await this.cartRepo.saveItem({ ...item, updatedAt: now });
  }
}

export class RemoveCartItemUseCase {
  constructor(private readonly cartRepo: CartRepository) {}

  async execute(productId: string): Promise<void> {
    await this.cartRepo.removeItem(productId);
  }
}

/** Changes the session of the purchase in progress, starting one if needed. */
export class UpdateCartSessionUseCase {
  constructor(private readonly cartRepo: CartRepository, private readonly clock: AppClock) {}

  async execute(patch: CartSessionPatch): Promise<CartSession> {
    const current = (await this.cartRepo.getSession()) ?? emptyCartSession(this.clock.now().toISOString());
    const next = { ...current, ...patch };
    await this.cartRepo.saveSession(next);
    return next;
  }
}

/** Discards the purchase in progress: detaches it, then empties the cart and its session. */
export class ClearCartUseCase {
  constructor(private readonly cartRepo: CartRepository, private readonly detachers: ReadonlyArray<CartSessionDetacher> = []) {}

  async execute(): Promise<void> {
    for (const detacher of this.detachers) await detacher.execute();
    await this.cartRepo.clear();
  }
}

/** What the purchase draft needs to survive app restarts. */
export interface CartServices {
  readonly restore: RestoreCartUseCase;
  readonly saveItem: SaveCartItemUseCase;
  readonly removeItem: RemoveCartItemUseCase;
  readonly updateSession: UpdateCartSessionUseCase;
  readonly clear: ClearCartUseCase;
}

export function createCartServices(
  cartRepo: CartRepository,
  productRepo: ProductRepository,
  clock: AppClock,
  detachers: ReadonlyArray<CartSessionDetacher> = [],
): CartServices {
  return {
    restore: new RestoreCartUseCase(cartRepo, productRepo),
    saveItem: new SaveCartItemUseCase(cartRepo, clock),
    removeItem: new RemoveCartItemUseCase(cartRepo),
    updateSession: new UpdateCartSessionUseCase(cartRepo, clock),
    clear: new ClearCartUseCase(cartRepo, detachers),
  };
}
