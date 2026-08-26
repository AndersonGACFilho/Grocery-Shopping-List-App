import '@formatjs/intl-pluralrules/polyfill-force.js';
import '@formatjs/intl-pluralrules/locale-data/en.js';
import '@formatjs/intl-pluralrules/locale-data/pt.js';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import commonPt from './pt-BR/common.json';
import walletPt from './pt-BR/wallet.json';
import productsPt from './pt-BR/products.json';
import purchasePt from './pt-BR/purchase.json';
import historyPt from './pt-BR/history.json';
import settingsPt from './pt-BR/settings.json';
import errorsPt from './pt-BR/errors.json';

import commonEn from './en/common.json';
import walletEn from './en/wallet.json';
import productsEn from './en/products.json';
import purchaseEn from './en/purchase.json';
import historyEn from './en/history.json';
import settingsEn from './en/settings.json';
import errorsEn from './en/errors.json';

export const resources = {
  'pt-BR': {
    common: commonPt,
    wallet: walletPt,
    products: productsPt,
    purchase: purchasePt,
    history: historyPt,
    settings: settingsPt,
    errors: errorsPt,
  },
  en: {
    common: commonEn,
    wallet: walletEn,
    products: productsEn,
    purchase: purchaseEn,
    history: historyEn,
    settings: settingsEn,
    errors: errorsEn,
  },
};

i18n.use(initReactI18next).init({
  resources,
  lng: 'pt-BR',
  fallbackLng: 'pt-BR',
  interpolation: {
    escapeValue: false,
  },
  defaultNS: 'common',
});

export default i18n;
