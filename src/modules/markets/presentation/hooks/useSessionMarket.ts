import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { GeoFix, OsmPlace } from '../../../../core/domain/entities';
import { LocationPermission } from '../../../../core/domain/Location';
import { MarketRanking, RankedMarket } from '../../../../core/domain/MarketRanker';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { usePurchaseDraftStore } from '../../../purchases/presentation/usePurchaseDraftStore';
import { useMarketNames } from './useMarketNames';

/** A pending (imprecise) position is read again this often. */
const LOCATION_REFRESH_MS = 60_000;
/** Good enough: no need to keep reading the position. */
const GOOD_ACCURACY_METERS = 30;
const LOCATION_TIMEOUT_MS = 15_000;

// "Not now" on the explanation holds until the app restarts.
let locationDeclinedThisRun = false;

export interface SessionMarket {
  readonly marketId: string | null;
  readonly marketName: string | null;
  readonly marketNames: ReadonlyMap<string, string>;
  readonly ranking: MarketRanking | null;
  readonly isLocating: boolean;
  readonly isLivePurchase: boolean;
  /** The position is queued for a shop lookup (no connection). */
  readonly hasPendingLookup: boolean;
  readonly permission: LocationPermission | null;
  readonly isSheetOpen: boolean;
  readonly isPermissionPromptOpen: boolean;
  /** Opens the market picker; `onDone` runs once it closes, whatever was chosen. */
  readonly openSheet: (onDone?: () => void) => void;
  readonly closeSheet: () => void;
  readonly choose: (candidate: RankedMarket) => Promise<void>;
  readonly registerHere: (name: string) => Promise<void>;
  readonly allowLocation: (osmConsent: boolean) => Promise<void>;
  readonly declineLocation: () => void;
}

/**
 * The market of the purchase in progress: position (only during a purchase,
 * with permission), nearby shops, ranking and the user's confirmation. A
 * market is never set without a tap, and a chosen market is never replaced.
 */
export function useSessionMarket(hasItems: boolean): SessionMarket {
  const services = useAppServices();
  const session = usePurchaseDraftStore((state) => state.session);
  const purchaseDate = usePurchaseDraftStore((state) => state.purchaseDate);
  const setSession = usePurchaseDraftStore((state) => state.setSession);
  const { names, reload: reloadNames } = useMarketNames();
  const isFocused = useIsFocused();
  const today = services.clock.today().toString();
  const isLivePurchase = (purchaseDate ?? today) === today;

  const [ranking, setRanking] = useState<MarketRanking | null>(null);
  const [permission, setPermission] = useState<LocationPermission | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isPermissionPromptOpen, setIsPermissionPromptOpen] = useState(false);

  const sessionRef = useRef(session);
  sessionRef.current = session;
  const purchaseDateRef = useRef(purchaseDate);
  purchaseDateRef.current = purchaseDate;
  const permissionRef = useRef(permission);
  permissionRef.current = permission;
  const placesRef = useRef<ReadonlyArray<OsmPlace>>([]);
  const onDoneRef = useRef<(() => void) | null>(null);
  const isLocatingRef = useRef(false);

  const rerank = useCallback(async (position: GeoFix | null) => {
    const result = await services.markets.suggestMarkets.execute({
      position,
      purchaseDate: purchaseDateRef.current,
      osmPlaces: position ? placesRef.current : [],
    }).catch(() => null);
    if (result) setRanking(result);
  }, [services]);

  const searchPlaces = useCallback(async (position: GeoFix) => {
    const found = await services.markets.findSessionPlaces.execute(position, sessionRef.current.lookupId).catch(() => null);
    if (!found) return;
    placesRef.current = found.places;
    if (found.lookupId !== sessionRef.current.lookupId) setSession({ lookupId: found.lookupId });
  }, [services, setSession]);

  /** Reads the position; a better reading replaces the one kept for the session. */
  const locate = useCallback(async () => {
    if (permissionRef.current !== 'granted' || isLocatingRef.current) return;
    isLocatingRef.current = true;
    setIsLocating(true);
    const fix = await services.location.getCurrentPosition({ timeoutMs: LOCATION_TIMEOUT_MS }).catch(() => null);
    isLocatingRef.current = false;
    setIsLocating(false);
    const current = sessionRef.current.position;
    if (!fix || (current && current.accuracyMeters <= fix.accuracyMeters)) return;
    setSession({ position: fix });
    sessionRef.current = { ...sessionRef.current, position: fix };
    await searchPlaces(fix);
    await rerank(fix);
  }, [rerank, searchPlaces, services, setSession]);

  useFocusEffect(useCallback(() => {
    let active = true;
    void services.location.checkPermission()
      .catch((): LocationPermission => 'denied')
      .then((value) => active && setPermission(value));
    void rerank(sessionRef.current.position);
    return () => {
      active = false;
    };
  }, [rerank, services]));

  useEffect(() => {
    if (session.position === null) placesRef.current = [];
    void rerank(session.position);
    // Re-rank when the date says whether this is a live purchase.
  }, [purchaseDate, rerank, session.position]);

  const shouldTrack = isFocused && hasItems && session.marketId === null && permission === 'granted' && isLivePurchase;
  useEffect(() => {
    if (!shouldTrack) return undefined;
    void locate();
    const timer = setInterval(() => {
      const position = sessionRef.current.position;
      if (!position || position.accuracyMeters > GOOD_ACCURACY_METERS) void locate();
    }, LOCATION_REFRESH_MS);
    return () => clearInterval(timer);
  }, [locate, shouldTrack]);

  const closeSheet = useCallback(() => {
    setIsSheetOpen(false);
    const done = onDoneRef.current;
    onDoneRef.current = null;
    done?.();
  }, []);

  const openSheet = (onDone?: () => void) => {
    onDoneRef.current = onDone ?? null;
    const canAsk = permission !== 'granted' && permission !== 'blocked' && !locationDeclinedThisRun;
    if (isLivePurchase && canAsk) setIsPermissionPromptOpen(true);
    else setIsSheetOpen(true);
  };

  const allowLocation = async (osmConsent: boolean) => {
    setIsPermissionPromptOpen(false);
    await services.markets.updateSettings.execute({ osmConsent }).catch(() => undefined);
    const value = await services.location.requestPermission().catch((): LocationPermission => 'denied');
    permissionRef.current = value;
    setPermission(value);
    setIsSheetOpen(true);
    if (value === 'granted') void locate();
  };

  const declineLocation = () => {
    locationDeclinedThisRun = true;
    setIsPermissionPromptOpen(false);
    setIsSheetOpen(true);
  };

  const choose = async (candidate: RankedMarket) => {
    let marketId = candidate.marketId;
    if (!marketId) {
      const market = await services.markets.createMarket.execute({ name: candidate.name, location: candidate.location, osmId: candidate.osmId });
      marketId = market.id;
      reloadNames();
    }
    const suggested = ranking?.suggestion?.marketId;
    const position = sessionRef.current.position;
    // "It was not X": remembered here so X ranks lower next time.
    if (suggested && suggested !== marketId && position) {
      void services.markets.rejectMarketSuggestion.execute(position, suggested).catch(() => undefined);
    }
    setSession({ marketId });
    closeSheet();
  };

  const registerHere = async (name: string) => {
    const position = sessionRef.current.position;
    const market = await services.markets.createMarket.execute({
      name,
      location: position && isLivePurchase ? { latitude: position.latitude, longitude: position.longitude } : null,
    });
    reloadNames();
    setSession({ marketId: market.id });
    closeSheet();
  };

  return {
    marketId: session.marketId,
    marketName: session.marketId ? names.get(session.marketId) ?? null : null,
    marketNames: names,
    ranking,
    isLocating,
    isLivePurchase,
    hasPendingLookup: session.lookupId !== null,
    permission,
    isSheetOpen,
    isPermissionPromptOpen,
    openSheet,
    closeSheet,
    choose,
    registerHere,
    allowLocation,
    declineLocation,
  };
}
