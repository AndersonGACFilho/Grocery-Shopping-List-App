# Yur Market

[![Project Status: Active](https://www.repostatus.org/badges/latest/active.svg)](https://www.repostatus.org/#active)
[![React Native](https://img.shields.io/badge/React%20Native-0.75.5-61DAFB?logo=react&logoColor=20232a)](https://reactnative.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?logo=android&logoColor=white)](https://developer.android.com/)
[![Lint](https://img.shields.io/badge/lint-TypeScript%20strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/tsconfig#strict)
[![Tests](https://img.shields.io/badge/tests-Jest-C21325?logo=jest&logoColor=white)](https://jestjs.io/)
[![Android APK](https://img.shields.io/badge/build-Android%20APK-3DDC84?logo=githubactions&logoColor=white)](.github/workflows/android-apk.yml)
[![Lint CI](https://img.shields.io/badge/CI-lint-2088FF?logo=githubactions&logoColor=white)](.github/workflows/lint.yml)

An offline-first mobile application built with **React Native + TypeScript (Strict Mode)** for managing grocery shopping trips, recurring products catalog, planned spending budgets, credit card billing cycles, price history, two-sheet Excel workbooks, and manual inter-device synchronization.

---

## 1. Project Overview & Product Goals

The core concept of the application is the **billing cycle**. A user may go grocery shopping several times during the same credit card billing cycle. Instead of treating individual grocery trips as disconnected monthly receipts, every purchase occurring inside the same billing cycle consolidates into a single aggregate:
- Unified billing cycle date range (e.g. `10/08/2026 → 09/09/2026`)
- Consolidated cycle budget and live remaining/exceeded balance
- Category and product-level spending hierarchy
- Two-sheet Excel workbook (`.xlsx`)
- Comprehensive historical record

The application operates **100% offline** with zero backend, zero authentication, and zero cloud dependency. A few optional public sources enrich it when a connection exists and never block any flow: exchange rates (Frankfurter), IPCA price indexes (IBGE), app updates (GitHub Releases) and, with consent, nearby shop names (OpenStreetMap).

---

## 2. Key Features

- **Credit Card Billing Cycles**: Automatic cycle boundary determination based on a configurable start day (1 to 31) with calendar clamping (Feb 28/29, 30/31-day months, leap years, and Dec → Jan rollover).
- **Wallet & Budget Snapshot**: Planned budget per billing cycle. Historical cycles retain their original budget snapshots when wallet settings change prospectively.
- **Real-Time Shopping Checklist**: Live reactive calculation of item totals, purchase totals, and projected remaining cycle balance while walking through the grocery store.
- **Decimal Quantities**: Full support for weighted and fractional items (e.g., `1.5 kg`, `0.25 kg`).
- **Product Catalog & Price Tracking**: Suggests latest paid price upon item selection and preserves price history across shopping trips.
- **Optional Shopping Lists**: Reusable lists recommended while the cart is empty, alongside "repeat purchase" and frequent items. Buying without a list stays the default. A list's items feed the plan, items bought off the list are marked, and every list shows its expected total at each known market.
- **Persistent Cart**: The purchase in progress (items, prices, list, market) survives app restarts. Items are removed with a swipe and an Undo snackbar.
- **Markets by Location, Always Confirmed**: Suggests where the purchase is happening from the user's own markets, the GPS and (with consent) OpenStreetMap, but never records a market without a tap. Offline positions are queued and asked about later.
- **Honest Price Comparison Between Markets**: Prices are normalized per kg/L/unit, deflated by the most specific IPCA subitem (IBGE public API) and compared with a CPD model built for one purchase a month. Results say "cheaper", "equivalent" or "inconclusive" with uncertainty. Only markets within a configurable comparison radius (15 km by default) are recommended; farther ones appear under "Other places", while the model still learns from all of them. Promotions, typing mistakes and shrinkflation are flagged, and "note a price without buying" links markets together.
- **Cycle Retention Policy**: Retains the active cycle and 6 previous cycles (up to 7 cycles total) while keeping product catalog prices intact indefinitely.
- **Two-Sheet Excel Export**: Generates `.xlsx` workbooks with localized monetary values, a Currency column, category subtotals, and itemized details. Different currencies are never silently summed.
- **Locale and Currency**: Detects the device locale/currency on first run, supports manual override in Ajustes, and preserves each purchase's historical currency. Foreign-currency purchases saved offline are converted later with the exchange rate of the purchase date.
- **Idempotent Device-to-Device Sync**: JSON backup export and import with RFC4122 UUID duplicate detection and local cycle reassignment. Schema v4 also carries markets, shopping lists and the price history.
- **Test Database for Development**: Debug builds offer a switch in Settings that runs the app on a separate database filled with realistic sample data (markets in Porto Alegre and Goiânia, seven months of purchases, promotions and lists), leaving the user's data untouched. See [Sample Data](docs/import-export/sample-data.md).
- **Bilingual Interface (`pt-BR` / `en`) with Strict Domain Integrity**: Interface text translates seamlessly while user-created content (product names, category names, notes) is strictly preserved and never auto-translated.
- **Accessible Interface Scale**: Settings offers 100%, 115%, and 130% interface scales, persisted locally and applied consistently to screens, dialogs, and navigation.
- **In-App Updates with Semantic Versions**: Settings → Updates checks the latest GitHub Release, shows what's new, downloads the APK with progress, verifies its SHA-256 and opens Android's installer. All data is kept. An optional daily check announces each new version once. Versions (`MAJOR.MINOR.PATCH`) are computed from the commit types, so a fix and a new feature are told apart.

---

## 3. Technology Stack & Engineering Standards

- **Framework**: React Native
- **Language**: TypeScript in Strict Mode (`strict: true`, `noImplicitAny: true`, `strictNullChecks: true`)
- **Architecture**: Feature-Based Clean Architecture & SOLID Principles
- **State Management**: Zustand (reactive presentation stores)
- **Persistence**: Relational SQLite architecture with ACID transactions and versioned migrations; AsyncStorage for presentation preferences such as interface scale, language, and currency
- **Spreadsheet**: SheetJS (`xlsx`) for offline multi-sheet Excel generation
- **Internationalization**: `i18next` + `react-i18next`
- **Testing**: Jest, `ts-jest`, and React Native Testing Library

---

## 4. Architecture & Module Structure

```text
src/
├── app/                  # Application bootstrap, navigation, i18n, providers
├── core/                 # Pure domain entities, date, money math, uuid, errors, pricing model
├── infrastructure/       # SQLite drivers, repositories, backup, spreadsheet, exchange, IBGE, Overpass
├── modules/
│   ├── wallet/           # Wallet budget, billing cycle turnover, dashboard
│   ├── cycles/           # Billing cycle boundary logic and retention policy
│   ├── products/         # Product catalog and price history tracking
│   ├── categories/       # Category management and localized defaults
│   ├── purchases/        # Shopping trip checklist, persistent cart and atomic finalization
│   ├── shoppingLists/    # Optional shopping lists, recommendations and list totals per market
│   ├── markets/          # Market suggestion, price records, IPCA deflator and price comparison
│   ├── history/          # Cycle aggregation hierarchy and Excel reports
│   ├── importExport/     # JSON backup export and merge importer
│   ├── settings/         # Language switching and user configurations
│   └── updates/          # Update check, APK download and install from GitHub Releases
└── shared/               # Reusable UI components, design tokens, formatters
```

---

## 5. Domain Model & Exact Cent Arithmetic

To prevent floating-point binary inaccuracies, all monetary calculations strictly use integer cents:
```ts
type MoneyInCents = number; // e.g. R$ 24,90 is stored as 2490
```
- Item total: `multiplyMoney(unitPriceInCents, quantity)` with deterministic rounding.
- Purchase total: `calculatePurchaseTotal(items)`.
- Cycle remaining budget: `subtractMoney(cycleBudgetInCents, cycleTotalInCents)`.

---

## 6. Architecture Decision Records (ADRs)

| ADR                                                 | Title                                          |
|:----------------------------------------------------|:-----------------------------------------------|
| [ADR 001](docs/adr/001-react-native-typescript.md)  | React Native with Strict TypeScript            |
| [ADR 002](docs/adr/002-local-database.md)           | Local Offline Database Architecture            |
| [ADR 003](docs/adr/003-state-management.md)         | Reactive State Management with Zustand         |
| [ADR 004](docs/adr/004-module-architecture.md)      | Feature-Based Clean Architecture               |
| [ADR 005](docs/adr/005-money-representation.md)     | Monetary Representation as Integer Cents       |
| [ADR 006](docs/adr/006-purchase-uuid.md)            | Purchase Identification via RFC4122 UUID v4    |
| [ADR 007](docs/adr/007-cycle-resolution.md)         | Automated Billing Cycle Resolution & Clamping  |
| [ADR 008](docs/adr/008-cycle-start-day-change.md)   | Prospective Cycle Start Day Application        |
| [ADR 009](docs/adr/009-cycle-retention.md)          | Billing Cycle Retention Policy                 |
| [ADR 010](docs/adr/010-backup-format.md)            | JSON Backup Specification & Versioning         |
| [ADR 011](docs/adr/011-import-merge-strategy.md)    | Idempotent Backup Import & Merge Strategy      |
| [ADR 012](docs/adr/012-i18n-strategy.md)            | Internationalization & User Domain Integrity   |
| [ADR 013](docs/adr/013-navigation.md)               | Strongly-Typed React Navigation                |
| [ADR 014](docs/adr/014-testing-strategy.md)         | Testing Strategy & Test-Driven Development     |
| [ADR 015](docs/adr/015-xlsx-export.md)              | Two-Sheet Billing Cycle Excel Workbook Export  |
| [ADR 016](docs/adr/016-locale-currency-strategy.md) | Locale and Currency Strategy                   |
| [ADR 017](docs/adr/017-multi-currency-exchange-rate-strategy.md) | Multi-Currency Exchange-Rate Strategy |
| [ADR 018](docs/adr/018-purchase-planning-and-section-precedence.md) | Purchase Planning and Section Precedence |
| [ADR 019](docs/adr/019-stable-cycle-identity-and-explicit-updates.md) | Stable Cycle Identity and Explicit Updates |
| [ADR 020](docs/adr/020-keyboard-aware-modal-and-selector-flow.md) | Keyboard-Aware Modal and Selector Flow |
| [ADR 021](docs/adr/021-responsive-product-presentation-and-overflow.md) | Responsive Product Presentation and Overflow |
| [ADR 022](docs/adr/022-pending-exchange-reconversion.md) | Pending Exchange Reconversion |
| [ADR 023](docs/adr/023-shopping-lists-markets-and-price-model.md) | Shopping Lists, Markets and the Price Comparison Model |
| [ADR 024](docs/adr/024-semantic-versioning-and-in-app-updates.md) | Semantic Versioning from Commits and In-App Updates |

---

## 7. Development Setup & Verification

```bash
# 1. Install dependencies
npm install --legacy-peer-deps

# 2. Run TypeScript strict typecheck
npm run typecheck

# 3. Run automated unit, integration, and component tests
npm test

# 4. Run test coverage
npm run test:coverage

# 5. Start Metro bundler
npm start
```

---

## 8. Android Build & APK Generation

```bash
# Run on connected Android device/emulator
npx react-native run-android

# Generate standalone Release APK
cd android && ./gradlew assembleRelease
# Output: android/app/build/outputs/apk/release/app-release.apk
```

### How to publish a release

Releases are published by CI, never by hand:

1. Merge to `master` using Conventional Commits. `feat!:` or a `BREAKING CHANGE:` footer bumps the major version, `feat:` the minor and `fix:`/`perf:` the patch. Other types (`docs:`, `refactor:`, `test:`, `ci:`, `build:`, `chore:`) build an artifact but publish nothing.
2. The **Android APK** workflow tests, computes `vX.Y.Z` (`scripts/release/nextVersion.js`), builds the signed APK with `versionName X.Y.Z` and `versionCode MAJOR×1000000 + MINOR×1000 + PATCH`, and publishes the GitHub Release `vX.Y.Z` with `yur-market-vX.Y.Z.apk`.
3. Installed apps offer it in **Settings → Updates**.

To force a bump, run the workflow manually on `master` and pick `patch`, `minor` or `major`. To preview the next version locally, run `git fetch --tags` and then `node scripts/release/nextVersion.js`. See [Android Release Updates](docs/development/android-updates.md#release-process).

---

## 9. Complete Documentation Index

- [Architecture Overview](docs/architecture/overview.md)
- [Dependency Rules](docs/architecture/dependency-rules.md)
- [Module Architecture](docs/architecture/module-architecture.md)
- [Reactive Data Flow](docs/architecture/reactive-data-flow.md)
- [Architecture Diagrams](docs/architecture/diagrams.md)
- [Database Schema & Indexes](docs/database/schema.md)
- [Database Relationships](docs/database/relationships.md)
- [Database Migrations](docs/database/migrations.md)
- [Backup & Merge Specification](docs/import-export/backup-format.md)
- [Sample Data for Manual Testing](docs/import-export/sample-data.md)
- [Testing Guide](docs/testing/strategy.md)
- [Development Setup](docs/development/setup.md)
- [Android Build Guide](docs/development/build.md)
- [Android / ADB Troubleshooting](docs/development/android-adb-troubleshooting.md)
- [Android Release Updates](docs/development/android-updates.md)

### Feature Modules

- [Wallet](docs/modules/wallet.md)
- [Cycles](docs/modules/cycles.md)
- [Products](docs/modules/products.md)
- [Categories](docs/modules/categories.md)
- [Purchases](docs/modules/purchases.md)
- [History](docs/modules/history.md)
- [Import / Export](docs/modules/import-export.md)
- [Settings & Internationalization](docs/modules/settings.md)
- [Exchange Rates & Currency Conversion](docs/modules/exchange.md)
- [Shopping Lists](docs/modules/shopping-lists.md)
- [Markets & Price Comparison](docs/modules/markets.md)
- [In-App Updates](docs/modules/updates.md)
