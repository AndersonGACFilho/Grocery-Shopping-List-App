/** "350 m", "1.2 km", "32 km" in the user's locale. */
export function formatDistance(meters: number, locale: string): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km.toLocaleString(locale, { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}
