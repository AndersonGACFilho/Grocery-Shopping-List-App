# Android updates without data loss

Yur Market stores application data in the app-private SQLite file
`yur_market.db`. Android retains app-private files when a new APK is installed
over an existing Yur Market installation with the same `applicationId`
(`com.yurmarket`). Do not uninstall the app before updating.

## Release identity and versioning

- `applicationId` and Android namespace are permanent: `com.yurmarket`.
- `versionName` follows [Semantic Versioning](https://semver.org) and is
  computed by CI from the Conventional Commits since the last release
  (`feat!:`/`BREAKING CHANGE` → major, `feat:` → minor, `fix:`/`perf:` →
  patch). See [ADR 024](../adr/024-semantic-versioning-and-in-app-updates.md).
- `versionCode = MAJOR × 1,000,000 + MINOR × 1,000 + PATCH`, so every release
  has a larger code than the one before and than the legacy builds
  (`versionCode` 2, `versionName` 1.1.0). Minor and patch must stay below 1,000.
- Both are injected at build time with `-PappVersionName` and
  `-PappVersionCode`. Without them (local builds) `android/app/build.gradle`
  uses `1.1.0` and `2`. A local build therefore cannot be installed over a newer
  release; uninstalling would erase the data, so pass both properties instead.

## Release process

1. Merge to `master` with Conventional Commit messages. The commit types decide
   the next version; only `docs:`, `refactor:`, `test:`, `ci:`, `build:` or
   `chore:` commits publish nothing.
2. The **Android APK** workflow runs lint and tests, computes the version with
   `scripts/release/nextVersion.js`, stamps it into `package.json` and the APK,
   and builds the signed release.
3. If a release is due, it creates the tag and GitHub Release `vX.Y.Z` with the
   asset `yur-market-vX.Y.Z.apk` and generated notes, marked as latest.
4. Installed apps find it in **Settings → Updates** (or through the daily
   check) and install it over the current version. See
   [In-App Updates](../modules/updates.md).

To publish without a qualifying commit, or to force a larger bump, run the
workflow manually on `master` (**Actions → Android APK → Run workflow**) and
choose `patch`, `minor` or `major`. To preview the next version locally:

```bash
git fetch --tags
node scripts/release/nextVersion.js
```

## Screen orientation

The Android launcher activity uses a **600dp smallest-width** policy. Phones
below 600dp stay in portrait. Tablets and the inner display of large foldables
(including Galaxy Fold when open) keep the system's orientation choice, so they
can use landscape. `600dp` is Android's lower bound for the medium width size
class; it is intentionally based on density-independent available size rather
than raw pixels.

The root React Native navigation container is wrapped in `SafeAreaView` for the
left and right edges, so devices with side cutouts or curved display areas keep
their content, navigation, and controls outside the unsafe area in landscape.
Those safe-area borders are white. The Android launch window also uses white,
so the same finish is visible while the React Native loading view initializes.

## Permanent release signing key

Every distributable APK must use the same release key. The private keystore is
never committed. Local configuration lives in the ignored file
`android/keystore.properties` and the keystore is also ignored.

```properties
storeFile=release.keystore
storePassword=***
keyAlias=***
keyPassword=***
```

GitHub Actions reconstructs `android/release.keystore` only from these secrets:

- `RELEASE_KEYSTORE_BASE64` — Base64 encoding of the permanent keystore;
- `RELEASE_STORE_PASSWORD`;
- `RELEASE_KEY_ALIAS`;
- `RELEASE_KEY_PASSWORD`.

The release build fails when any signing value is missing. It never creates a
replacement key and never falls back to debug signing.

To prepare the keystore secret without exposing it in a shell history:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes('android/release.keystore'))
```

Store the resulting value only in the GitHub secret, not in a repository file.

## SQLite migration policy

`schema_migrations` records every successful migration. All pending migrations
run sequentially, one transaction per migration; a failed migration is rolled
back and the database is not reset or deleted.

Current schema version: **7**.

1. `001_initial_schema` — wallets, cycles, categories, products, purchases and items.
2. `002_purchase_currency` — adds `purchases.currency_code`, defaulting legacy records to BRL.
3. `003_product_price_currency` — adds the product price currency.
4. `004_wallet_cycle_currency` — adds currency snapshots to wallets and cycles.
5. `005_purchase_exchange_snapshots` — adds immutable conversion fields and the exchange-rate cache.
6. `006_planned_purchase_items` — adds explicit planned purchase items.
7. `007_shopping_lists_markets_prices` — adds markets, price records, shopping lists, the persistent cart, the IPCA cache and the market lookup queue, and backfills price records from existing items.

See [Database Migrations](../database/migrations.md) for details.

All migrations are additive. No production path drops a table, deletes the
database, or recreates user data. `MoneyInCents` fields remain integer cents.
The JSON backup feature remains available as an additional precaution, but an
ordinary APK update does not require exporting or importing data.

## One-time recovery from legacy memory-only builds

Builds released before version `1.1.0` created an in-memory driver at startup;
they did not persist data to SQLite. No APK can recover state that was only in
the old process memory after Android stops that process. If a legacy build is
still open and has important data, export its JSON backup **before** installing
Yur Market, then import it once in the new app.

## Migration from the former Shopping List package

The former package identifier was `com.shoppinglistapp`. Android treats
`com.yurmarket` as a distinct application, so it cannot access the former
package's private SQLite database directly. Before installing Yur Market for
the first time, use the old app's **Export products & history** action. Then
install Yur Market and use **Import products & history**. The JSON includes
the product catalog, categories, every purchase item, and therefore each
product's complete price history.

## Device verification procedure

1. Install the prior APK and create products, categories, a wallet budget and
   purchases.
2. Build the newer APK with the same permanent signing key.
3. Install it without uninstalling:

   ```powershell
   adb install -r android/app/build/outputs/apk/release/app-release.apk
   ```

4. Open Yur Market and verify the same products, categories, cycles, purchase
   history, monetary values, language, currency and interface scale are still
   present.

If `adb install -r` reports a signature mismatch, stop: the APK was not built
with the same release key and must not be distributed as an update.

## In-app update verification

The installer path runs only on a device:

1. Install a release older than the latest one and add some data.
2. Open **Settings → Updates** and tap **Check for updates**. The newer version
   and its notes appear.
3. Tap **Download and install**. The first time, Android asks to allow
   installing from Yur Market: allow it, come back and tap again.
4. Watch the progress, confirm in Android's installer and reopen the app. The
   new version is shown and all data is still there.
5. Repeat in airplane mode: the check explains there is no connection.
6. Cancel the Android installer once: **Download and install** works again
   without downloading the file a second time.
