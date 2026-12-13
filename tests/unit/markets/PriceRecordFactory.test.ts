import { priceRecordFromPurchaseItem } from '../../../src/core/domain/PriceRecordFactory';

describe('priceRecordFromPurchaseItem', () => {
  const purchase = { purchaseDate: '2026-11-10', marketId: 'm1', currencyCode: 'BRL' as const, createdAt: '2026-11-10T12:00:00Z' };
  const item = { id: 'item-1', purchaseId: 'p1', productId: 'coffee', quantity: 2, unitPriceInCents: 1899, totalInCents: 3798 };

  it('normalizes the price with the product package and keeps the item id', () => {
    const record = priceRecordFromPurchaseItem(purchase, item, { measureUnit: 'un', packageSize: 500, packageUnit: 'g' }, { promotionFlag: true });
    expect(record).toMatchObject({
      id: 'item-1', marketId: 'm1', purchaseId: 'p1', source: 'purchase', quantity: 2,
      unitPriceInMinorUnits: 1899, normalizedPriceInMinorUnits: 3798, normalizedUnit: 'kg',
      promotionFlag: true, priceCondition: null, recordedOn: '2026-11-10', currencyCode: 'BRL',
    });
  });

  it('prefers the original purchase currency and treats legacy products as per unit', () => {
    const record = priceRecordFromPurchaseItem({ ...purchase, originalCurrency: 'USD' }, item, null);
    expect(record).toMatchObject({ currencyCode: 'USD', normalizedUnit: 'un', normalizedPriceInMinorUnits: 1899, promotionFlag: null });
  });
});
