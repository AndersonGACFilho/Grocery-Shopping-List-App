import { PlannedPurchaseItem, Product, PurchaseWithItems } from '../../src/core/domain/entities';
import { PurchaseRepository } from '../../src/core/domain/repositories/RepositoryContracts';
import { BuildPurchaseProductSectionsUseCase, GetRecentlyPurchasedProductsUseCase } from '../../src/modules/purchases/application/PurchasePlanningUseCases';

const product = (id: string): Product => ({ id, name: id, categoryId: 'category', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' });
const plan = (productId: string): PlannedPurchaseItem => ({ productId, quantity: 3, unitPriceInCents: 1750, currencyCode: 'BRL', quantityWasExplicitlyEdited: true, priceWasExplicitlyEdited: false, updatedAt: '2026-01-01T00:00:00Z' });
const purchase = (id: string, date: string, productIds: string[]): PurchaseWithItems => ({
  id, cycleId: 'cycle', purchaseDate: date, purchaseTime: '10:00:00', totalInCents: 100, currencyCode: 'BRL', createdAt: `${date}T10:00:00Z`,
  items: productIds.map((productId, index) => ({ id: `${id}-${productId}`, purchaseId: id, productId, quantity: index + 2, unitPriceInCents: 100 + index, totalInCents: 100 + index })),
});

describe('purchase planning sections', () => {
  it('uses the exclusive Selected > Planned > Recent > Other precedence', () => {
    const sections = new BuildPurchaseProductSectionsUseCase().execute({
      products: ['selected', 'planned', 'recent', 'other'].map(product),
      selectedProductIds: new Set(['selected']),
      plannedItems: [plan('selected'), plan('planned')],
      recentProducts: [{ productId: 'selected', suggestedUnitPriceInCents: 100, currencyCode: 'BRL' }, { productId: 'planned', suggestedUnitPriceInCents: 100, currencyCode: 'BRL' }, { productId: 'recent', suggestedUnitPriceInCents: 100, currencyCode: 'BRL' }],
    });
    expect(sections.selected.map((entry) => entry.product.id)).toEqual(['selected']);
    expect(sections.planned.map((entry) => entry.product.id)).toEqual(['planned']);
    expect(sections.recent.map((entry) => entry.product.id)).toEqual(['recent']);
    expect(sections.others.map((entry) => entry.product.id)).toEqual(['other']);
  });

  it('uses all distinct products from the latest four purchases, preserving latest occurrence order and price', async () => {
    const purchases = [
      purchase('newest', '2026-05-05', ['A', 'B']), purchase('second', '2026-05-04', ['C', 'A']),
      purchase('third', '2026-05-03', ['D']), purchase('fourth', '2026-05-02', ['E']), purchase('oldest', '2026-05-01', ['F']),
    ];
    const repository = { getAllPurchases: jest.fn().mockResolvedValue(purchases) } as unknown as PurchaseRepository;
    const recent = await new GetRecentlyPurchasedProductsUseCase(repository).execute();
    expect(recent.map((entry) => entry.productId)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(recent.find((entry) => entry.productId === 'A')).toMatchObject({ suggestedUnitPriceInCents: 100 });
    expect(recent.find((entry) => entry.productId === 'F')).toBeUndefined();
  });
});
