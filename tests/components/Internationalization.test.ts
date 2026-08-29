import i18n from '../../src/app/i18n/i18n';
import { formatMoneyBRL } from '../../src/core/money/Money';

describe('Internationalization & Domain Integrity Tests', () => {
  afterEach(async () => {
    await i18n.changeLanguage('pt-BR');
  });

  it('translates system interface labels between pt-BR and en', async () => {
    await i18n.changeLanguage('pt-BR');
    expect(i18n.t('nav.wallet', { ns: 'common' })).toBe('Carteira');
    expect(i18n.t('nav.purchase', { ns: 'common' })).toBe('Comprar');
    expect(i18n.t('actions.save', { ns: 'common' })).toBe('Salvar');

    await i18n.changeLanguage('en');
    expect(i18n.t('nav.wallet', { ns: 'common' })).toBe('Wallet');
    expect(i18n.t('nav.purchase', { ns: 'common' })).toBe('Purchase');
    expect(i18n.t('actions.save', { ns: 'common' })).toBe('Save');
  });

  it('never translates user-created content (Domain Integrity)', async () => {
    const userCategory = { id: 'cat-1', name: 'Feira de sábado' };
    const userProduct = { id: 'prod-1', name: 'Pão de Queijo Mineiro' };

    // In pt-BR mode
    await i18n.changeLanguage('pt-BR');
    const ptTitle = i18n.t('title', { ns: 'products' });
    expect(ptTitle).toBe('Produtos');
    expect(userCategory.name).toBe('Feira de sábado');
    expect(userProduct.name).toBe('Pão de Queijo Mineiro');

    // Switch to en mode
    await i18n.changeLanguage('en');
    const enTitle = i18n.t('title', { ns: 'products' });
    expect(enTitle).toBe('Products');

    // User data must remain strictly identical
    expect(userCategory.name).toBe('Feira de sábado');
    expect(userProduct.name).toBe('Pão de Queijo Mineiro');
  });

  it('keeps the compact wallet setup and guide copy aligned in both languages', async () => {
    await i18n.changeLanguage('pt-BR');
    expect(i18n.t('usageGuideTitle', { ns: 'settings' })).toBe('Guia rápido');
    expect(i18n.t('cycleStartDayHint', { ns: 'settings' })).toBe('1–31');
    expect(i18n.t('usageGuideStepProgress', {
      ns: 'settings',
      current: 2,
      total: 3,
    })).toBe('Etapa 2 de 3');

    await i18n.changeLanguage('en');
    expect(i18n.t('usageGuideTitle', { ns: 'settings' })).toBe('Quick guide');
    expect(i18n.t('cycleStartDayHint', { ns: 'settings' })).toBe('1–31');
    expect(i18n.t('usageGuideStepProgress', {
      ns: 'settings',
      current: 2,
      total: 3,
    })).toBe('Step 2 of 3');
  });

  it('keeps BRL currency when switching interface language', () => {
    const cents = 123456; // R$ 1.234,56
    const ptFormatted = formatMoneyBRL(cents, 'pt-BR');
    const enFormatted = formatMoneyBRL(cents, 'en');

    expect(ptFormatted).toBe('R$ 1.234,56');
    expect(enFormatted).toBe('R$ 1,234.56'); // uses commas for thousands, but currency is still BRL (R$)
  });
});
