/**
 * Every tunable parameter of the price comparison model, in one place.
 * Values are documented defaults chosen from the literature for sparse,
 * monthly data; see docs/modules/markets.md for the method and references:
 * Rao (2004) and Diewert (2005) on Country-Product-Dummy (CPD) spatial
 * comparisons, the World Bank ICP, von Auer (2025), Kaplan et al. (2019) on
 * persistent store-product price variation, Efron & Morris (1975) on
 * shrinkage, Case & Shiller (1987) on repeat sales, Iglewicz & Hoaglin / NIST
 * and Leys et al. (2013) on MAD outliers, Nakamura & Steinsson (2008) and
 * Eichenbaum et al. (2011) on sales and reference prices, and IBGE for IPCA.
 *
 * Log units: 0.01 ≈ 1%. Monthly rates are percentages (0.4 = 0.4%/month).
 */
export const PRICING_CONFIG = {
  window: {
    /** Only the last 24 months of prices feed the model. */
    months: 24,
    /** Observation weight halves every 6 months: w = 0.5^(age/6). */
    recencyHalfLifeMonths: 6,
  },
  deflator: {
    /** Used when no IPCA data was ever downloaded. */
    defaultMonthlyRatePercent: 0.4,
    /** IPCA comes out around this day: one download per month after it. */
    refreshAfterDay: 10,
    /** Latest IPCA-15 months kept to cover months without IPCA yet. */
    ipca15Months: 3,
    /** Months averaged to project the aggregate beyond the latest IPCA. */
    projectionMonths: 3,
    /** Deflator error per month (percentage points), by source. */
    omegaPercent: {
      subitem: 0.3,
      item: 0.4,
      aggregatePackaged: 0.4,
      aggregateVariable: 1.2,
      ipca15Extra: 0.3,
      projected: 0.9,
      projectedVariable: 1.5,
      offline: 0.9,
    },
  },
  personalInflation: {
    /** Prior variance of κ around 0, in (log/month)²: (0.15 p.p.)² with IPCA. */
    priorSdWithIpca: 0.0015,
    /** (0.3 p.p.)² when only the default rate is available. */
    priorSdOffline: 0.003,
    huberC: 1.345,
    irlsRounds: 5,
  },
  cpd: {
    huberC: 1.345,
    irlsRounds: 4,
    maxIterations: 300,
    tolerance: 1e-10,
    /** Within-cell noise priors and floors, by variance class (log units). */
    sigmaPrior: { packaged: 0.05, variable: 0.08 },
    sigmaFloor: { packaged: 0.04, variable: 0.06 },
    /** Pseudo degrees of freedom of the σ prior. */
    sigmaPriorDf: 5,
    /** k = σ²/τ² for item×market effects: û = n/(n+k)·r. */
    kWithIpca: 2,
    kOffline: 3,
    kBounds: [1, 10] as const,
    /** Moment re-estimation of k needs this much multi-market evidence. */
    kMinMultiMarketCells: 24,
    kMinMarkets: 3,
    /**
     * Market level prior: levels are a priori within about ±8% (one sd) of
     * the typical store, a weak prior that only matters with very little data.
     */
    marketLevelPriorSd: 0.08,
    /** A market is comparable with at least 5 products shared with others. */
    minLinkingProducts: 5,
    /** Product importance (spend share) weight bounds. */
    importanceBounds: [0.25, 4] as const,
  },
  comparison: {
    /** 90% two-sided interval. */
    z: 1.645,
    /** "Cheaper" requires at least a 1% difference. */
    minMeaningfulLog: Math.log(1.01),
    /** "Equivalent" when the whole interval is within ±2%. */
    equivalenceLog: Math.log(1.02),
    bootstrapSamples: 200,
    bootstrapSeed: 20261205,
    /** Warn when more than half of a list total is estimated. */
    maxEstimatedShare: 0.5,
  },
  entry: {
    /** Fixed cut-offs (gpindex style): confirm when ≥2.5× or ≤0.4× the reference. */
    highRatio: 2.5,
    lowRatio: 0.4,
    /** A misplaced decimal comma: ratio between 8× and 12× (or inverse). */
    commaBand: [8, 12] as const,
    /** A wrong unit (g vs kg, ml vs L): ratio between 500× and 2000×. */
    unitBand: [500, 2000] as const,
  },
  promotion: {
    /** Robust z (median/MAD×1.4826) at or below −2.5 and ≥10% below: probable promotion. */
    probableZ: -2.5,
    probableMinDrop: 0.1,
    belowNormalZ: -1.5,
    aboveNormalZ: 3.5,
    madToSigma: 1.4826,
    /** Dispersion floors (log units) so tiny MADs do not flag everything. */
    floor: { packaged: 0.05, variable: 0.1 },
    /** Class scale is shrunk toward the global scale with 15 pseudo-residuals. */
    classShrinkPseudoCount: 15,
    /** Below this many residuals, fall back to a 15% drop rule. */
    minResiduals: 20,
    fallbackDrop: 0.15,
    /** V-filter: back within 3% of the reference confirms the promotion. */
    vFilterTolerance: 0.03,
    /** Without a new observation for 4 months, it stays "probable". */
    vFilterMaxMonths: 4,
    /** User answers needed before thresholds are recalibrated. */
    minAnswersToCalibrate: 10,
  },
  anchors: {
    /** Items suggested for "note a price without buying". */
    maxItems: 8,
  },
} as const;

export type PricingConfig = typeof PRICING_CONFIG;
