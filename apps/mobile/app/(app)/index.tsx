import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, StyleSheet, View, useWindowDimensions } from 'react-native';
import BottomSheet from '@gorhom/bottom-sheet';
import { useIsFocused, useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StationMap } from '@/components/map/StationMap';
import type { CameraFitRequest } from '@/components/map/StationMap';
import { StationBottomSheet } from '@/components/sheets/StationBottomSheet';
import { ReturnBottomSheet, type ReturnOption } from '@/components/sheets/ReturnBottomSheet';
import { AccountModal } from '@/components/overlays/AccountModal';
import { CreateAccountSheet } from '@/components/overlays/CreateAccountSheet';
import { LocationPermissionSheet } from '@/components/overlays/LocationPermissionSheet';
import { NEARBY_CARDS_LIFT, NearbyStationCards } from '@/components/overlays/NearbyStationCards';
import { MapTopBlur } from '@/components/overlays/MapTopBlur';
import { RentalFeedbackSheet } from '@/components/overlays/RentalFeedbackSheet';
import { ReturnAlertsSheet } from '@/components/overlays/ReturnAlertsSheet';
import { VenueOptInSheet } from '@/components/overlays/VenueOptInSheet';
import { VenueTextsSection } from '@/components/overlays/VenueTextsSection';
import { useAnswerVenueOptIn, useVenueOptIns } from '@/features/venueOptIn/hooks';
import { WelcomeOverlay } from '@/components/overlays/WelcomeOverlay';
import { GiftCelebration } from '@/features/gift/GiftCelebration';
import { usePendingGift } from '@/features/gift/hooks';
import {
  EnableLocationButton,
  nearestBarHeight,
  ProfileButton,
  RentalBar,
  SupportButton,
  tileParam,
  UnlockBar,
  type TileFrame,
} from '@/components/overlays/MapChrome';
import { ChargingGlow } from '@/components/overlays/ChargingGlow';
import { useActiveRental } from '@/features/rentals/hooks';
import { usePhoneBattery } from '@/features/rentals/usePhoneBattery';
import { useRentalFeedback } from '@/features/rentals/useRentalFeedback';
import { useReturnAlerts } from '@/features/rentals/useReturnAlerts';
import { EmptyState, LoadingState, Text } from '@/components/ui';
import {
  authErrorMessage,
  deleteAccount,
  markPhoneDeleted,
} from '@/features/auth/api';
import { membershipPath, profileHref } from '@/features/auth/routes';
import { MembershipSection } from '@/features/billing/MembershipSection';
import { isAuthFailure } from '@/lib/apiClient';
import { useNearbyStations } from '@/features/stations/hooks';
import { rentableStations } from '@/features/stations/rentable';
import { useNearbyCardImpression } from '@/features/analytics/useNearbyCardImpression';
import { useLocationPermission } from '@/features/location/hooks';
import { recordLocationFix } from '@/features/location/fix';
import { tracker } from '@/lib/analytics';
import { getSupportPhoneE164 } from '@/lib/config';
import { useAuthStore } from '@/store/authStore';
import { useAccountPromptStore } from '@/store/accountPromptStore';
import { useMapStore } from '@/store/mapStore';
import { PROMO_MAX_AGE_MS, promoIsFresh, usePromoStore, type VenuePromo } from '@/features/marketing/promoStore';
import { PROMO_MESSAGE_TEXT } from '@/components/sheets/panelSize';
import { PromoMiniCard } from '@/components/marketing/PromoMiniCard';
import { useWelcomeStore } from '@/store/welcomeStore';
import type { WelcomeVariant } from '@/types/auth';
import { distanceMiles } from '@/lib/distance';
import { useWalkingMinutes } from '@/features/map/walking';
import type { Coordinates, Station } from '@/types/station';
import { colors, spacing } from '@/theme';

/** Farther than this (about 40 minutes on foot), an open station gets no walking route or time. */
const WALK_ROUTE_MAX_MILES = 2;
/**
 * Right after signing up, a station this close (about 100 m) is almost surely the one
 * whose QR sent them to the App Store: its panel opens by itself (2026-12-22).
 */
const ARRIVAL_STATION_MILES = 0.06;
const ARRIVAL_OPEN_DELAY_MS = 700;
/** Cards above Scan to start. */
const NEARBY_CARDS = 3;

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const sheetRef = useRef<BottomSheet>(null);
  const returnSheetRef = useRef<BottomSheet>(null);
  const [returnSheetIndex, setReturnSheetIndex] = useState(-1);
  const [returnTargetId, setReturnTargetId] = useState<string | null>(null);
  const didAutoPromptRef = useRef(false);
  const session = useAuthStore((s) => s.session);
  const signOut = useAuthStore((s) => s.signOut);
  const welcomePending = useWelcomeStore((s) => s.pending);
  const clearWelcome = useWelcomeStore((s) => s.clear);
  const accountPromptHydrated = useAccountPromptStore((s) => s.hydrated);
  const accountPromptDismissed = useAccountPromptStore((s) => s.dismissed);
  const dismissAccountPrompt = useAccountPromptStore((s) => s.dismiss);
  const [accountOpen, setAccountOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);
  const [locationRequesting, setLocationRequesting] = useState(false);
  const [accountPromptOpen, setAccountPromptOpen] = useState(false);
  const [welcomeVisible, setWelcomeVisible] = useState(false);
  const [welcomeVariant, setWelcomeVariant] = useState<WelcomeVariant>('new');
  /** A Pass CUUB gifted to this number: "Merry Christmas!" with confetti, before anything else on the map. */
  const { gift, dismiss: dismissGift } = usePendingGift();
  /** Pin highlight — cleared as soon as the sheet starts closing. */
  const [pinSelectedId, setPinSelectedId] = useState<string | null>(null);
  const [cameraFit, setCameraFit] = useState<CameraFitRequest | null>(null);
  const [cameraTarget, setCameraTarget] = useState<Coordinates | null>(null);
  const cameraFitToken = useRef(0);
  const {
    data: stations = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useNearbyStations();
  const { data: activeRental } = useActiveRental();
  const {
    permission,
    coords,
    refreshPermission,
    requestPermission,
    loadCurrentPosition,
  } = useLocationPermission();
  const focused = useIsFocused();
  const giftOpen = Boolean(gift && focused);
  const returnAlerts = useReturnAlerts(activeRental, Boolean(session), requestPermission);
  const [returnAlertsBusy, setReturnAlertsBusy] = useState(false);
  const powerBankOut = Boolean(session) && activeRental?.status === 'ACTIVE';
  const feedback = useRentalFeedback();
  const phoneBattery = usePhoneBattery(Boolean(session && activeRental));
  // The venue perks question, once per venue while its power bank is out (2026-12-21).
  const venueOptIns = useVenueOptIns(powerBankOut ? activeRental?.rentalId ?? null : null);
  const answerVenueOptIn = useAnswerVenueOptIn();
  const [venueOptInLater, setVenueOptInLater] = useState<string | null>(null);
  const [stoppingVenue, setStoppingVenue] = useState<string | null>(null);
  const venuePrompt = venueOptIns.data?.prompt ?? null;

  const selectedStation = useMapStore((s) => s.selectedStation);
  const sheetIndex = useMapStore((s) => s.sheetIndex);
  const selectStation = useMapStore((s) => s.selectStation);
  const clearSelection = useMapStore((s) => s.clearSelection);
  const promo = usePromoStore((s) => s.promo);
  const promoShown = usePromoStore((s) => s.shown);
  const setSheetIndex = useMapStore((s) => s.setSheetIndex);

  const sheetOpen = sheetIndex >= 0 || returnSheetIndex >= 0;
  const mapLoadTrackedRef = useRef(false);

  useEffect(() => {
    if (isLoading) return;
    if (isError) {
      tracker.track('map_load_failed');
      mapLoadTrackedRef.current = false;
      return;
    }
    if (mapLoadTrackedRef.current) return;
    mapLoadTrackedRef.current = true;
    tracker.track('map_loaded', { stations: stations.length });
  }, [isLoading, isError, stations.length]);

  useEffect(() => {
    if (locationSheetOpen) tracker.track('location_sheet_shown');
  }, [locationSheetOpen]);

  useEffect(() => {
    if (accountPromptOpen) tracker.track('account_prompt_shown');
  }, [accountPromptOpen]);

  // Sign-up can end on the membership paywall over the map; the welcome waits until the map is in front.
  useEffect(() => {
    if (!welcomePending || !focused || gift) return;
    setWelcomeVariant(welcomePending);
    setWelcomeVisible(true);
    clearWelcome();
  }, [welcomePending, focused, clearWelcome, gift]);

  /** Set by a new sign-up's welcome; the nearest station's panel opens once the map has a location. */
  const arrivalLookupRef = useRef(false);
  useEffect(() => {
    if (welcomePending === 'new') arrivalLookupRef.current = true;
  }, [welcomePending]);

  const onWelcomeFinished = useCallback(() => {
    setWelcomeVisible(false);
  }, []);

  const openLocationSheet = useCallback(async () => {
    const { status } = await refreshPermission();
    if (status === 'granted') {
      await loadCurrentPosition();
      setLocationSheetOpen(false);
      return;
    }
    setLocationSheetOpen(true);
  }, [loadCurrentPosition, refreshPermission]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { status } = await refreshPermission();
      if (cancelled) return;
      if (status === 'granted') {
        await loadCurrentPosition();
        return;
      }
      // First map visit: in-app sheet only while iOS can still show its dialog.
      // Wait until welcome overlay finishes so it isn't covered.
      if (
        !didAutoPromptRef.current &&
        status === 'undetermined' &&
        !welcomeVisible &&
        !welcomePending &&
        !giftOpen
      ) {
        didAutoPromptRef.current = true;
        setLocationSheetOpen(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshPermission, loadCurrentPosition, welcomeVisible, welcomePending, giftOpen]);

  // Optional account prompt after location is settled — never blocks the map.
  useEffect(() => {
    if (!accountPromptHydrated) return;
    if (session) return;
    if (accountPromptDismissed) return;
    if (welcomeVisible || welcomePending) return;
    if (locationSheetOpen || locationRequesting) return;
    // Let the required location Continue sheet go first on a fresh install.
    if (permission === 'undetermined') return;
    setAccountPromptOpen(true);
  }, [
    accountPromptHydrated,
    accountPromptDismissed,
    session,
    welcomeVisible,
    welcomePending,
    locationSheetOpen,
    locationRequesting,
    permission,
  ]);

  /** Stations that can rent now, closest first once there is a location. */
  const nearbyStations = useMemo(() => {
    const candidates = rentableStations(stations);
    if (!coords) return candidates.slice(0, NEARBY_CARDS);
    return [...candidates].sort(
      (a, b) =>
        distanceMiles(coords, a) - distanceMiles(coords, b),
    ).slice(0, NEARBY_CARDS);
  }, [coords, stations]);
  const [cardIndex, setCardIndex] = useState(0);
  const frontCard = Math.max(0, Math.min(cardIndex, nearbyStations.length - 1));
  const showCards = permission === 'granted' && coords != null && !powerBankOut && nearbyStations.length > 0;

  /** The two closest stations with an open slot, while a power bank is out. */
  const returnStations = useMemo(() => {
    if (!powerBankOut) return [];
    const candidates = stations.filter(
      (s) => s.locationInactive !== true && s.online !== false && (s.openSlots ?? 0) > 0,
    );
    if (!coords) return candidates.slice(0, 2);
    return [...candidates]
      .sort((a, b) => distanceMiles(coords, a) - distanceMiles(coords, b))
      .slice(0, 2);
  }, [coords, powerBankOut, stations]);
  const returnWalkMinutes = useWalkingMinutes(
    permission === 'granted' ? coords : null,
    returnStations,
  );
  const returnOptions = useMemo<ReturnOption[]>(
    () =>
      returnStations.map((station, i) => ({
        station,
        miles: coords ? distanceMiles(coords, station) : null,
        walkMinutes: returnWalkMinutes[i] ?? null,
      })),
    [coords, returnStations, returnWalkMinutes],
  );
  const returnTarget =
    returnStations.find((s) => s.id === returnTargetId) ?? returnStations[0] ?? null;

  /** A return slot while a power bank is out, otherwise the front card's charger: the standing route leads here. */
  const barStation = powerBankOut ? returnTarget : (nearbyStations[frontCard] ?? null);
  /** An open station within walking distance gets the route; with none open, the standing one. */
  const routeStation = selectedStation
    ? coords &&
      !selectedStation.locationInactive &&
      distanceMiles(coords, selectedStation) <= WALK_ROUTE_MAX_MILES
      ? selectedStation
      : null
    : barStation;
  const routeTo = useMemo<Coordinates | null>(
    () => (routeStation ? { latitude: routeStation.latitude, longitude: routeStation.longitude } : null),
    [routeStation],
  );

  /**
   * Shared open path for map taps + Nearest.
   * Sheet snap runs first so pin-press feels as instant as the button.
   */
  const openStation = useCallback(
    (
      station: Station,
      options?: { cameraFit?: CameraFitRequest | null; entry?: string },
    ) => {
      tracker.track(
        station.locationInactive ? 'inactive_station_viewed' : 'station_sheet_opened',
        {
          entry: options?.entry ?? (options && 'cameraFit' in options ? 'nearest' : 'pin'),
          batteriesAvailable: station.batteriesAvailable,
          online: station.online ?? null,
        },
        { locationId: station.locationId },
      );
      // Sheet first — identical path for map MarkerView + Nearest button.
      returnSheetRef.current?.close();
      sheetRef.current?.snapToIndex(0);
      selectStation(station);
      setPinSelectedId(station.id);
      // Don't let a prior locate-button recenter re-fire when the sheet closes.
      setCameraTarget(null);

      if (options && 'cameraFit' in options) {
        setCameraFit(options.cameraFit ?? null);
        return;
      }

      cameraFitToken.current += 1;

      // Same framing as the Nearest location button for any station in walking range, so its route shows.
      if (coords && distanceMiles(coords, station) <= WALK_ROUTE_MAX_MILES) {
        setCameraFit({
          token: cameraFitToken.current,
          from: coords,
          to: {
            latitude: station.latitude,
            longitude: station.longitude,
          },
        });
        return;
      }

      // Other pins: pan only — keep zoom, center above the sheet.
      setCameraFit({
        token: cameraFitToken.current,
        from: null,
        to: {
          latitude: station.latitude,
          longitude: station.longitude,
        },
        preserveZoom: true,
      });
    },
    [coords, selectStation],
  );

  const openStationRef = useRef(openStation);
  openStationRef.current = openStation;
  const arrivalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (arrivalTimerRef.current) clearTimeout(arrivalTimerRef.current);
  }, []);

  // A new sign-up standing at a station: open that venue's panel, once, after the welcome and location steps.
  useEffect(() => {
    if (!arrivalLookupRef.current || welcomeVisible || welcomePending || locationSheetOpen) return;
    if (!coords || !stations.length) return;
    arrivalLookupRef.current = false;
    if (activeRental || useMapStore.getState().selectedStation) return;
    const here = stations
      .filter((station) => station.locationInactive !== true)
      .sort((a, b) => distanceMiles(coords, a) - distanceMiles(coords, b))[0];
    if (!here || distanceMiles(coords, here) > ARRIVAL_STATION_MILES) return;
    // Opened a beat after the welcome and the map's first frame; sooner, the sheet drops it.
    arrivalTimerRef.current = setTimeout(() => {
      if (!useMapStore.getState().selectedStation) openStationRef.current(here);
    }, ARRIVAL_OPEN_DELAY_MS);
  }, [activeRental, coords, locationSheetOpen, stations, welcomePending, welcomeVisible]);

  // A host's notification was tapped: open that venue's panel, with the route if it is in walking range.
  const promoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (promoTimerRef.current) clearTimeout(promoTimerRef.current);
  }, []);
  /** The venue's pin, or a stand-in for a venue that isn't on the map (a test venue): no pin or route. */
  const promoVenue = useCallback(
    (p: VenuePromo): Station =>
      stations.find((station) => station.locationId === p.locationId) ?? {
        id: `venue:${p.locationId}`,
        locationId: p.locationId,
        name: p.venueName,
        address: '',
        latitude: Number.NaN,
        longitude: Number.NaN,
        batteriesAvailable: 0,
        locationInactive: true,
        status: 'closed',
        hours: '',
      },
    [stations],
  );
  // The host's panel is sized to its message, so it switches to that size a moment before it opens:
  // changing the sheet's height as it opens drops it off screen.
  const { width: windowWidth } = useWindowDimensions();
  const [promoMode, setPromoMode] = useState(false);
  const [promoLines, setPromoLines] = useState(2);
  const openPromoPanel = useCallback(
    (p: VenuePromo) => {
      setPromoMode(true);
      setTimeout(() => {
        const venue = promoVenue(p);
        if (Number.isFinite(venue.latitude)) {
          openStationRef.current(venue);
          return;
        }
        sheetRef.current?.snapToIndex(0);
        selectStation(venue);
      }, 80);
    },
    [promoVenue, selectStation],
  );
  useEffect(() => {
    if (!promo || promoShown || welcomeVisible || welcomePending || locationSheetOpen || giftOpen) return;
    if (!stations.length) return;
    usePromoStore.getState().markShown();
    // A beat after the map's first frame, as for the arrival panel; sooner, the sheet drops it.
    promoTimerRef.current = setTimeout(() => openPromoPanel(promo), ARRIVAL_OPEN_DELAY_MS);
  }, [giftOpen, locationSheetOpen, openPromoPanel, promo, promoShown, stations.length, welcomePending, welcomeVisible]);

  // After renting in the app, once the venue perks question is answered or put off, the map
  // shows the rental venue's promo as the mini card at the top (once per rental), and logs it:
  // the host counts it as an impression. Its message is the host's latest alert this week, or a thanks.
  const rentalPromoFor = usePromoStore((s) => s.rentalPromoFor);
  const optInSettled =
    (venueOptIns.isFetched || venueOptIns.isError) &&
    (!venuePrompt || venueOptInLater === venuePrompt.rentalId);
  useEffect(() => {
    if (!powerBankOut || !activeRental) return;
    const locationId = activeRental.startLocationId;
    if (!locationId || rentalPromoFor === activeRental.rentalId) return;
    if (!optInSettled || !focused || welcomeVisible || returnAlerts.promptVisible) return;
    const venue = stations.find((station) => station.locationId === locationId);
    const venueName = venue?.name ?? activeRental.startTitle ?? 'this venue';
    usePromoStore.getState().showForRental(activeRental.rentalId, {
      locationId,
      venueName,
      message: venue?.promo?.message ?? `Thanks for charging at ${venueName}!`,
      sentAt: Date.now(),
    });
    tracker.track('venue_promo_shown', { source: 'rental', hasAlert: Boolean(venue?.promo) }, { locationId });
  }, [activeRental, focused, optInSettled, powerBankOut, rentalPromoFor, returnAlerts.promptVisible, stations, welcomeVisible]);

  // Once its panel is closed, the notification stays at the top of the map as a small card
  // until the promotion ends.
  const promoPanelOpen = Boolean(promoMode && promo && selectedStation?.locationId === promo.locationId);
  const showPromoCard = Boolean(promoIsFresh(promo) && promoShown && !promoPanelOpen && !welcomeVisible);
  // Another pin tapped while the host's panel is open: back to the station panel.
  useEffect(() => {
    if (promoMode && selectedStation && selectedStation.locationId !== promo?.locationId) setPromoMode(false);
  }, [promo?.locationId, promoMode, selectedStation]);
  // The card leaves once the notification is an hour old, open app or not.
  useEffect(() => {
    if (!promo) return;
    const left = promo.sentAt + PROMO_MAX_AGE_MS - Date.now();
    if (left <= 0) {
      usePromoStore.getState().clear();
      return;
    }
    const timer = setTimeout(() => usePromoStore.getState().clear(), left);
    return () => clearTimeout(timer);
  }, [promo]);

  // Seeing a venue's nearby card counts as an impression for its host.
  const cardInView =
    showCards &&
    !isLoading &&
    !isError &&
    focused &&
    !sheetOpen &&
    !giftOpen &&
    !welcomeVisible &&
    !locationSheetOpen &&
    !accountPromptOpen &&
    !accountOpen &&
    !feedback.rental;
  useNearbyCardImpression(
    cardInView ? (nearbyStations[frontCard]?.locationId ?? null) : null,
    frontCard + 1,
  );

  const onDeselect = useCallback(() => {
    setCameraFit(null);
    setPinSelectedId(null);
    setSheetIndex(-1);
    clearSelection();
    sheetRef.current?.close();
    returnSheetRef.current?.close();
  }, [clearSelection, setSheetIndex]);

  const onSheetAnimate = useCallback(
    (_fromIndex: number, toIndex: number) => {
      setSheetIndex(toIndex);
      if (toIndex < 0) {
        setCameraFit(null);
        setPinSelectedId(null);
      }
    },
    [setSheetIndex],
  );

  const onSheetChange = useCallback(
    (index: number) => {
      setSheetIndex(index);
      if (index < 0) {
        if (useMapStore.getState().selectedStation) tracker.track('station_sheet_closed');
        setCameraFit(null);
        setPinSelectedId(null);
        clearSelection();
      }
    },
    [clearSelection, setSheetIndex],
  );

  const fitReturnTarget = useCallback(
    (station: Station | null) => {
      if (!station) return;
      cameraFitToken.current += 1;
      setCameraTarget(null);
      setCameraFit({
        token: cameraFitToken.current,
        from: coords,
        to: { latitude: station.latitude, longitude: station.longitude },
      });
    },
    [coords],
  );

  /** Another card came to the front: the route follows it, and the map frames the walk there. */
  const onCardChange = (index: number) => {
    setCardIndex(index);
    const station = nearbyStations[index];
    if (!station || !coords) return;
    cameraFitToken.current += 1;
    setCameraTarget(null);
    setCameraFit({
      token: cameraFitToken.current,
      from: coords,
      to: { latitude: station.latitude, longitude: station.longitude },
      aboveCards: true,
    });
  };

  const onOpenReturnSheet = () => {
    void recordLocationFix('find_nearest');
    if (returnStations.length) {
      tracker.track('find_nearest_tapped', { target: 'return', locationShared: permission === 'granted' });
    } else {
      tracker.track('find_nearest_blocked', {
        target: 'return',
        reason: stations.length ? 'none_online' : 'no_stations',
      });
    }
    const first = returnStations[0] ?? null;
    setReturnTargetId(first?.id ?? null);
    returnSheetRef.current?.snapToIndex(0);
    fitReturnTarget(first);
  };

  const onSelectReturn = (station: Station) => {
    setReturnTargetId(station.id);
    fitReturnTarget(station);
  };

  const onReturnSheetChange = useCallback((index: number) => {
    setReturnSheetIndex(index);
    // A pin tap closes this sheet on its way to the station sheet; keep that station's framing.
    if (index < 0 && !useMapStore.getState().selectedStation) setCameraFit(null);
  }, []);

  // The sheets mount closed; a selection left in the store by an earlier map would hide the chrome with nothing open.
  useEffect(() => {
    useMapStore.getState().clearSelection();
  }, []);

  const wasOut = useRef(powerBankOut);
  useEffect(() => {
    if (!powerBankOut) returnSheetRef.current?.close();
    // A new rental lands on the map with its rental bar, not on the station it was scanned from.
    else if (!wasOut.current) onDeselect();
    wasOut.current = powerBankOut;
  }, [onDeselect, powerBankOut]);

  const onScanPress = (tile: TileFrame | null) => {
    router.push({
      pathname: '/scan',
      params: { entry: 'map', ...(tile ? { tile: tileParam(tile) } : {}) },
    });
  };

  const onLocatePress = () => {
    tracker.track('locate_me_tapped', { locationShared: permission === 'granted' });
    if (permission !== 'granted') {
      void openLocationSheet();
      return;
    }
    void (async () => {
      const next = await loadCurrentPosition();
      if (!next) return;
      setCameraFit(null);
      setCameraTarget({
        latitude: next.latitude,
        longitude: next.longitude,
      });
    })();
  };

  const onContinueLocation = async () => {
    tracker.track('location_permission_continue');
    setLocationRequesting(true);
    try {
      await requestPermission();
      setLocationSheetOpen(false);
    } finally {
      setLocationRequesting(false);
    }
  };

  const onSupport = () => {
    tracker.track('support_sms_tapped', { entry: 'map' });
    const phone = getSupportPhoneE164();
    void Linking.openURL(
      `sms:${phone}&body=${encodeURIComponent(
        'Hi CUUB Support, I need help with a station.',
      )}`,
    );
  };

  const onLogin = () => {
    setAccountOpen(false);
    router.push({ pathname: '/(auth)/phone', params: { entry: 'account' } });
  };

  const onAccountPromptCreate = () => {
    tracker.track('account_prompt_create');
    setAccountPromptOpen(false);
    void dismissAccountPrompt();
    router.push({ pathname: '/(auth)/phone', params: { entry: 'account_prompt' } });
  };

  const onAccountPromptNotNow = () => {
    tracker.track('account_prompt_dismissed');
    setAccountPromptOpen(false);
    void dismissAccountPrompt();
  };

  const onOpenAccount = () => {
    tracker.track('account_opened', { signedIn: Boolean(session) });
    setAccountOpen(true);
  };

  const onLogout = async () => {
    setAccountOpen(false);
    await signOut();
    router.replace({ pathname: '/(auth)/phone', params: { entry: 'logout' } });
  };

  const onDeleteAccount = async () => {
    const token = session?.token;
    const phone = session?.user.phone;
    if (!token) {
      await onLogout();
      return;
    }
    setDeletingAccount(true);
    try {
      await deleteAccount(token);
      tracker.track('account_deleted');
      if (phone) {
        await markPhoneDeleted(phone);
      }
      setAccountOpen(false);
      await signOut({ accountDeleted: true });
    } catch (error) {
      if (isAuthFailure(error)) {
        if (phone) {
          await markPhoneDeleted(phone);
        }
        setAccountOpen(false);
        await signOut({ accountDeleted: true });
        return;
      }
      Alert.alert(
        'Couldn’t delete account',
        authErrorMessage(
          error,
          'Account deletion is temporarily unavailable. Try again later or contact support.',
        ),
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  const onTurnOnReturnAlerts = async () => {
    setReturnAlertsBusy(true);
    try {
      await returnAlerts.turnOn();
    } finally {
      setReturnAlertsBusy(false);
    }
  };

  const onDirections = (station: Station) => {
    const url = Number.isFinite(station.latitude)
      ? `https://maps.apple.com/?daddr=${station.latitude},${station.longitude}`
      : `https://maps.apple.com/?q=${encodeURIComponent(station.name)}`;
    const where = { locationId: station.locationId };
    tracker.track('directions_tapped', {}, where);
    Alert.alert(station.name, 'Open directions to this station?', [
      {
        text: 'Not now',
        style: 'cancel',
        onPress: () => tracker.track('directions_cancelled', {}, where),
      },
      {
        text: 'Open Maps',
        onPress: () => {
          tracker.track('directions_confirmed', {}, where);
          tracker.markConverted();
          void Linking.openURL(url);
        },
      },
    ]);
  };

  if (isLoading) {
    return <LoadingState />;
  }

  if (isError) {
    return (
      <EmptyState
        title="Couldn't load stations"
        description="Check your connection and try again."
        actionLabel={isFetching ? 'Loading…' : 'Retry'}
        onAction={() => {
          tracker.track('map_retry_tapped');
          void refetch();
        }}
      />
    );
  }

  const showEmptyStations = !isLoading && !isError && stations.length === 0;
  const locationShared = permission === 'granted';
  // Don't run the map intro under the welcome overlay — play it after.
  const introEnabled = !welcomeVisible && welcomePending == null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StationMap
        stations={stations}
        userCoords={coords}
        showUserLocation={permission === 'granted'}
        introEnabled={introEnabled}
        selectedStationId={pinSelectedId}
        onSelectStation={openStation}
        onDeselect={onDeselect}
        cameraFit={cameraFit}
        cameraTarget={cameraTarget}
        routeTo={permission === 'granted' ? routeTo : null}
        coveredBottom={nearestBarHeight(insets.bottom) + (showCards ? NEARBY_CARDS_LIFT : 0)}
      />

      <MapTopBlur />

      {showEmptyStations ? (
        <View style={styles.emptyBanner} pointerEvents="box-none">
          <View style={styles.emptyCard}>
            <Text variant="subtitle">No stations nearby yet</Text>
            <Text muted variant="caption" style={styles.emptyCopy}>
              Check your connection or try again as the CUUB network expands.
            </Text>
            <Text
              variant="caption"
              color={colors.primary}
              onPress={() => {
                void refetch();
              }}
            >
              {isFetching ? 'Loading…' : 'Retry'}
            </Text>
          </View>
        </View>
      ) : null}

      {!sheetOpen ? (
        <>
          <ProfileButton onPress={onOpenAccount} />
          <SupportButton onPress={onSupport} />
          <EnableLocationButton
            locationShared={locationShared}
            onPress={onLocatePress}
            lift={showCards ? NEARBY_CARDS_LIFT : 0}
          />
          {showCards && coords ? (
            <NearbyStationCards
              stations={nearbyStations}
              userCoords={coords}
              index={frontCard}
              onIndexChange={onCardChange}
              onOpen={(station) => openStation(station, { entry: 'card' })}
            />
          ) : null}
          {powerBankOut && activeRental ? (
            <RentalBar startedAt={activeRental.startedAt} onPress={onOpenReturnSheet} />
          ) : (
            <UnlockBar onPress={onScanPress} />
          )}
        </>
      ) : null}


      <WelcomeOverlay
        visible={welcomeVisible}
        variant={welcomeVariant}
        onFinished={onWelcomeFinished}
      />

      {giftOpen && gift ? <GiftCelebration gift={gift} onDone={dismissGift} /> : null}

      <LocationPermissionSheet
        visible={locationSheetOpen}
        loading={locationRequesting}
        onContinue={() => {
          void onContinueLocation();
        }}
      />

      <ReturnAlertsSheet
        visible={
          returnAlerts.promptVisible &&
          focused &&
          !sheetOpen &&
          !welcomeVisible &&
          !locationSheetOpen &&
          !accountPromptOpen &&
          !accountOpen
        }
        loading={returnAlertsBusy}
        onTurnOn={() => {
          void onTurnOnReturnAlerts();
        }}
        onNotNow={() => {
          void returnAlerts.turnOff();
        }}
      />

      <VenueOptInSheet
        prompt={venuePrompt}
        visible={
          Boolean(venuePrompt) &&
          powerBankOut &&
          venueOptInLater !== venuePrompt?.rentalId &&
          !returnAlerts.promptVisible &&
          focused &&
          !sheetOpen &&
          !welcomeVisible &&
          !locationSheetOpen &&
          !accountPromptOpen &&
          !accountOpen
        }
        saving={answerVenueOptIn.isPending}
        error={answerVenueOptIn.isError ? 'Couldn’t save that. Try again.' : null}
        onDone={(interests) => {
          if (!venuePrompt) return;
          // At least one interest picked is the yes; none is a "not now", asked again next rental.
          answerVenueOptIn.mutate(
            interests.length > 0
              ? {
                  action: 'OPT_IN',
                  locationId: venuePrompt.locationId,
                  consentVersion: venuePrompt.consentVersion,
                  interests,
                  rentalId: venuePrompt.rentalId,
                }
              : { action: 'DECLINED', locationId: venuePrompt.locationId, rentalId: venuePrompt.rentalId },
            {
              // The wording changed since it was shown: fetch the new words and ask again.
              onError: () => void venueOptIns.refetch(),
            },
          );
        }}
        onLater={() => setVenueOptInLater(venuePrompt?.rentalId ?? null)}
      />

      <RentalFeedbackSheet
        rental={feedback.rental}
        visible={
          Boolean(feedback.rental) &&
          !activeRental &&
          focused &&
          !sheetOpen &&
          !welcomeVisible &&
          !locationSheetOpen &&
          !accountPromptOpen &&
          !accountOpen
        }
        onSubmit={feedback.submit}
        onClose={feedback.close}
      />

      <CreateAccountSheet
        visible={accountPromptOpen}
        onCreateAccount={onAccountPromptCreate}
        onNotNow={onAccountPromptNotNow}
      />

      <AccountModal
        visible={accountOpen}
        signedIn={Boolean(session)}
        phone={session?.user.phone ?? ''}
        name={session?.user.name ?? null}
        profileComplete={session?.user.profileComplete ?? true}
        onCompleteProfile={() => {
          setAccountOpen(false);
          router.push(profileHref({ trigger: 'account' }));
        }}
        membership={
          <MembershipSection
            onBecomeMember={() => {
              setAccountOpen(false);
              router.push(
                (session?.user.profileComplete
                  ? membershipPath({ trigger: 'account' })
                  : profileHref({ trigger: 'account', next: membershipPath({ trigger: 'account' }) })) as Href,
              );
            }}
            onViewHistory={() => {
              setAccountOpen(false);
              router.push('/history' as Href);
            }}
          />
        }
        venueTexts={
          <VenueTextsSection
            venues={venueOptIns.data?.venues ?? []}
            stopping={stoppingVenue}
            onStop={(locationId) => {
              setStoppingVenue(locationId);
              answerVenueOptIn.mutate(
                { action: 'OPT_OUT', locationId },
                { onSettled: () => setStoppingVenue(null) },
              );
            }}
          />
        }
        deleting={deletingAccount}
        onClose={() => setAccountOpen(false)}
        onLogin={onLogin}
        onLogout={() => {
          void onLogout();
        }}
        onDeleteAccount={() => {
          void onDeleteAccount();
        }}
      />

      {promo ? (
        // Counts the message's lines at the panel's width, so the panel opens at the right height.
        <Text
          pointerEvents="none"
          style={[PROMO_MESSAGE_TEXT, styles.promoMeasure, { width: windowWidth - 40 }]}
          onTextLayout={(e) => setPromoLines(e.nativeEvent.lines.length)}
        >
          {promo.message}
        </Text>
      ) : null}

      {showPromoCard && promo ? (
        <PromoMiniCard
          promo={promo}
          onMap={Number.isFinite(promoVenue(promo).latitude)}
          onOpen={() => openPromoPanel(promo)}
          onDirections={() => onDirections(promoVenue(promo))}
        />
      ) : null}

      <StationBottomSheet
        ref={sheetRef}
        station={selectedStation}
        userCoords={coords}
        promo={promoPanelOpen ? promo : null}
        promoLines={promoLines}
        onClose={() => {
          setPromoMode(false);
          clearSelection();
        }}
        onChangeIndex={onSheetChange}
        onAnimate={onSheetAnimate}
        onDirections={onDirections}
        onScan={onScanPress}
        rentalStartedAt={powerBankOut ? activeRental?.startedAt : null}
        onRentalPress={() => {
          sheetRef.current?.close();
          onOpenReturnSheet();
        }}
      />

      <ReturnBottomSheet
        ref={returnSheetRef}
        rental={activeRental ?? null}
        options={returnOptions}
        selectedId={returnTarget?.id ?? null}
        onSelect={onSelectReturn}
        onDirections={onDirections}
        onChangeIndex={onReturnSheetChange}
        onAnimate={(_from, to) => setReturnSheetIndex(to)}
      />

      <ChargingGlow visible={powerBankOut && phoneBattery.pluggedIn} />
    </View>
  );
}

const styles = StyleSheet.create({
  promoMeasure: {
    position: 'absolute',
    left: -10000,
    top: 0,
    opacity: 0,
  },
  emptyBanner: {
    position: 'absolute',
    left: spacing[5],
    right: spacing[5],
    bottom: 120,
    zIndex: 12,
  },
  emptyCard: {
    backgroundColor: colors.elevated,
    borderRadius: 16,
    padding: spacing[4],
    gap: spacing[2],
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  emptyCopy: {
    lineHeight: 18,
  },
});
