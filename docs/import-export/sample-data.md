# Sample Data for Manual Testing

`docs/samples/sample-backup-v4.json` is a schema v4 backup with realistic, fictional data. Load it with the test database of a debug build (below), or import it on a test device, to try shopping lists, markets, price comparison and the comparison radius without typing months of purchases by hand.

All values are in BRL, and every market name is fictional.

## What it contains

| Section | Content | What it exercises |
|---|---|---|
| Categories | 7 (Mercearia, Hortifrúti, Carnes, Laticínios, Limpeza, Higiene, Bebidas) | Category grouping |
| Products | 28, sold by package (`Arroz tipo 1 5 kg`, `Leite integral 1 L`), by weight (`Banana`, `Carne moída` in kg) and per unit; `Café torrado` comes in 500 g and 250 g | Unit price normalization (per kg, per L, per unit) and the 2× package range |
| Markets | 3 near Morro Santana (Porto Alegre): a neighbourhood store, a supermarket on Protásio Alves and a wholesale store on Bento Gonçalves; a street market without coordinates; a hypermarket in Gravataí (~18 km); 2 stores in Goiânia (~1,500 km) | Market levels, the default 15 km comparison radius and the "Elsewhere" group |
| Purchases | 14 between June and December 2026, mostly in Porto Alegre, plus a trip to Goiânia in September | History, cycles, the reference point taken from recent purchases |
| Price records | 3 promotions (coffee, beer, washing powder) and a loyalty price (milk) on purchase items; 14 shelf checks ("Record price without buying") in Gravataí and at the neighbourhood store | Promotions kept out of market levels, price conditions, anchor items |
| Shopping lists | "Compra do mês" (used 5 times), "Churrasco" (used once), "Limpeza" (draft) and "Compra do mês (dezembro)", a draft based on "Compra do mês" | List suggestions, "Use as base", list totals per market, unplanned items |

Prices follow a monthly inflation of about 0.4%, a price level per market (wholesale about 6% below the supermarket, the neighbourhood store about 4% above, Goiânia cheaper) and a small deterministic noise, larger for fresh produce. Every total is in whole cents.

## Test database (debug builds)

The quickest way to use the sample data: in a **debug build** (`./gradlew installDebug` or `npm run android`), the end of **Settings** has a **Test database (debug)** card.

- **Use the test database** switches the app to a separate SQLite file, `yur_market_test.db`, and restarts it. Your data stays in `yur_market.db` and is never touched; switching off goes back to it.
- On first use, the test database is filled with this sample backup through the regular import (`SeedSampleDataUseCase`). After that it is left alone, so what you change while testing stays until you reset it.
- **Reload the sample data** deletes the test database and loads the sample again on restart.
- Everything kept in the database follows the switch: wallet, cycles, market settings (Home, radius), cart and lists. Only device preferences in AsyncStorage (language, interface scale, the first-run setup flag) are shared.
- Release builds never show the card, always open `yur_market.db`, and do not ship the sample file: it is loaded behind `__DEV__`, which the release bundler removes.

The choice is stored by `src/app/debug/TestDatabaseChoice.ts` and applied at start-up by `AppServicesProvider`.

## Loading it on a phone

The app imports a backup by pasting its JSON in **Settings → Import products & history**.

1. Copy the file to the phone (USB debugging on):
   ```bash
   adb push docs/samples/sample-backup-v4.json /sdcard/Download/
   ```
2. Open the file in a text editor app on the phone, select all and copy.
3. In Yur Market, open **Settings → Import products & history**, paste the JSON, check the preview (14 purchases, 28 products, 7 markets, 4 lists) and confirm.

Importing is idempotent: importing the file again adds nothing, because purchases are matched by UUID and the other records by id. To start over, use **Clear all data** in Settings (categories are kept and matched by name) and import again.

### Testing the comparison radius

Without Home or a GPS position, the reference point is the median position of the last 6 months of purchases, which falls near Morro Santana. Expected result:

- **Markets** lists the Porto Alegre stores and the street market as nearby, with price levels (wholesale cheapest, neighbourhood store most expensive);
- Gravataí and both Goiânia stores appear under **Elsewhere**;
- with the radius set to **No limit**, every market becomes nearby.

To test with Home instead, mark Home in Settings while in (or near) Morro Santana.

## Regenerating it

The file is written by a deterministic script, so running it again gives the same file:

```bash
node scripts/sample-data/generateSampleBackup.js
```

Edit the tables at the top of `scripts/sample-data/generateSampleBackup.js` (products, markets, trips, shelf checks, lists) to change the data. `tests/integration/SampleBackup.test.ts` checks that the committed file matches the script, imports it through the real import use cases and checks the comparison area and the market levels.

Notes on the format (see [backup-format.md](backup-format.md)):

- purchase ids are UUID v4 derived from a fixed seed; the other ids start with `demo-`;
- a promotion is a `priceRecords` entry whose id is the purchase item id, which takes the place of the record the importer derives from the item;
- `cycleId` is ignored on import: cycles are created from each purchase date.
