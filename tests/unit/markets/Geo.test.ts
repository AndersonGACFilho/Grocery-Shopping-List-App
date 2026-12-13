import { coarsenLocation, haversineMeters, median, medianLocation } from '../../../src/core/domain/Geo';
import { daysBetween, monthFromIndex, monthIndex } from '../../../src/core/date/LocalDate';

describe('Geo helpers', () => {
  it('measures great-circle distances', () => {
    const paulista = { latitude: -23.5614, longitude: -46.6559 };
    const se = { latitude: -23.5503, longitude: -46.6339 };
    expect(haversineMeters(paulista, se)).toBeGreaterThan(2500);
    expect(haversineMeters(paulista, se)).toBeLessThan(2600);
    expect(haversineMeters(paulista, paulista)).toBe(0);
  });

  it('learns a robust location from the median of positions', () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    const learned = medianLocation([
      { latitude: -23.5, longitude: -46.6 },
      { latitude: -23.5001, longitude: -46.6001 },
      { latitude: -10, longitude: -10 }, // one wild fix does not move the median far
    ]);
    expect(learned).toEqual({ latitude: -23.5, longitude: -46.6 });
  });

  it('coarsens a position to about the requested grid', () => {
    const exact = { latitude: -23.561412, longitude: -46.655981 };
    const coarse = coarsenLocation(exact, 50);
    expect(haversineMeters(exact, coarse)).toBeLessThan(50);
    expect(coarsenLocation(coarse, 50)).toEqual(coarse);
  });
});

describe('date helpers', () => {
  it('counts days and months', () => {
    expect(daysBetween('2026-01-31', '2026-03-01')).toBe(29);
    expect(daysBetween('2026-03-01', '2026-01-31')).toBe(-29);
    expect(monthIndex('2026-03-15') - monthIndex('2025-12')).toBe(3);
    expect(monthFromIndex(monthIndex('2026-01-10'))).toBe('2026-01');
  });
});
