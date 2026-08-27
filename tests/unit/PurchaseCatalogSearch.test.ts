import { matchesPurchaseCatalogSearch } from '../../src/modules/purchases/application/PurchaseCatalogSearch';

describe('purchase catalogue search', () => {
  it('finds a product by name or category independently of accents', () => {
    expect(matchesPurchaseCatalogSearch('Café moído', 'Mercearia', 'cafe')).toBe(true);
    expect(matchesPurchaseCatalogSearch('Café moído', 'Mercearia', 'mercearia')).toBe(true);
  });

  it('accepts small typing errors without accepting unrelated short terms', () => {
    expect(matchesPurchaseCatalogSearch('Arroz', 'Mercearia', 'merceara')).toBe(true);
    expect(matchesPurchaseCatalogSearch('Arroz', 'Mercearia', 'carne')).toBe(false);
    expect(matchesPurchaseCatalogSearch('Arroz', 'Mercearia', 'ar')).toBe(true);
  });
});
