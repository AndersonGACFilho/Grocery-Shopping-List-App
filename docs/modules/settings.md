# Module: Settings & Internationalization

## 1. Settings Module
Manages:
- Switching between `pt-BR` and `en` interface languages.
- Choosing an interface scale of 100%, 115%, or 130% for improved readability and larger touch targets. The choice is persisted locally on the device and applies to the complete application shell.
- Configuring the wallet name, default cycle budget (in integer cents), and cycle turnover day (1 to 31).
- Prospective cycle change rules.
- Triggering JSON backup exports and import preview modals.
- The "Markets and prices" card (`MarketSettingsCard`):
  - GPS recognition radius (100/150/300 m), used only to recognize the shop the user is in;
  - comparison radius (5/15/30 km, no limit, or custom 1–200 km; default 15 km): markets farther away appear under "Other places" and are never recommended;
  - OpenStreetMap suggestions;
  - Home (set from the current position, or cleared);
  - location permission status;
  - IPCA status, region, refresh and review of suggestions.

  See [Markets](markets.md).
- The "Updates" card (`UpdatesCard`):
  - installed version and "Check for updates";
  - notes of a newer release, with "Download and install";
  - the daily automatic check switch.

  See [In-App Updates](updates.md).

## 2. Internationalization Module
- **Engine**: `i18next` + `react-i18next`.
- **Supported Locales**:
  - `pt-BR`: Portuguese (Brazil) - Default
  - `en`: English
- **Namespaces**: `common`, `wallet`, `products`, `purchase`, `history`, `settings`, `errors`, `lists`, `markets`, `updates`.
- **Currency preference**: The app detects a locale-based currency on first run and lets the user select a supported currency. The choice is persisted locally; historical purchases retain their captured currency.
- **Language preference**: The interface language is detected from the device on first use and persisted when changed manually.
- **Domain Text Invariant**: User-created names, categories, notes, and imported texts are NEVER auto-translated.

## 3. Testing
Covered by `tests/components/Internationalization.test.ts`.

## 4. Accessibility

The interface-scale preference belongs to the application presentation layer, not to the wallet domain or backup data. `UiScaleProvider` owns persistence and applies the selected scale at the application root so every screen, modal, bottom bar, and touch target follows the same preference.
