# Module: Markets & Price Comparison

## 1. Purpose & Responsibilities

Answers "where did I buy this, and where is it cheaper?" for someone who shops about once a month.

- Keeps the user's **markets** (supermarkets, mini markets, fairs…) and learns where they are.
- Suggests the market of the purchase in progress from the user's history, the GPS and OpenStreetMap, and **always asks for confirmation**.
- Records every observed price as a **price record** normalized per kg, L or unit.
- Fits a **price model** (deflated CPD) to compare markets and to estimate today's price of a product at each market.
- Flags **typing mistakes, promotions and shrinkflation** while the user types prices.
- Maps products and categories to the **IPCA** classification used as deflator.

Decision record: [ADR 023](../adr/023-shopping-lists-markets-and-price-model.md).

## 2. Non-Responsibilities

- Does not finalize purchases. `FinalizePurchaseUseCase` (purchases) writes the market, list and price records in its transaction and calls `AfterPurchaseFinalizedUseCase` afterwards.
- Does not own shopping lists (see [Shopping Lists](shopping-lists.md)). It only prices them (`CompareListAcrossMarketsUseCase` uses this module's model).
- Never converts currencies. One model is fitted **per currency**, and prices in different currencies are never mixed.
- Never assigns a market without a user tap.

## 3. Domain Concepts

| Concept | Where | Notes |
|---|---|---|
| `Market` | `core/domain/entities.ts` | `latitude`/`longitude` are the median of confirmed purchase positions; `osmId` (e.g. `node/123`) avoids duplicating an OpenStreetMap shop. |
| `MarketCorrection` | entities | Position + rejected market; penalizes that market near that point. |
| `PriceRecord` | entities | `source` `purchase` or `shelf_check`; `promotionFlag` null (unknown) / true / false; `priceCondition` `loyalty` / `multibuy` / `wholesale`. A purchase item's record reuses the item id. |
| `MeasureUnit`, `PackageUnit` | entities | Product sold by `un`, `kg` or `l`; optional package content in `g`, `kg`, `ml`, `l`. |
| Variance class | `core/pricing/PriceSeries.ts` | **variable** = sold by weight/volume without a package (produce, meat, deli); **packaged** = everything else. |
| `MarketLookup` | entities | Queued position waiting for OpenStreetMap candidates. |

### 3.1 Unit price normalization (`core/domain/UnitPrice.ts`)

- Products sold by kg or L are already per kg/L. Products sold by unit with a package content are converted to per kg or per L (g→kg, ml→L). Without a package, prices are per unit.
- Integer minor units with the same half-up rounding as `core/money`.
- Two package sizes are comparable per kg/L only when one is at most **2×** the other (`COMPARABLE_PACKAGE_RATIO`).
- **Shrinkflation**: the same product with a smaller package and a shelf price within **±5%** shows "possible shrinkflation".

## 4. Market identification

### 4.1 Candidates

1. **Own markets**, including those created by hand ("Mini market downstairs"), with their learned positions.
2. **OpenStreetMap shops** (only with consent): any named shop within the user's radius (100/150/300 m) plus GPS accuracy plus the privacy margin. Grocery kinds (supermarket, convenience, greengrocer, butcher, bakery, deli, wholesale, farm, kiosk, beverages, marketplace…) come first. At most 20 candidates are kept.
3. **Frequent and recent markets**, even far away, because a purchase may be registered later.

### 4.2 Ranking (`core/domain/MarketRanker.ts`)

```
score(m) ∝ P(position | m) · P(m)
P(position | m) = exp(−d² / 2σ²),  σ = √(accuracy² + 30²) m
P(m)            = recency-weighted visits (half-life 180 days) + Laplace pseudo-count
```

| Parameter | Value |
|---|---|
| Base spread `baseSigmaMeters` | 30 m |
| Ignore GPS fixes worse than | 500 m |
| One-tap threshold | 70% of the normalized probability |
| Likelihood of a market without position | 0.05 |
| Pseudo-counts: own market / OSM shop / unlisted place | 1 / 0.25 / 0.5 |
| Correction radius and factor | 75 m, ×0.3 |
| OSM shop considered a duplicate of an own market (same name) | within 75 m |

An "unlisted place" alternative keeps probabilities honest when the user is somewhere not in any list.

### 4.3 When to suggest and when to list

- **One-tap suggestion** ("Are you at Mini market?") only when all of these hold:
  - the top candidate holds ≥ 70%;
  - the purchase is live (purchase date is today and the position was read during the session);
  - the user is not at **Home**: within 60 m + GPS accuracy of the optional Home point set in Settings.
- **Otherwise an ordered sheet without pre-selection**: nearby own markets, OSM shops, frequent markets, then "register a new market here" and "no market".
- **Past purchase date**: the GPS is ignored and the sheet starts with recent and frequent markets.
- The location is read **only** while the Purchase screen is focused, the cart has items, no market was chosen yet and permission is granted. It is read again every 60 s while accuracy is worse than 30 m, and a better reading replaces the previous one. Building a list or editing a draft never reads it.
- **Nothing is recorded without a tap.** When the user finalizes without a market, the sheet appears once.
- **Learning**:
  - each confirmation updates the market's median position and visit count;
  - picking another market than the one-tap suggestion stores a correction (`RejectMarketSuggestionUseCase`).

### 4.4 Privacy and consent

- The permission explainer appears before the Android prompt, at most once per app run.
- The same screen asks for the OpenStreetMap consent, which can be changed in Settings.
- The position sent to Overpass is rounded to a ~50 m grid. The request uses a generic `YurMarket/<version>` User-Agent.
- Denied permission means manual choice only.

### 4.4.1 Reading the position (`infrastructure/location/DeviceLocationProvider.ts`)

- The provider is configured with `locationProvider: 'playServices'`: the fused provider combines Wi-Fi, cell towers and GPS and finds a position indoors. `'auto'` would keep the library's plain Android manager, whose precise mode is **GPS only** and gets no fix indoors in time. Without Google Play Services the library keeps the Android manager.
- A reading **watches** the device location until the first position or the timeout (15 s by default), then stops watching. For the first 60% of the timeout it asks for a precise position; after that it also accepts a network position (Wi-Fi or cell towers, tens of metres). A position up to 60 s old is accepted.
- It does not use the library's one-shot `getCurrentPosition`, which fails on the first transient "location not available" notice and, with Play Services, ignores the timeout.
- How a reading ends (`classifyGeolocationError`):
  - **permission** — the permission was denied: fails at once;
  - **disabled** — the device Location is switched off (either manager's message): fails at once;
  - **timeout** — no position in time;
  - a transient "not available" notice is ignored while waiting.
- **"Mark current position as Home"** shows one message per cause: allow the permission (with an "Open settings" action), turn on the Location, or try near a window / with Wi-Fi on. A reading coarser than ±150 m (`HOME_MAX_ACCURACY_METERS`) is not kept as Home. During a purchase a failed reading stays silent and the market is chosen from the list.

### 4.5 Offline lookup queue (`ProcessMarketLookupQueueUseCase`)

- **Queueing.** When the OSM search fails because there is no connection, the session position is queued (`market_lookup_queue`). The sheet then shows own and frequent markets.
- **When it runs:** on app start, on entering the Purchase tab, after finalizing a purchase, and every 5 minutes while the app is open. One lookup runs at a time, with exponential backoff (5 min doubling up to 6 h).
- **It only acts on purchases still without a market.** When candidates arrive, a card asks "Your purchase of 03/12 was at: [A] [B] [Other] [I don't know]". The answer fills `market_id` on the purchase **and** on its price records, then invalidates the model.
- **Expiry.** After 14 days, or when the user dismisses it, the card asks manually. Lookups of purchases that were never finalized are dropped after 24 h.
- A market picked by hand is never replaced.

## 5. Price comparison method

The pipeline lives in `core/pricing/` and is pure: no React, no SQLite. `PriceModelService` caches one fitted model per currency and is invalidated when prices, mappings, IPCA data or the IPCA region change. Each step's parameters are in `pricingConfig.ts`.

### 5.1 Observations (`PriceSeries.ts`)

- **Inputs:** only regular prices enter the model. Promotions (flagged or confirmed) and conditional prices stay out.
- **One observation per (month, market, product):** `y = ln(normalized price)`, with the geometric mean when there are several.
- **Window and weights:** 24 months, with recency weight `w = 0.5^(age / 6 months)`.
- Shelf checks ("note a price without buying") count exactly like purchase prices.

### 5.2 Hierarchical IPCA deflator (`Deflator.ts`)

Each month's log price is moved to the current month with the **most specific** official series available for the product:

1. the product's IPCA node (usually a subitem, e.g. "Tomate");
2. the node of its category (e.g. "Artigos de limpeza");
3. "Alimentação no domicílio";
4. a default rate of 0.4%/month when no IPCA was ever downloaded.

Region: national by default. A metropolitan region can be chosen in Settings, and a node missing in the region falls back to the national series of the same node.

**Months not yet published:**
- the IPCA-15 of the same chain;
- otherwise a 3-month average of the **aggregate**. A seasonal subitem is never projected.

**Deflator error ω** (percentage points per month) enters every comparison:

| Source | ω |
|---|---|
| Subitem | 0.3 |
| Item / subgroup / category node | 0.4 |
| Aggregate, packaged product | 0.4 |
| Aggregate, variable product | 1.2 |
| IPCA-15 month | +0.3 |
| Projected month (packaged / variable) | 0.9 / 1.5 |
| Offline default | 0.9 |

**Data source.** IBGE aggregates API v3, public and without a key:
- table 7060 (IPCA, monthly variation), with classification and categories read from `/metadados`;
- table 7062 (IPCA-15).

No IPCA code is hard-coded: the tree is rebuilt from the metadata, so a basket revision is picked up. Only the nodes in use are downloaded, with 24 months of history. A refresh runs:
- once a month after day 10;
- when a newly mapped node has no data;
- when the region changes;
- on manual retry.

Failures leave the cache untouched.

**Product → node mapping** (`IpcaMatcher.ts`):
- Product names are matched against subitem names without accents, hyphens or simple plurals. The head noun must match: "Tomate italiano" → "Tomate", but "Molho de tomate" is not "Tomate".
- Suggestions apply only after confirmation, in the product form or in the batch review screen.
- Categories can be mapped to a node of any level.

### 5.3 Personal drift κ (`PersonalInflation.ts`)

How far the user's basket drifts from the official deflator, estimated on same product × same market pairs of deflated prices (repeat sales):

```
κ̂  = Σ Δ·z / Σ Δ²          (Huber IRLS, c = 1.345, 5 rounds)
κ* = κ̂ · V₀ / (V₀ + SE²)   (shrunk toward 0)
```

- Δ is the gap in months, z the deflated log change. Long gaps weigh more than noisy one-month pairs.
- `V₀ = (0.15 p.p.)²` with IPCA and `(0.3 p.p.)²` offline. The transition is continuous, with no "minimum pairs" threshold.
- Prices are deflated again with κ* before the CPD fit. No free month effect or per-category rate is estimated from the user's data.

### 5.4 CPD model (`CpdModel.ts`)

```
ỹ(p, m, t) = y − D_t − κ*·t = γ_p + π_m + u_pm + ε
```

- **Cells:** observations are reduced to product × market cells with a Huber mean.
- **Noise σ:** pooled within cells per variance class.
  - prior 0.05 for packaged and 0.08 for variable products, with 5 pseudo degrees of freedom;
  - floor 0.04 for packaged and 0.06 for variable products.
- **Fit:** `γ` and `π` come from weighted alternating means (the CPD normal equations), with Huber IRLS (`c = 1.345`, 4 rounds).
  - Weights are spend importance (bounded to [0.25, 4]) × recency ÷ cell variance.
  - A weak prior on `π` (sd 8%) only matters with very little data.
- **Connectivity:** a union-find on the market–product graph. Products seen in a single market carry no information about levels. A market is comparable only in the same component and with at least **5 linking products**; otherwise it is "not comparable yet".
- **Uncertainty:** a sandwich covariance `Cov(π̂) = φ · B⁻¹ M B⁻¹`.
  - `B` is the weighted market Laplacian plus the prior precision.
  - `M` is the variance of the profiled score.
  - `φ ≥ 1` is the dispersion.
  - The sandwich is needed because the weights are not inverse variances.
- **Item × market effects** are shrunk with the BLUP `û = n / (n + k) · r`:
  - `k = σ²/τ² = 2` with IPCA, 3 offline;
  - re-estimated by moments, within [1, 10], once there are ≥ 24 multi-market cells and ≥ 3 markets.
- **Prediction:** `p̂ = exp(D_today + γ_p + π_m + û_pm)` per normalized unit. A cell never observed gets `û = 0` and the label "estimated".

### 5.5 Comparisons (`StoreComparison.ts`)

For markets A and B: `Δ = π_A − π_B`. The SE includes the model covariance and the deflator error between the mean visit months, `ω² · |t̄_A − t̄_B|`.

| Verdict | Rule (90% interval, z = 1.645) |
|---|---|
| Cheaper / more expensive | interval excludes 0 **and** \|Δ\| ≥ 1% |
| Equivalent | whole interval within ±2% |
| Inconclusive | anything else |

**List totals per market:** Σ quantity × prediction (a Laspeyres comparison on the user's basket).
- The interval comes from a bootstrap over the items (200 resamples, fixed seed).
- The share of the total that is estimated is shown, with a warning above 50%.

**Honest message:** with about a year of monthly purchases, only differences of ~5–10% are detectable. Differences of 2–3% show as "equivalent" or "inconclusive".

**Only nearby markets are recommended** (see 5.9). The model and every prediction use all markets; only the choice of "best" and "cheapest" is restricted to the comparison area.

### 5.6 Typing checks (`EntryValidator.ts`)

Deterministic checks against the reference (the model's expected price, or the last price). Nothing is discarded: the user only confirms.

| Ratio new / reference | Message |
|---|---|
| 8–12× or 1/12–1/8 | "Decimal comma in the right place?" |
| 500–2000× or inverse, per kg/L | "Right unit?" |
| ≥ 2.5× or ≤ 0.4× (not a promotion) | "Very different from usual, check before finishing" |

### 5.7 Promotions (`PromotionDetector.ts`)

- **Out-of-sample reference:** each new price is compared with the model fitted without it.
- **Within-trip centering:** the log relatives (price / reference) of the items of one trip are centered on the trip's median. This absorbs deflator error and that month's store level, so a wrong inflation estimate does not turn every item into a false promotion.
- **Robust scale:**
  - `M = residual / σ*`, where σ* is the MAD × 1.4826 per variance class;
  - the class scale is shrunk toward the global one, `σ*² = (n·σ²_class + 15·σ²_global) / (n + 15)`;
  - floors of 0.05 for packaged and 0.10 for variable products.
- **One-sided test:**
  - "Probable promotion": `M ≤ −2.5` **and** at least 10% below the reference;
  - "Below normal" (informative only): `−2.5 < M ≤ −1.5`;
  - "Above normal": `M ≥ 3.5`.
  - A symmetric `|M| > 3.5` rule would miss common 10–20% promotions.
- **Fallback:** with fewer than 20 residuals, a probable promotion means 15% below the last regular price.
- **V-shaped confirmation on the next visit:**
  - back within 3% of the reference → promotion confirmed;
  - still within 3% of the low price → new regular price;
  - no new observation for 4 months → stays "probable".
- **Manual answers:**
  - A manual flag always wins.
  - For a probable promotion the app asks once, "Was it on sale?".
  - After 10 answers, the thresholds (M × minimum drop) are recalibrated by best F1 on the answers.
- **Kept apart:** conditional prices (loyalty, multibuy, wholesale) are stored but never become a reference. Promotions never enter market levels, rankings or list totals. They appear separately: "Seen for R$ X on sale · Market B · 12/03".

### 5.8 Anchor items (`AnchorItems.ts`)

Buying at each store what is cheap there makes every store look cheap (selection bias). During a purchase, "Note a price without buying" offers up to 8 of the user's most bought products without a price at that market this month, packaged ones first. They become `shelf_check` records that link markets together. The Markets screen suggests this when a market is "not comparable yet".

### 5.9 Comparison area: recommend only nearby markets (`core/domain/MarketProximity.ts`)

A market 40 km away can be cheaper, but it is not a useful recommendation for the weekly trip. So recommendations are limited to the markets around the user (in practice, the same city), using **distance, not city names**: there is no city data offline, and a city border says little about how far a trip is.

**The fit is never restricted.** The CPD model, the deflator and κ always use **every market of the currency**. A distant market linked to the nearby ones by shared products still improves the estimates of their levels (more connections, smaller standard errors), and a nearby market may only be comparable *through* a distant one. Restricting the data would throw that information away. The area is applied **after** the model, in the use cases, so changing it never refits anything.

**Reference point**, in this order (`chooseReferencePoint`):

1. the position of the purchase in progress, if it was read less than 3 hours ago;
2. Home, if set;
3. the coordinate-wise median of the positions of the purchases of the last 6 months;
4. none: nothing is filtered and every market is compared.

**Placement of each market** (`placeMarket`):

- within `radius` of the reference point → **nearby**;
- **without coordinates** → nearby (it was most likely registered locally, by hand);
- farther than `radius` → **other places**, with its distance;
- radius "No limit" → every market is nearby (distances are still shown).

**What the area filters** (display and recommendation only):

| Where | Nearby markets | Other places |
|---|---|---|
| Item line "Best: market Z ≈ R$ Y · +N markets" (purchase, list editor, product price history) | candidates for best | never best, not counted in +N |
| List totals per market (list editor) | compared, cheapest marked, "Start shopping at…" | separate "Other places" block with distance and total; no verdict, no start button |
| Markets screen | price level, "Cheapest", comparison with the cheapest nearby | "Other places" section, sorted by distance, no level |
| Market detail | "Best price" badges | a note explains it is outside the radius; no "Best price" badge |
| Product price history | sections per market | sections after an "Other places" header, with distance |

**Setting:** "Comparison radius" in the Markets and prices card: 5 / 15 / 30 km, "No limit", or a custom whole number from 1 to 200 km. The default is 15 km. Stored as `markets.comparisonRadiusKm` (`unlimited` or kilometers); a missing or invalid value reads as 15 km. It is separate from `markets.nearbyRadiusMeters`, which only recognizes the shop the user is in by GPS (4.2). Changing the radius or Home refreshes the comparison screens at once through `useComparisonAreaStore`, without refitting the model.

| Parameter | Value |
|---|---|
| Default radius | 15 km |
| Shortcuts | 5, 15, 30 km, No limit |
| Custom range | 1–200 km (whole numbers) |
| Session position considered recent | 3 hours |
| Purchase positions window | 6 months |

### 5.10 Evidence status of the parameters

- The **outlier rules** (fixed 2.5×/0.4× ratio, MAD × 1.4826 with a floor) were checked against their primary sources during the research.
- The CPD formulation, the IPCA deflator and κ follow the literature below, but could not be checked against primary sources from the development environment.
- Every parameter is therefore a documented default in `pricingConfig.ts`, meant to be calibrated with real data.

### 5.11 References

- Rao, D. S. P. (2004). *The Country-Product-Dummy method: a stochastic approach to the computation of purchasing power parities in the ICP.*
- Diewert, W. E. (2005). *Weighted country product dummy variable regressions and index number formulae.* Review of Income and Wealth.
- World Bank, *International Comparison Program (ICP)* methodology.
- von Auer, L. (2025). Work on spatial and multilateral price index methods.
- Kaplan, G., Menzio, G., Rudanko, L., Trachter, N. (2019). *Relative price dispersion: evidence and theory.* AEJ: Micro. About a third of store-product price variation is persistent.
- Efron, B., Morris, C. (1975). *Data analysis using Stein's estimator and its generalizations.* JASA.
- Case, K., Shiller, R. (1987). *Prices of single-family homes since 1970* (repeat-sales index).
- Iglewicz, B., Hoaglin, D. (1993). *How to detect and handle outliers*; NIST/SEMATECH e-Handbook (modified z-score).
- Leys, C. et al. (2013). *Detecting outliers: do not use standard deviation around the mean, use absolute deviation around the median.* JESP.
- Nakamura, E., Steinsson, J. (2008). *Five facts about prices.* QJE (sales filters).
- Eichenbaum, M., Jaimovich, N., Rebelo, S. (2011). *Reference prices, costs, and nominal rigidities.* AER.
- IBGE, *Sistema Nacional de Índices de Preços ao Consumidor* (IPCA / IPCA-15 methodology and SIDRA tables 7060 and 7062).

## 6. Public API & Use Cases

- **Markets:** `GetMarketsUseCase`, `CreateMarketUseCase`, `RenameMarketUseCase`, `DeleteMarketUseCase` (prices and purchases are kept, without market), `SuggestMarketsUseCase`, `ConfirmPurchaseMarketUseCase`, `RejectMarketSuggestionUseCase`, `LearnMarketLocation`.
- **Lookup queue:** `FindSessionPlacesUseCase`, `ProcessMarketLookupQueueUseCase`, `GetMarketQuestionsUseCase`, `AnswerMarketQuestionUseCase`, `DiscardSessionLookupUseCase`.
- **Prices:**
  - `GetComparisonAreaUseCase` (reference point and radius, see 5.9);
  - `GetProductPriceInsightsUseCase` (last here/anywhere, reference today, best nearby market, last promotion);
  - `GetMarketsOverviewUseCase` (nearby markets with their levels, then other places), `GetMarketPricesUseCase`, `GetProductMarketPriceHistoryUseCase`;
  - all of them take the comparison area and return "nearby" and "other places" apart; presentation never computes distances;
  - `CheckTripPricesUseCase` (typing and promotion signals for the cart), `GetAnchorItemsUseCase`.
- **Recording:** `RecordShelfPriceUseCase`, `AnswerPromotionQuestionUseCase`, `ResolveProbablePromotionsUseCase`, `AfterPurchaseFinalizedUseCase`.
- **IPCA:**
  - `RefreshInflationIndexUseCase`, `GetIpcaRegionsUseCase`;
  - `SuggestIpcaMappingsUseCase`, `IgnoreIpcaSuggestionUseCase`;
  - `GetIpcaNodesUseCase`, `SearchIpcaNodesUseCase`, `SuggestProductIpcaNodeUseCase`;
  - `SetProductIpcaCategoryUseCase`, `SetProductMeasureUseCase`, `SetCategoryIpcaCategoryUseCase`, `GetIpcaCoverageUseCase`.
- **Settings:** `GetMarketSettingsUseCase`, `UpdateMarketSettingsUseCase` (GPS recognition radius, comparison radius, OSM consent, Home, IPCA region).

Everything is composed in `createMarketServices()` (`src/app/bootstrap/createMarketServices.ts`) and exposed as `services.markets.*`.

## 7. Presentation

- **Purchase tab:**
  - market chip with the one-tap suggestion, and the market sheet;
  - location explainer;
  - per-item hints: last price here, reference today, best nearby market, promotion chip and question, typing warnings, shrinkflation;
  - "Note a price without buying";
  - the market question card for queued lookups.
- **Products tab:** a "Products | Markets" switch.
  - **Markets list:** which area is compared, then the nearby markets with price level and interval, distance, last visit and "not comparable yet" with the anchor-item hint; then "Other places" by distance.
  - **Market detail:** prices with search; "best price", "promotion" and "estimated" badges; a note when the market is outside the comparison radius.
  - **Product price history:** best nearby price, then the prices by market, with "Other places" last.
  - **Product form:** sold by, package content and IPCA node picker.
- **Settings, "Markets and prices" card:**
  - GPS recognition radius, comparison radius (5/15/30 km, No limit, custom 1–200 km), OSM consent, Home, location permission status;
  - IPCA status, region, refresh and review of suggestions (`IpcaMappingReviewScreen`).

## 8. Persistence

Tables from migration 007: `markets`, `market_corrections`, `price_records`, `inflation_index`, `ipca_categories`, `market_lookup_queue` and `app_settings`. See [schema](../database/schema.md).

- Price records are **not** removed by cycle retention.
- Deleting a purchase or a purchase item deletes its records.
- Backups carry markets and price records (schema v4), but not the IPCA cache, the lookup queue or the settings.

## 9. Testing

- **Unit, markets:** `tests/unit/markets/` (`UnitPrice`, `MarketRanker`, `MarketProximity`, `Places`, `Geo`, `PriceRecordFactory`). `MarketProximity` covers the order of the reference point, markets without coordinates, "No limit" and the radius setting.
- **Unit, pricing:** `tests/unit/pricing/` (`Deflator`, `IpcaTreeAndMatcher`, `CpdModel`, `EntryAndPromotion`). Covered cases:
  - the deflator chain and its fallbacks;
  - the IPCA matcher;
  - κ;
  - CPD recovering known levels from **one purchase a month alternating markets**;
  - connectivity, sandwich SE, BLUP and k by moments;
  - comparison verdicts and bootstrap;
  - typing checks, within-trip centering, the one-sided promotion test, the V filter and F1 recalibration.
- **Providers (with fixtures):** `tests/unit/inflation/IbgeInflationIndexProvider.test.ts`, `tests/unit/markets/OverpassPlacesProvider.test.ts`, `tests/unit/markets/DeviceLocationProvider.test.ts` (fused provider, first position, transient errors ignored, network fallback, Location off, permission denied, timeout, the watch always cleared).
- **Integration:** `tests/integration/ShoppingListAndMarketUseCases.test.ts`, `MarketLookupQueue.test.ts`, `FinalizePurchaseWithMarkets.test.ts`, `RefreshInflationIndex.test.ts`, `MarketRepositories.test.ts`. The comparison area case: a market 30 km away and 20% cheaper stays in the fit (cheapest level of all) but is never the best price, the cheapest market or a list total to start shopping at; with "No limit" it becomes the best without refitting.
