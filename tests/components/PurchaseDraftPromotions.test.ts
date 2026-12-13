import { AppServices } from '../../src/app/bootstrap/AppContainer';
import { Product } from '../../src/core/domain/entities';
import { usePurchaseDraftStore } from '../../src/modules/purchases/presentation/usePurchaseDraftStore';

const product = (id: string): Product => ({
  id, name: id, categoryId: 'cat', lastPriceInCents: 500, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
});

describe('Purchase draft promotions', () => {
  afterEach(() => usePurchaseDraftStore.getState().clearDraft());

  it('keeps the manual promotion answer of each item', () => {
    const store = usePurchaseDraftStore.getState();
    store.toggleProduct(product('rice'));
    store.setPromotionFlag('rice', true);
    expect(usePurchaseDraftStore.getState().items.get('rice')?.promotionFlag).toBe(true);
    store.setPromotionFlag('rice', null);
    expect(usePurchaseDraftStore.getState().items.get('rice')?.promotionFlag).toBeNull();
  });

  it('sends probable promotion references only for prices left unanswered', async () => {
    const execute = jest.fn(async () => ({ id: 'purchase' }));
    const services = { finalizePurchaseUseCase: { execute } } as unknown as AppServices;
    const store = usePurchaseDraftStore.getState();
    store.toggleProduct(product('rice'));
    store.toggleProduct(product('beans'));
    store.setPromotionFlag('beans', false);

    await store.finalize(services, 'BRL', new Map([['rice', Math.log(600)], ['beans', Math.log(700)]]));

    const [dto] = execute.mock.calls[0] as unknown as [{ items: ReadonlyArray<{ productId: string; probablePromotionReferenceLog: number | null }> }];
    const byProduct = new Map(dto.items.map((item) => [item.productId, item.probablePromotionReferenceLog]));
    expect(byProduct.get('rice')).toBeCloseTo(Math.log(600));
    expect(byProduct.get('beans')).toBeNull();
    expect(usePurchaseDraftStore.getState().items.size).toBe(0);
  });
});
