#!/usr/bin/env node
'use strict';

/**
 * Writes docs/samples/sample-backup-v4.json: a deterministic schema v4 backup
 * with markets around Morro Santana (Porto Alegre) and in Goiânia, seven
 * months of purchases, shelf price checks, promotions and shopping lists.
 * Import it on a device through Settings → Import (paste the JSON).
 *
 * Usage: node scripts/sample-data/generateSampleBackup.js [output path]
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DEFAULT_OUTPUT = path.join(__dirname, '..', '..', 'docs', 'samples', 'sample-backup-v4.json');
const CREATED_AT = '2026-06-01T09:00:00-03:00';
const FIRST_MONTH = '2026-06';
/** Shelf prices rise about 0.4% a month, close to recent food-at-home inflation. */
const MONTHLY_INFLATION = 0.004;

const CATEGORIES = [
  ['pantry', 'Mercearia'],
  ['produce', 'Hortifrúti'],
  ['meat', 'Carnes'],
  ['dairy', 'Laticínios'],
  ['cleaning', 'Limpeza'],
  ['hygiene', 'Higiene'],
  ['drinks', 'Bebidas'],
];

/** [key, name, category, measureUnit, packageSize, packageUnit, June price in cents] */
const PRODUCTS = [
  ['rice', 'Arroz tipo 1 5 kg', 'pantry', 'un', 5, 'kg', 2490],
  ['beans', 'Feijão preto 1 kg', 'pantry', 'un', 1, 'kg', 799],
  ['coffee500', 'Café torrado 500 g', 'pantry', 'un', 500, 'g', 1890],
  ['coffee250', 'Café torrado 250 g', 'pantry', 'un', 250, 'g', 1050],
  ['sugar', 'Açúcar refinado 1 kg', 'pantry', 'un', 1, 'kg', 549],
  ['oil', 'Óleo de soja 900 ml', 'pantry', 'un', 900, 'ml', 799],
  ['pasta', 'Macarrão espaguete 500 g', 'pantry', 'un', 500, 'g', 459],
  ['banana', 'Banana', 'produce', 'kg', null, null, 699],
  ['tomato', 'Tomate', 'produce', 'kg', null, null, 899],
  ['potato', 'Batata', 'produce', 'kg', null, null, 549],
  ['onion', 'Cebola', 'produce', 'kg', null, null, 599],
  ['lettuce', 'Alface', 'produce', 'un', null, null, 350],
  ['groundBeef', 'Carne moída', 'meat', 'kg', null, null, 3990],
  ['chicken', 'Peito de frango', 'meat', 'kg', null, null, 2190],
  ['sausage', 'Linguiça', 'meat', 'kg', null, null, 2690],
  ['picanha', 'Picanha', 'meat', 'kg', null, null, 7990],
  ['milk', 'Leite integral 1 L', 'dairy', 'un', 1, 'l', 529],
  ['cheese', 'Queijo mussarela', 'dairy', 'kg', null, null, 4490],
  ['yogurt', 'Iogurte natural 170 g', 'dairy', 'un', 170, 'g', 299],
  ['butter', 'Manteiga 200 g', 'dairy', 'un', 200, 'g', 1290],
  ['detergent', 'Detergente 500 ml', 'cleaning', 'un', 500, 'ml', 249],
  ['soap', 'Sabão em pó 1,6 kg', 'cleaning', 'un', 1.6, 'kg', 2190],
  ['paperTowel', 'Papel toalha 2 rolos', 'cleaning', 'un', null, null, 699],
  ['toiletPaper', 'Papel higiênico 12 rolos', 'hygiene', 'un', null, null, 2290],
  ['toothpaste', 'Creme dental 90 g', 'hygiene', 'un', 90, 'g', 499],
  ['soda', 'Refrigerante 2 L', 'drinks', 'un', 2, 'l', 999],
  ['beer', 'Cerveja lata 350 ml', 'drinks', 'un', 350, 'ml', 399],
  ['water', 'Água mineral 1,5 L', 'drinks', 'un', 1.5, 'l', 249],
];

/**
 * Fictional stores. Morro Santana (east Porto Alegre) is home; Gravataí is
 * about 18 km away (just outside the default 15 km radius) and Goiânia about
 * 1,500 km away. The street market has no position: it counts as nearby.
 * [key, name, latitude, longitude, price level]
 */
const MARKETS = [
  ['morro', 'Mercado do Morro', -30.0548, -51.1301, 1.04],
  ['protasio', 'Supermercado Protásio', -30.0478, -51.1432, 1.0],
  ['bento', 'Atacado Bento', -30.0731, -51.1642, 0.94],
  ['fair', 'Feira do bairro', null, null, 0.95],
  ['gravatai', 'Hipermercado Gravataí', -29.9441, -50.9921, 0.97],
  ['bueno', 'Supermercado Setor Bueno (Goiânia)', -16.7051, -49.2641, 0.92],
  ['goianiaWholesale', 'Atacado Goiânia', -16.6801, -49.2551, 0.88],
];

const MONTHLY_LIST = 'demo-list-monthly';
const BARBECUE_LIST = 'demo-list-barbecue';
const CLEANING_LIST = 'demo-list-cleaning';
const DECEMBER_LIST = 'demo-list-december';

/** Products of the monthly list, with quantities. */
const MONTHLY_ITEMS = [
  ['rice', 1], ['beans', 2], ['coffee500', 1], ['sugar', 1], ['oil', 1], ['pasta', 2], ['milk', 6],
  ['toiletPaper', 1], ['detergent', 2], ['banana', 1], ['tomato', 1], ['potato', 1], ['onion', 0.5],
];
const BARBECUE_ITEMS = [['picanha', 1.2], ['sausage', 1], ['beer', 12], ['soda', 2], ['onion', 0.5], ['tomato', 0.5]];
const CLEANING_ITEMS = [['detergent', 3], ['soap', 1], ['paperTowel', 2], ['toiletPaper', 1]];

const PRODUCE = PRODUCTS.filter((product) => product[2] === 'produce').map((product) => product[0]);

/**
 * One trip each line: [date, time, market, list, extra items, promotions].
 * Promotions: { product: discount } on the regular price, marked as such;
 * conditions: { product: 'loyalty' | 'multibuy' | 'wholesale' }.
 */
const TRIPS = [
  { date: '2026-06-12', time: '18:20:00', market: 'protasio', list: MONTHLY_LIST, extra: [['chicken', 1.1], ['yogurt', 4]] },
  { date: '2026-06-27', time: '09:10:00', market: 'fair', items: [['banana', 1.2], ['tomato', 1], ['potato', 2], ['onion', 1], ['lettuce', 2]] },
  { date: '2026-07-04', time: '10:00:00', market: 'bento', list: MONTHLY_LIST, extra: [['groundBeef', 1], ['cheese', 0.4], ['soap', 1], ['water', 6], ['coffee250', 1]] },
  { date: '2026-07-25', time: '19:40:00', market: 'morro', items: [['milk', 2], ['coffee500', 1], ['butter', 1], ['lettuce', 1]], promotions: { coffee500: 0.22 } },
  { date: '2026-08-08', time: '17:30:00', market: 'protasio', list: MONTHLY_LIST, extra: [['chicken', 1.3], ['toothpaste', 2], ['yogurt', 4]] },
  { date: '2026-08-22', time: '11:15:00', market: 'gravatai', items: [['rice', 1], ['beans', 2], ['coffee500', 1], ['oil', 2], ['milk', 6], ['soap', 1], ['toiletPaper', 1], ['soda', 2], ['detergent', 2]] },
  { date: '2026-09-05', time: '10:30:00', market: 'bento', list: MONTHLY_LIST, extra: [['groundBeef', 1.2], ['cheese', 0.5], ['water', 6], ['paperTowel', 2]] },
  { date: '2026-09-19', time: '16:00:00', market: 'bueno', items: [['rice', 1], ['beans', 1], ['coffee500', 1], ['sugar', 1], ['milk', 4], ['banana', 1], ['tomato', 0.8], ['water', 6], ['toothpaste', 1]] },
  { date: '2026-09-21', time: '10:45:00', market: 'goianiaWholesale', items: [['rice', 1], ['beans', 2], ['coffee500', 2], ['oil', 1], ['milk', 6], ['soda', 2], ['beer', 12], ['pasta', 2]] },
  { date: '2026-10-03', time: '11:00:00', market: 'protasio', list: BARBECUE_LIST, extra: [['lettuce', 1]], promotions: { beer: 0.18 } },
  { date: '2026-10-17', time: '08:50:00', market: 'fair', items: [['banana', 1], ['tomato', 1.5], ['potato', 2], ['onion', 1], ['lettuce', 1]] },
  { date: '2026-11-07', time: '10:20:00', market: 'bento', list: MONTHLY_LIST, extra: [['soap', 1], ['groundBeef', 1], ['cheese', 0.4], ['coffee250', 1]], promotions: { soap: 0.25 } },
  { date: '2026-11-21', time: '20:05:00', market: 'morro', items: [['milk', 3], ['butter', 1], ['yogurt', 4], ['detergent', 1], ['tomato', 0.6]] },
  { date: '2026-12-05', time: '17:45:00', market: 'protasio', list: MONTHLY_LIST, extra: [['chicken', 1.2], ['butter', 1]], conditions: { milk: 'loyalty' } },
];

/** "Anotar preço sem comprar": anchor items seen on the shelf, without buying. */
const SHELF_CHECKS = [
  { date: '2026-10-24', market: 'gravatai', products: ['rice', 'beans', 'coffee500', 'milk', 'oil', 'toiletPaper', 'soap', 'sugar'] },
  { date: '2026-11-21', market: 'morro', products: ['rice', 'beans', 'oil', 'sugar', 'pasta', 'toiletPaper'] },
];

const PACKAGE_TO_BASE = { g: ['kg', 1000], kg: ['kg', 1], ml: ['l', 1000], l: ['l', 1] };

/** Same rules as src/core/domain/UnitPrice.ts normalizeUnitPrice. */
function normalize(product, unitPrice) {
  const [, , , measureUnit, packageSize, packageUnit] = product;
  if (measureUnit !== 'un') return { normalizedPriceInMinorUnits: unitPrice, normalizedUnit: measureUnit };
  const base = packageUnit ? PACKAGE_TO_BASE[packageUnit] : null;
  if (!base || !(packageSize > 0)) return { normalizedPriceInMinorUnits: unitPrice, normalizedUnit: 'un' };
  return { normalizedPriceInMinorUnits: Math.round((unitPrice * base[1]) / packageSize), normalizedUnit: base[0] };
}

/** Deterministic noise in [-1, 1] for a key, so every run writes the same file. */
function noise(key) {
  const digest = crypto.createHash('sha256').update(key).digest();
  return (digest.readUInt32BE(0) / 0xffffffff) * 2 - 1;
}

/** A UUID v4 derived from a key (the importer requires v4 purchase ids). */
function uuidV4(key) {
  const bytes = crypto.createHash('sha256').update(`yur-market-sample:${key}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function monthsSinceStart(date) {
  const [year, month] = date.split('-').map(Number);
  const [startYear, startMonth] = FIRST_MONTH.split('-').map(Number);
  return (year - startYear) * 12 + (month - startMonth);
}

const productByKey = new Map(PRODUCTS.map((product) => [product[0], product]));
const marketByKey = new Map(MARKETS.map((market) => [market[0], market]));
const productId = (key) => `demo-prod-${key}`;
const marketId = (key) => `demo-mkt-${key}`;

/** Regular shelf price of a product at a market on a date, in cents. */
function regularPrice(productKey, marketKey, date) {
  const product = productByKey.get(productKey);
  const market = marketByKey.get(marketKey);
  const spread = PRODUCE.includes(productKey) ? 0.06 : 0.02;
  const inflation = Math.pow(1 + MONTHLY_INFLATION, monthsSinceStart(date));
  return Math.round(product[6] * market[4] * inflation * (1 + spread * noise(`${productKey}|${marketKey}|${date}`)));
}

function tripItems(trip) {
  if (!trip.list) return trip.items.map(([key, quantity]) => ({ key, quantity, planned: false }));
  const listed = trip.list === BARBECUE_LIST ? BARBECUE_ITEMS : MONTHLY_ITEMS;
  return [
    ...listed.map(([key, quantity]) => ({ key, quantity, planned: true })),
    ...trip.extra.map(([key, quantity]) => ({ key, quantity, planned: false })),
  ];
}

function buildPurchases() {
  const purchases = [];
  const priceRecords = [];
  TRIPS.forEach((trip, tripIndex) => {
    const id = uuidV4(`purchase-${tripIndex}`);
    const market = marketByKey.get(trip.market);
    const createdAt = `${trip.date}T${trip.time}-03:00`;
    const items = tripItems(trip).map((entry, itemIndex) => {
      const product = productByKey.get(entry.key);
      const discount = trip.promotions?.[entry.key] ?? 0;
      const condition = trip.conditions?.[entry.key] ?? null;
      const regular = regularPrice(entry.key, trip.market, trip.date);
      const unitPriceInCents = Math.round(regular * (1 - discount) * (condition ? 0.9 : 1));
      const item = {
        id: `demo-item-${String(tripIndex + 1).padStart(2, '0')}-${String(itemIndex + 1).padStart(2, '0')}`,
        purchaseId: id,
        productId: productId(entry.key),
        quantity: entry.quantity,
        unitPriceInCents,
        totalInCents: Math.round(unitPriceInCents * entry.quantity),
        isUnplanned: Boolean(trip.list) && !entry.planned,
      };
      // The importer derives a price record for every item; carrying one with the
      // item id keeps the promotion flag and the price condition.
      if (discount > 0 || condition) {
        priceRecords.push({
          id: item.id,
          productId: item.productId,
          marketId: marketId(trip.market),
          purchaseId: id,
          source: 'purchase',
          unitPriceInMinorUnits: unitPriceInCents,
          currencyCode: 'BRL',
          quantity: entry.quantity,
          measureUnit: product[3],
          packageSize: product[4],
          packageUnit: product[5],
          ...normalize(product, unitPriceInCents),
          promotionFlag: discount > 0 ? true : null,
          priceCondition: condition,
          recordedOn: trip.date,
          createdAt,
        });
      }
      return item;
    });
    const totalInCents = items.reduce((sum, item) => sum + item.totalInCents, 0);
    purchases.push({
      id,
      cycleId: 'assigned-on-import',
      purchaseDate: trip.date,
      purchaseTime: trip.time,
      totalInCents,
      currencyCode: 'BRL',
      originalCurrency: 'BRL',
      originalTotalInMinorUnits: totalInCents,
      cycleCurrency: 'BRL',
      convertedTotalInMinorUnits: totalInCents,
      exchangeConversionStatus: 'not_required',
      exchangeUnavailableReason: null,
      exchangeRateSnapshot: null,
      shoppingListId: trip.list ?? null,
      marketId: marketId(trip.market),
      latitude: market[2],
      longitude: market[3],
      createdAt,
      items,
    });
  });
  return { purchases, priceRecords };
}

function buildShelfChecks() {
  return SHELF_CHECKS.flatMap((check, checkIndex) => check.products.map((key, index) => {
    const product = productByKey.get(key);
    const unitPrice = regularPrice(key, check.market, check.date);
    return {
      id: `demo-shelf-${checkIndex + 1}-${String(index + 1).padStart(2, '0')}`,
      productId: productId(key),
      marketId: marketId(check.market),
      purchaseId: null,
      source: 'shelf_check',
      unitPriceInMinorUnits: unitPrice,
      currencyCode: 'BRL',
      quantity: 1,
      measureUnit: product[3],
      packageSize: product[4],
      packageUnit: product[5],
      ...normalize(product, unitPrice),
      promotionFlag: false,
      priceCondition: null,
      recordedOn: check.date,
      createdAt: `${check.date}T12:00:00-03:00`,
    };
  }));
}

function list(id, name, status, items, extra) {
  return {
    id,
    name,
    status,
    baseListId: null,
    timesUsed: 0,
    lastUsedAt: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...extra,
    items: items.map(([key, quantity], index) => ({
      id: `${id}-item-${String(index + 1).padStart(2, '0')}`,
      listId: id,
      productId: productId(key),
      quantity,
      position: index,
      createdAt: extra.createdAt ?? CREATED_AT,
    })),
  };
}

function lastUse(listId) {
  const trips = TRIPS.filter((trip) => trip.list === listId);
  const last = trips[trips.length - 1];
  return { timesUsed: trips.length, lastUsedAt: last ? `${last.date}T${last.time}-03:00` : null };
}

function buildBackup() {
  const { purchases, priceRecords } = buildPurchases();
  return {
    schemaVersion: 4,
    exportedAt: '2026-12-06T12:00:00-03:00',
    sourceInstanceId: 'yur-market-sample-data',
    applicationVersion: '1.2.0',
    defaultCurrency: 'BRL',
    categories: CATEGORIES.map(([key, name]) => ({ id: `demo-cat-${key}`, name, createdAt: CREATED_AT, updatedAt: CREATED_AT })),
    products: PRODUCTS.map(([key, name, category, measureUnit, packageSize, packageUnit]) => ({
      id: productId(key),
      name,
      categoryId: `demo-cat-${category}`,
      measureUnit,
      packageSize,
      packageUnit,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
    })),
    markets: MARKETS.map(([key, name, latitude, longitude]) => ({
      id: marketId(key), name, latitude, longitude, osmId: null, createdAt: CREATED_AT, updatedAt: CREATED_AT,
    })),
    purchases,
    shoppingLists: [
      list(MONTHLY_LIST, 'Compra do mês', 'completed', MONTHLY_ITEMS, { ...lastUse(MONTHLY_LIST), updatedAt: '2026-12-05T17:45:00-03:00' }),
      list(BARBECUE_LIST, 'Churrasco', 'completed', BARBECUE_ITEMS, { ...lastUse(BARBECUE_LIST), updatedAt: '2026-10-03T11:00:00-03:00' }),
      list(CLEANING_LIST, 'Limpeza', 'draft', CLEANING_ITEMS, {}),
      list(DECEMBER_LIST, 'Compra do mês (dezembro)', 'draft', [...MONTHLY_ITEMS, ['picanha', 1]], {
        baseListId: MONTHLY_LIST, createdAt: '2026-12-06T09:00:00-03:00', updatedAt: '2026-12-06T09:00:00-03:00',
      }),
    ],
    priceRecords: [...priceRecords, ...buildShelfChecks()],
  };
}

function main() {
  const output = path.resolve(process.argv[2] ?? DEFAULT_OUTPUT);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, `${JSON.stringify(buildBackup(), null, 2)}\n`);
  process.stdout.write(`Sample backup written to ${output}\n`);
}

module.exports = { buildBackup };

if (require.main === module) main();
