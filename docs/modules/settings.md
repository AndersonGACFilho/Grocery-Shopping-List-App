# Module: Settings & Internationalization

## 1. Settings Module
Manages:
- Switching between `pt-BR` and `en` interface languages.
- Configuring the wallet name, default cycle budget (in integer cents), and cycle turnover day (1 to 31).
- Prospective cycle change rules.
- Triggering JSON backup exports and import preview modals.

## 2. Internationalization Module
- **Engine**: `i18next` + `react-i18next`.
- **Supported Locales**:
  - `pt-BR`: Portuguese (Brazil) - Default
  - `en`: English
- **Namespaces**: `common`, `wallet`, `products`, `purchase`, `history`, `settings`, `errors`.
- **Currency Invariant**: The currency is always Brazilian Real (`BRL` / `R$`) formatted cleanly for each locale.
- **Domain Text Invariant**: User-created names, categories, notes, and imported texts are NEVER auto-translated.

## 3. Testing
Covered by `tests/components/Internationalization.test.ts`.
