# Module: Shopping Lists

## 1. Purpose & Responsibilities

Reusable shopping lists that are **optional**: buying without a list stays the default flow. Lists are recommended while the cart is empty and priced at every known market.

- Create, rename, edit, duplicate ("use as base") and delete lists.
- Recommend lists, "repeat purchase" and frequent items on an empty Purchase screen.
- Start a purchase with a list: its items become planned items (ADR 018).
- Save the current cart as a list.
- Estimate a list's total at each market with the price model of the [Markets](markets.md) module.

Decision record: [ADR 023](../adr/023-shopping-lists-markets-and-price-model.md).

## 2. Non-Responsibilities

- Does not finalize purchases or record prices (purchases and markets do).
- Does not own the planning rules or section precedence (`PurchasePlanningUseCases`, ADR 018). A list only feeds the plan.
- Never translates list names or product names (user content).

## 3. Domain Rules

- **Names** are trimmed, with inner whitespace collapsed; an empty name is rejected (`InvalidNameError`).
- **Quantities** must be greater than zero (`InvalidQuantityError`). A product appears once per list: when repeated, it keeps its first position and the last quantity.
- **Status:**

  | Status | Meaning |
  |---|---|
  | `draft` | A list that is not being used right now. |
  | `shopping` | Attached to the purchase in progress. At most one list at a time; using another list returns the previous one to `draft`. |
  | `completed` | A purchase was finalized with it. `times_used` is incremented and `last_used_at` set; the items stay, so the list can be used again. |

- **Using a list** (`UseListForShoppingUseCase`) writes each item as a planned purchase item and stores the list in the cart session.
  - A product already planned with an explicitly edited quantity keeps the user's edit.
  - Items added to the cart outside the list are saved with `purchase_items.is_unplanned = 1` and shown with an "Off the list" badge.
- **Stop using** (`StopUsingListUseCase`) detaches the list from the cart without touching the cart items.
- **Suggestions** (`core/domain/ListSuggestions.ts`):
  - the 3 most recently used lists, then the 3 most used, without repetition;
  - "repeat purchase" from the last purchase;
  - up to 8 frequent items: products in ≥ 2 of the last 6 purchases that are neither in the cart nor planned.
- **Before any use case that rewrites the cart session**, the presentation awaits the draft store's write queue (`whenSaved()`), so a pending cart write cannot overwrite the new session.

## 4. Public API & Use Cases

`src/modules/shoppingLists/application/ShoppingListUseCases.ts`, exposed as `services.shoppingLists.*`:

| Use case | Purpose |
|---|---|
| `GetShoppingListsUseCase` / `GetShoppingListUseCase` | All lists (the one in use first) / one list. |
| `CreateShoppingListUseCase` / `UpdateShoppingListUseCase` | Create, rename or replace items. |
| `DuplicateShoppingListUseCase` | "Use as base": a copy with a new name and `base_list_id`. |
| `DeleteShoppingListUseCase` | Delete a list. Purchases keep their `shopping_list_id` as history. |
| `CreateListFromPurchaseUseCase` | "Repeat purchase" as a new list. |
| `SaveCartAsListUseCase` | Save the cart in progress as a list. |
| `UseListForShoppingUseCase` / `StopUsingListUseCase` | Attach or detach a list to the purchase in progress. |
| `GetPurchaseRecommendationsUseCase` | Lists, last purchase and frequent items for the empty cart. |
| `CompareListAcrossMarketsUseCase` | Σ quantity × predicted price at each market, with the estimated share and the interval. Takes the comparison area: nearby markets are compared and the cheapest is marked; markets outside the radius come apart as "Other places", with their distance and no verdict (see [Markets § 5.9](markets.md#59-comparison-area-recommend-only-nearby-markets-coredomainmarketproximityts)). |

## 5. Presentation

- **Purchase tab, empty cart:** `PurchaseRecommendationsPanel` offers:
  - "Start without a list";
  - recent and most used lists ("Use" / "Use as base");
  - "Repeat purchase";
  - frequent item chips;
  - "See all lists".
- **Purchase tab, list in use:**
  - `ShoppingListInUseBanner` shows the name, progress, the best market for the list, "View list" and "Stop using";
  - "Save as list" asks for a name in `NameInputModal`.
- **`ShoppingListsScreen`** (Purchase stack): all lists with empty, loading and error states. Each row shows the best market for that list.
- **`ShoppingListEditorScreen`:**
  - name, then **"Best market for this list"** (`ListBestMarket`): the nearby market with the lowest expected total, how the next one compares ("~7% more expensive", "equivalent", "inconclusive"), a note when most prices are estimated, or "not enough prices yet" when no nearby market can be estimated;
  - product search with "create product";
  - quantity steppers, swipe to remove with Undo;
  - the best nearby price of each item ("Best: market Z ≈ R$ Y · +N markets");
  - per-market totals (`MarketTotalsCard`) for the nearby markets, ordered and showing the estimated share, then "Other places" with distance and total only;
  - "Start shopping", or tap a nearby market in the totals card to start shopping there. Starting at a market also sets it on the cart session.
  - items are saved as they change. **"Save list"** keeps the typed name and returns to the lists; leaving by the header or the system back button also keeps it;
  - a list just created or copied ("Use as base") also shows **"Discard list"**, which deletes it and returns.

## 6. Persistence

- `shopping_lists` and `shopping_list_items` (migration 007).
- `purchases.shopping_list_id` and `purchase_items.is_unplanned`.
- The cart session keeps the list in use (`cart_session.shopping_list_id`).

Lists travel in backups since schema v4. Import matches them by id, and an imported list is never in use; see [backup format](../import-export/backup-format.md).

## 7. Testing

- `tests/unit/markets/ListSuggestions.test.ts`
- `tests/integration/ShoppingListAndMarketUseCases.test.ts` (lifecycle, using and stopping, recommendations, totals per market)
- `tests/integration/CartPersistence.test.ts`
- `tests/integration/FinalizePurchaseWithMarkets.test.ts` (list completion and unplanned items)
- `tests/components/UndoAndVerdict.test.ts`
