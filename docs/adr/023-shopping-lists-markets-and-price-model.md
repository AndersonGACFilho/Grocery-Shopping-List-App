# ADR 023 — Shopping lists, markets and the price comparison model

## Status

Accepted

## Context

Users wanted three things the app did not offer:

1. **Reusable shopping lists**, without making a list mandatory. Buying without a list is the most common flow and must stay the default.
2. **Knowing where each purchase happened**, so that prices can be compared between markets, including small places that map services do not know (the mini market downstairs, a street fair).
3. **An honest price comparison** between markets for someone who shops **about once a month**. Each product × market pair has at most one price per month, usually from different months, so:
   - the market effect is confounded with the month (inflation);
   - per-pair means and standard deviations have one or two samples;
   - a constant inflation rate is wrong by several percentage points within months (June–November 2025: −2.69% realized against +2.4% projected);
   - promotions, typing mistakes and different package sizes distort raw prices.

The app is offline-first, has no backend and keeps money in integer minor units (ADR 005).

## Decision

### Shopping lists are optional and recommended

- With an empty cart, the Purchase tab recommends lists (3 recent + 3 most used), "repeat purchase" and frequent items. "Start without a list" stays first.
- Using a list copies its items into the existing plan (ADR 018), so the planning and section precedence rules are unchanged. Items added outside the list are marked `is_unplanned`.
- A list is a reusable template. Finalizing a purchase marks it `completed` and used (`times_used`, `last_used_at`), and its items stay, so it can be used again.

### The cart survives restarts

The cart (`cart_items`) and its context (`cart_session`: list, market, position, lookup) are written through on every change and restored on start. The purchase itself remains the only historical entity; there is no parallel "session" entity.

### Markets are identified by a ranking with confirmation, never automatically

- Candidates come from the user's own markets (with positions learned as the median of confirmed purchases), OpenStreetMap shops around the position (only with consent, position coarsened to ~50 m) and frequent markets.
- They are ranked with `P(market | position) ∝ P(position | market) · P(market)`: Gaussian distance likelihood widened by GPS accuracy, prior = recency-weighted visit frequency, plus an "unlisted place" alternative.
- A one-tap suggestion appears only for a live purchase (today, position read during the session), outside Home, when the top candidate holds ≥ 70% of the probability. Otherwise an ordered list is shown with nothing pre-selected.
- Nothing is recorded without a tap. Rejections are stored as corrections and penalize that market near that point.
- Without a connection, the position is queued (`market_lookup_queue`) and resolved later. The user confirms through a card, and the answer fills the market on the purchase and on its price records. After 14 days the card asks manually.

### Prices are compared with a CPD model on deflated log prices

Every observed price becomes a `price_record` (purchase or "note a price without buying") normalized per kg, L or unit. The comparison follows official spatial price comparison practice (Country-Product-Dummy, as in the World Bank ICP), adapted to sparse personal data:

1. **Deflate** each price to the current month with the most specific IPCA node available for the product (product → category → food at home → default rate). Data comes from the public IBGE aggregates API, and the node tree is built from its metadata.
2. **Personal drift κ**: repeat-sales on same product × same market pairs, weighted by the gap between them, shrunk toward 0.
3. **CPD fit** `ỹ = γ_product + π_market + u_product×market + ε`, weighted by spend and recency, with Huber IRLS, shrinkage of `u` (BLUP) and a weak prior on `π`. Only connected markets with ≥ 5 linking products are compared.
4. **Verdicts with uncertainty**: "cheaper" when the 90% interval excludes 0 and the difference is ≥ 1%; "equivalent" when the interval is within ±2%; otherwise "inconclusive". The deflator error between visit dates is part of the interval.
5. **Promotions and mistakes** are flagged, never discarded silently. Typing checks run on fixed ratios. Promotions use a one-sided robust test after within-trip centering, then a V-shaped confirmation on the next visit. Promotions and conditional prices never enter market levels.

All parameters live in `src/core/pricing/pricingConfig.ts`. The method, formulas and references are in [docs/modules/markets.md](../modules/markets.md).

### Only nearby markets are recommended; the model uses all of them

A cheaper market in another city is not a useful recommendation, so "best price", "cheapest", list totals with "Start shopping at…" and the market ranking consider only the markets within a **comparison radius** of a reference point. The reference point is the recent position of the purchase in progress, else Home, else the median position of the purchases of the last six months; without any of them nothing is filtered.

- The radius is set by the user: 5 / 15 / 30 km, no limit, or 1–200 km. The default is 15 km.
- The filter uses distance, not city names: no city data is available offline, and distance is what makes a trip worthwhile.
- A market without coordinates counts as nearby, because it was most likely registered locally.
- Markets outside the radius are listed under "Other places" with their distance and are never recommended.

The filter is applied **only to what is shown and recommended**. The CPD fit, the deflator and κ keep every market of the currency, because:

- distant markets linked by shared products tighten the estimates of the nearby ones;
- a nearby market may only be comparable through a distant one.

Filtering the data would make the estimates worse and would refit the model whenever the user moved. Applying the area after the fit keeps the model stable and makes a change of radius instant.

### Rejected alternatives

- **Mean and standard deviation per product × market**: one or two samples per pair, and the market is confounded with the month.
- **Tukey's median polish**: no standard errors, little robustness with one or two observations per row, and arbitrary numbers when markets are not connected.
- **A single constant inflation rate**: errors of ~5 p.p. in six months. Produce moves 20% in a month when the aggregate moves 0.5%.
- **Automatic market assignment by GPS**: the mini market downstairs is at the same place as home, so a purchase registered at home would be misattributed.
- **Searching only `shop=supermarket`**: misses convenience stores, greengrocers, butchers and fairs, and still cannot know unnamed places.
- **Fitting the model only on nearby markets**: fewer links between markets, wider intervals, and a refit at every change of position or radius.
- **Grouping markets by city name**: needs geocoding (online), and city borders do not reflect travel distance.

## Consequences

- Migration 007 adds ten tables and nullable columns. Existing purchase items are backfilled as price records with an unknown market.
- Backup schema v4 carries markets, lists and price records; v1–v3 still import, and their price history is derived from items (see [backup format](../import-export/backup-format.md)).
- Price records are **not** subject to cycle retention (ADR 009): price history outlives the 7 retained cycles.
- Location is read only while a purchase is in progress and the screen is focused, after an explanation and with permission. OpenStreetMap and IBGE are optional online sources. Everything else works offline.
- With about a year of monthly purchases, only differences of ~5–10% are detectable. Smaller ones show as "equivalent" or "inconclusive", and the UI says so.
- The model parameters come from the literature and are not yet calibrated on real user data. They are centralized so they can be tuned.

## Responsibilities

| Responsibility | Owner |
|---|---|
| List suggestions and frequent items | `core/domain/ListSuggestions.ts` |
| Unit price normalization and shrinkflation | `core/domain/UnitPrice.ts` |
| Market ranking | `core/domain/MarketRanker.ts` |
| Comparison area (reference point, nearby or other places) | `core/domain/MarketProximity.ts`, `GetComparisonAreaUseCase` |
| Price model pipeline | `core/pricing/*` (`PriceModel`, `Deflator`, `PersonalInflation`, `CpdModel`, `StoreComparison`, `PromotionDetector`, `EntryValidator`) |
| Cached model per currency | `PriceModelService` |
| Lists | `modules/shoppingLists/application/ShoppingListUseCases.ts` |
| Markets, lookups, IPCA mapping, insights | `modules/markets/application/*` |
| Persistent cart | `modules/purchases/application/CartUseCases.ts` |
| Online sources | `IbgeInflationIndexProvider`, `OverpassPlacesProvider` |
