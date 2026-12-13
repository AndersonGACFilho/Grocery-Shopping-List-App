import { CartSession } from './entities';

/** Session fields the purchase in progress can change after it starts. */
export type CartSessionPatch = Partial<Omit<CartSession, 'startedAt'>>;

/** A purchase in progress with no list, market, position or explicit date yet. */
export function emptyCartSession(startedAt: string): CartSession {
  return {
    shoppingListId: null,
    marketId: null,
    position: null,
    purchaseDate: null,
    currencyCode: null,
    lookupId: null,
    startedAt,
  };
}
