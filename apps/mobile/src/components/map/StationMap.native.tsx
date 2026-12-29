import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { stationPanelHeight } from '@/components/sheets/panelSize';
import { Dimensions, Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  Camera,
  CircleLayer,
  Images,
  LineLayer,
  MapView,
  MarkerView,
  Models,
  ShapeSource,
  SymbolLayer,
  UserLocation,
  type MapState,
} from '@rnmapbox/maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Station, Coordinates } from '@/types/station';
import { configureMapbox, getMapboxTokenStatus } from '@/lib/mapbox';
import { fetchWalkingRoute } from '@/features/map/fetchWalkingRoute';
import { rentableStations } from '@/features/stations/rentable';
import { walkingLabel, walkingMinutes } from '@/features/map/walking';
import { map as mapTokens, colors } from '@/theme';
import { ROUTE_GRADIENT_STOPS, stationsToGeoJSON } from '@cuub/core';
import { STATION_ICONS } from './stationIcons';
import {
  STATION_MODELS,
  STATION_SHADOW_STYLE,
  StationBoxLayers,
  type StationBoxLayersHandle,
  useRoadHeadings,
} from './stationBoxes';
import { groupedFeatures, groupLevel, groupStations } from './stationGroups';
import { StationMarker } from './StationMarker';
import { Text } from '@/components/ui';

/**
 * Isometric view: tilted so the three axes look equally long, and turned 45° so street
 * grids run diagonally.
 */
const tilt = 54.7356;
const ISO_HEADING = 45;
/**
 * Isometric also means no perspective, but Mapbox only offers that (its orthographic
 * camera) below 15° of tilt. Its lens is fixed too, covering the view's height. So the map
 * is laid out this many times taller than the screen with only the middle showing, which
 * works like a telephoto lens and flattens most of the perspective.
 */
const LENS = 3;

/** The isometric angle (45, 135, 225 or 315) closest to `heading`. */
function nearestIsoHeading(heading: number): number {
  return ((Math.round((heading - ISO_HEADING) / 90) * 90 + ISO_HEADING) % 360 + 360) % 360;
}

/** RN hit-targets only when zoomed in — so taps on groups can expand first. */
const HIT_TARGET_MIN_ZOOM = 14.5;
export type CameraFitRequest = {
  /** Bump to re-run the same fit (e.g. tapping Nearest again). */
  token: number;
  /** Shown on the left (user). */
  from: Coordinates | null;
  /** Shown on the right (station). */
  to: Coordinates;
  /**
   * Pan only — keep current zoom/heading/pitch.
   * Used when tapping a non-nearest station pin.
   */
  preserveZoom?: boolean;
  /**
   * Frame both points between the top buttons and the bottom chrome, without turning the map.
   * Used by the nearby station cards, which leave most of the map showing.
   */
  aboveCards?: boolean;
};

type StationMapProps = {
  stations: Station[];
  userCoords: Coordinates | null;
  /** Show the Mapbox puck once iOS location is granted (even before coords resolve). */
  showUserLocation?: boolean;
  /**
   * When false (e.g. welcome overlay), hold the home intro.
   * Flipping to true starts the user → closest stations zoom.
   */
  introEnabled?: boolean;
  selectedStationId?: string | null;
  onSelectStation: (station: Station) => void;
  onDeselect?: () => void;
  cameraTarget?: Coordinates | null;
  cameraZoom?: number;
  /** Fit camera with user left / station right (Nearest CUUB). */
  cameraFit?: CameraFitRequest | null;
  /** Walking route from the user, with the walking time above the station: the open one, else the nearest. */
  routeTo?: Coordinates | null;
  /** Height of the bar and cards over the bottom of the map. */
  coveredBottom?: number;
};

/** Lifts the walking pill clear of the (selected, 1.2x) station box it sits above. */
const WALK_PILL_LIFT = 64;
const walkIcon = require('@cuub/assets/map/walk.png');

function WalkingPill({ minutes }: { minutes: number }) {
  return (
    <View pointerEvents="none" style={styles.walkPillWrap}>
      <View style={styles.walkPill}>
        <Image source={walkIcon} style={styles.walkPillIcon} />
        <Text style={styles.walkPillText}>{walkingLabel(minutes)}</Text>
      </View>
    </View>
  );
}

/** Every label layer in Mapbox dark-v11. */
const BASEMAP_LABEL_LAYERS = [
  'road-label-simple',
  'waterway-label',
  'natural-line-label',
  'natural-point-label',
  'water-line-label',
  'water-point-label',
  'poi-label',
  'airport-label',
  'settlement-subdivision-label',
  'settlement-minor-label',
  'settlement-major-label',
  'state-label',
  'country-label',
  'continent-label',
];
const HIDDEN = { visibility: 'none' as const };

/** Light to dark blue from the user to the station, as on the web map. */
const ROUTE_GRADIENT: any = [
  'interpolate',
  ['linear'],
  ['line-progress'],
  ...ROUTE_GRADIENT_STOPS.flat(),
];
const PUCK_FILL = '#1F69E1';
const PITCH_MAP = { circlePitchAlignment: 'map' as const };
const PULSE_BEAT_MS = 1800;
const PULSE_CORE = 11;
const PULSE_SPREAD = 22;
const NO_TRANS = { duration: 0, delay: 0 };

function MapAlignedUserPuck({
  coordinate,
}: {
  coordinate: [number, number];
}) {
  const [pulse, setPulse] = useState({ beat: 0, t: 0 });

  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => {
      const elapsed = Date.now() - started;
      setPulse({
        beat: Math.floor(elapsed / PULSE_BEAT_MS),
        t: (elapsed % PULSE_BEAT_MS) / PULSE_BEAT_MS,
      });
    }, 50);
    return () => clearInterval(id);
  }, []);

  const pulseStyle = (layerBeat: 0 | 1) => {
    const active = pulse.beat % 2 === layerBeat;
    if (!active) {
      return {
        ...PITCH_MAP,
        circleRadius: PULSE_CORE + PULSE_SPREAD,
        circleColor: PUCK_FILL,
        circleOpacity: 0,
        circleRadiusTransition: NO_TRANS,
        circleOpacityTransition: NO_TRANS,
      };
    }

    const t = pulse.t;
    const snap = t < 0.06;
    return {
      ...PITCH_MAP,
      circleRadius: PULSE_CORE + t * PULSE_SPREAD,
      circleColor: PUCK_FILL,
      circleOpacity: 0.42 * (1 - t),
      circleRadiusTransition: snap ? NO_TRANS : { duration: 80, delay: 0 },
      circleOpacityTransition: snap ? NO_TRANS : { duration: 80, delay: 0 },
    };
  };

  const lng = coordinate[0];
  const lat = coordinate[1];
  const shape = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(() => {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      return { type: 'FeatureCollection', features: [] };
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'Point', coordinates: [lng, lat] },
        },
      ],
    };
  }, [lng, lat]);

  if (shape.features.length === 0) return null;

  // Insert under stations via belowLayerID — avoids aboveLayerID races when
  // the route mounts/unmounts.
  return (
    <ShapeSource id="cuub-user-puck" shape={shape}>
      <CircleLayer
        id="cuubPuckPulseA"
        belowLayerID="station-box-shadows"
        style={pulseStyle(0)}
      />
      <CircleLayer
        id="cuubPuckPulseB"
        aboveLayerID="cuubPuckPulseA"
        style={pulseStyle(1)}
      />
      <CircleLayer
        id="cuubPuckCore"
        aboveLayerID="cuubPuckPulseB"
        style={{
          ...PITCH_MAP,
          circleRadius: 11,
          circleColor: PUCK_FILL,
          circleStrokeColor: '#FFFFFF',
          circleStrokeWidth: 3,
        }}
      />
    </ShapeSource>
  );
}

/** The home intro frames the user plus this many of the closest stations. */
const INTRO_NEAREST_STATIONS = 3;

/** Closest stations to the user, ones that can rent right now first (as the nearby cards pick). */
function nearestStations(user: Coordinates, stations: Station[], count: number): Station[] {
  const byDistance = [...stations].sort((a, b) => distanceMeters(user, a) - distanceMeters(user, b));
  const usable = new Set(rentableStations(stations));
  return [
    ...byDistance.filter((s) => usable.has(s)),
    ...byDistance.filter((s) => !usable.has(s)),
  ].slice(0, count);
}

function boundsForUserAndStations(
  userCoords: Coordinates | null,
  stations: Station[],
): { ne: [number, number]; sw: [number, number] } | null {
  if (!userCoords && !stations.length) return null;

  let minLat = userCoords?.latitude ?? stations[0]!.latitude;
  let maxLat = minLat;
  let minLng = userCoords?.longitude ?? stations[0]!.longitude;
  let maxLng = minLng;

  if (userCoords) {
    minLat = maxLat = userCoords.latitude;
    minLng = maxLng = userCoords.longitude;
  }

  for (const station of stations) {
    minLat = Math.min(minLat, station.latitude);
    maxLat = Math.max(maxLat, station.latitude);
    minLng = Math.min(minLng, station.longitude);
    maxLng = Math.max(maxLng, station.longitude);
  }

  const pad = 0.002;
  if (maxLat - minLat < pad) {
    minLat -= pad / 2;
    maxLat += pad / 2;
  }
  if (maxLng - minLng < pad) {
    minLng -= pad / 2;
    maxLng += pad / 2;
  }

  return {
    ne: [maxLng, maxLat],
    sw: [minLng, minLat],
  };
}

/** Framing a station next door shouldn't zoom in closer than this, in metres. */
const MIN_CARD_SPAN_M = 150;

/** Bounds around two points, grown about their middle to at least `span` metres each way. */
function atLeastSpan(a: Coordinates, b: Coordinates, span: number) {
  const lat = (a.latitude + b.latitude) / 2;
  const lng = (a.longitude + b.longitude) / 2;
  const degrees = span / 111320;
  const halfLat = Math.max(Math.abs(a.latitude - b.latitude), degrees) / 2;
  const halfLng =
    Math.max(Math.abs(a.longitude - b.longitude), degrees / Math.cos((lat * Math.PI) / 180)) / 2;
  return {
    ne: [lng + halfLng, lat + halfLat] as [number, number],
    sw: [lng - halfLng, lat - halfLat] as [number, number],
  };
}

function introPadding(insetTop: number, overscan: number, coveredBottom: number) {
  const { width: screenW, height: screenH } = Dimensions.get('window');
  return {
    paddingTop: Math.max(insetTop, 12) + 72 + overscan,
    paddingBottom: Math.max(Math.round(screenH * 0.22), 120, coveredBottom + 28) + overscan,
    paddingLeft: Math.max(Math.round(screenW * 0.08), 40),
    paddingRight: Math.max(Math.round(screenW * 0.08), 40),
  };
}

const FALLBACK_CENTER: Coordinates = {
  latitude: mapTokens.defaultCenter.latitude,
  longitude: mapTokens.defaultCenter.longitude,
};

const EARTH_RADIUS_M = 6371000;
/** Avoid over-zooming when user and station are nearly on top of each other. */
const MIN_FIT_DISTANCE_M = 80;

const TOKEN_MESSAGES = {
  missing:
    'Add EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN to your .env file, then restart with npx expo start -c.',
  placeholder:
    'Your .env still has the placeholder token (pk.your_mapbox...). Replace it with your real Mapbox public token, save the file, then restart Metro.',
  invalid:
    'EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN looks invalid. It should start with pk. and be a full Mapbox public token.',
} as const;

function toRad(degrees: number) {
  return (degrees * Math.PI) / 180;
}

function toDeg(radians: number) {
  return (radians * 180) / Math.PI;
}

/** Compass bearing from `from` → `to`, degrees clockwise from north. */
function bearingDegrees(from: Coordinates, to: Coordinates): number {
  const φ1 = toRad(from.latitude);
  const φ2 = toRad(to.latitude);
  const Δλ = toRad(to.longitude - from.longitude);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x =
    Math.cos(φ1) * Math.sin(φ2) -
    Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function distanceMeters(from: Coordinates, to: Coordinates): number {
  const dLat = toRad(to.latitude - from.latitude);
  const dLon = toRad(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.latitude)) *
      Math.cos(toRad(to.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

/** Zoom so `distanceMeters` spans a centered slice of the horizontal content width. */
function zoomForHorizontalSpan(
  spanMeters: number,
  latitude: number,
  availableWidthPx: number,
): number {
  // ~42% of width → breathing room vs edge-to-edge framing.
  const usableWidth = Math.max(availableWidthPx * 0.42, 120);
  const metersPerPixel = Math.max(spanMeters, MIN_FIT_DISTANCE_M) / usableWidth;
  const zoom = Math.log2(
    (156543.03392 * Math.cos(toRad(latitude))) / metersPerPixel,
  );
  return Math.max(3, Math.min(17, zoom));
}

export function StationMap({
  stations,
  userCoords,
  showUserLocation = false,
  introEnabled = true,
  selectedStationId,
  onSelectStation,
  onDeselect,
  cameraTarget,
  cameraZoom,
  cameraFit,
  routeTo,
  coveredBottom = 0,
}: StationMapProps) {
  const cameraRef = useRef<Camera>(null);
  const mapRef = useRef<MapView>(null);
  const handledPressRef = useRef(false);
  const hitTargetsEnabledRef = useRef(false);
  /** One-shot home intro: user-centered → user + closest stations. */
  const introPlayedRef = useRef(false);
  /** True after the initial center-on-user frame (zoom-out may still be pending). */
  const introCenteredRef = useRef(false);
  /** Live camera — used so locate/pan stops don't let Mapbox invent zoom/heading/pitch. */
  const liveCameraRef = useRef<{ zoom: number; heading: number }>({
    zoom: mapTokens.defaultZoom,
    heading: ISO_HEADING,
  });
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  /** Hidden map above the screen, and the same again below it. */
  const overscan = (screenH * (LENS - 1)) / 2;
  const tokenStatus = getMapboxTokenStatus();
  /** Keyed by route so a line (and its walking time) never shows at a station it wasn't fetched for. */
  const [fetchedRoute, setFetchedRoute] = useState<{
    key: string;
    feature: GeoJSON.Feature<GeoJSON.LineString>;
  } | null>(null);
  const [hitTargetsEnabled, setHitTargetsEnabled] = useState(false);
  const [livePuck, setLivePuck] = useState<[number, number] | null>(null);

  /** Whole zoom level the stations are grouped for. */
  const [level, setLevel] = useState(() =>
    groupLevel(userCoords ? mapTokens.stationZoom : mapTokens.defaultZoom),
  );
  const levels = useMemo(() => groupStations(stations), [stations]);
  const geojson = useMemo(
    () =>
      groupedFeatures(
        stationsToGeoJSON(stations, selectedStationId ?? null).features as GeoJSON.Feature<GeoJSON.Point>[],
        levels,
        level,
        selectedStationId ?? null,
      ),
    [stations, selectedStationId, levels, level],
  );

  const { headings, onCameraMoved } = useRoadHeadings(mapRef, stations, overscan);
  const boxesRef = useRef<StationBoxLayersHandle>(null);

  useEffect(() => {
    configureMapbox();
  }, []);

  useEffect(() => {
    if (!selectedStationId) return;
    introPlayedRef.current = true;
    introCenteredRef.current = true;
  }, [selectedStationId]);

  const route = routeTo && userCoords ? { from: userCoords, to: routeTo } : null;
  // Rounded to ~10 m so small location updates don't refetch the same route.
  const routeKey = route
    ? [route.from.latitude, route.from.longitude, route.to.latitude, route.to.longitude]
        .map((n) => n.toFixed(4))
        .join(',')
    : null;
  const routeRef = useRef(route);
  routeRef.current = route;

  useEffect(() => {
    const request = routeRef.current;
    if (!request || !routeKey) {
      setFetchedRoute(null);
      return;
    }

    let cancelled = false;
    void (async () => {
      const feature = await fetchWalkingRoute(request.from, request.to);
      if (cancelled) return;
      setFetchedRoute({ key: routeKey, feature });
    })();

    return () => {
      cancelled = true;
    };
  }, [routeKey]);

  const routeLine = fetchedRoute && fetchedRoute.key === routeKey ? fetchedRoute.feature : null;
  const walkMinutes = routeLine && route ? walkingMinutes(routeLine, route.from, route.to) : null;

  useEffect(() => {
    if (!cameraFit) return;

    introPlayedRef.current = true;
    introCenteredRef.current = true;

    const station = cameraFit.to;
    const user = cameraFit.from;
    if (cameraFit.aboveCards && user) {
      cameraRef.current?.setCamera({
        bounds: atLeastSpan(user, station, MIN_CARD_SPAN_M),
        padding: introPadding(insets.top, overscan, coveredBottom),
        pitch: tilt,
        heading: nearestIsoHeading(liveCameraRef.current.heading),
        animationDuration: 650,
        animationMode: 'easeTo',
      });
      return;
    }

    const { width: screenW, height: screenH } = Dimensions.get('window');
    // Keep pins in the map area above the station panel.
    // The panel leaves only a strip of map, so the framing hugs it.
    const paddingTop = Math.max(insets.top, 12) + 24;
    const paddingBottom = stationPanelHeight(screenH, insets.bottom) + 26;
    const paddingX = 72;
    const padding = {
      paddingTop: paddingTop + overscan,
      paddingBottom: paddingBottom + overscan,
      paddingLeft: paddingX,
      paddingRight: paddingX,
    };

    // Pin tap (non-nearest): pan only so the station sits above the sheet.
    if (cameraFit.preserveZoom || !user) {
      if (cameraFit.preserveZoom) {
        const { zoom, heading } = liveCameraRef.current;
        cameraRef.current?.setCamera({
          centerCoordinate: [station.longitude, station.latitude],
          zoomLevel: zoom,
          heading,
          pitch: tilt,
          padding,
          animationDuration: 650,
          animationMode: 'easeTo',
        });
        return;
      }

      cameraRef.current?.setCamera({
        centerCoordinate: [station.longitude, station.latitude],
        zoomLevel: mapTokens.stationZoom,
        heading: ISO_HEADING,
        pitch: tilt,
        padding,
        animationDuration: 650,
        animationMode: 'flyTo',
      });
      return;
    }

    // The isometric angle that puts the station right of and below the user: any higher and
    // its walking time, which floats above the box, would not fit in the strip of map.
    const heading = nearestIsoHeading(bearingDegrees(user, station) - 135);
    const mid = {
      latitude: (user.latitude + station.latitude) / 2,
      longitude: (user.longitude + station.longitude) / 2,
    };
    const zoom = zoomForHorizontalSpan(
      distanceMeters(user, station),
      mid.latitude,
      screenW - paddingX * 2,
    );

    cameraRef.current?.setCamera({
      centerCoordinate: [mid.longitude, mid.latitude],
      zoomLevel: zoom,
      heading,
      pitch: tilt,
      padding,
      animationDuration: 650,
      animationMode: 'flyTo',
    });
    // coveredBottom is read as it was when the fit was asked for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraFit, insets.top, overscan]);

  useEffect(() => {
    if (!cameraTarget) return;
    // Locate: pan to puck only — keep zoom/heading, always `tilt`.
    const { zoom, heading } = liveCameraRef.current;
    cameraRef.current?.setCamera({
      centerCoordinate: [cameraTarget.longitude, cameraTarget.latitude],
      zoomLevel: cameraZoom ?? zoom,
      heading,
      pitch: tilt,
      padding: {
        paddingTop: 0,
        paddingBottom: 0,
        paddingLeft: 0,
        paddingRight: 0,
      },
      animationDuration: 650,
      animationMode: 'easeTo',
    });
  }, [cameraTarget, cameraZoom]);

  // Hold/reset intro while welcome (or similar) covers the map.
  useEffect(() => {
    if (!introEnabled) {
      introPlayedRef.current = false;
      introCenteredRef.current = false;
    }
  }, [introEnabled]);

  /**
   * Home load: frame the puck first, then after 1s fly out so the user +
   * the closest stations fit the viewport.
   * Waits for `introEnabled` so login welcome doesn't hide the animation.
   * Zoom-out is only marked complete when it fires — so a stations refetch
   * mid-timer can reschedule instead of skipping the fly-out forever.
   */
  useEffect(() => {
    if (!introEnabled) return;
    if (introPlayedRef.current) return;
    if (!userCoords || !stations.length) return;
    if (cameraFit) return;

    const padding = introPadding(insets.top, overscan, coveredBottom);

    if (!introCenteredRef.current) {
      introCenteredRef.current = true;
      cameraRef.current?.setCamera({
        centerCoordinate: [userCoords.longitude, userCoords.latitude],
        zoomLevel: mapTokens.stationZoom,
        pitch: tilt,
        heading: ISO_HEADING,
        animationDuration: 0,
        animationMode: 'moveTo',
      });
    }

    const timer = setTimeout(() => {
      const bounds = boundsForUserAndStations(
        userCoords,
        nearestStations(userCoords, stations, INTRO_NEAREST_STATIONS),
      );
      if (!bounds) return;

      introPlayedRef.current = true;
      cameraRef.current?.setCamera({
        bounds,
        padding,
        pitch: tilt,
        heading: ISO_HEADING,
        animationDuration: 1400,
        animationMode: 'flyTo',
      });
    }, 1000);

    return () => clearTimeout(timer);
  }, [introEnabled, userCoords, stations, cameraFit, insets.top, overscan, coveredBottom]);

  const defaultCenter = useMemo(() => {
    const c = userCoords ?? FALLBACK_CENTER;
    return [c.longitude, c.latitude] as [number, number];
  }, [userCoords]);

  const onSelectStationRef = useRef(onSelectStation);
  onSelectStationRef.current = onSelectStation;

  const stationsByIdRef = useRef<Map<string, Station>>(new Map());
  const stationsById = useMemo(() => {
    const map = new Map<string, Station>();
    for (const station of stations) {
      map.set(String(station.id), station);
    }
    return map;
  }, [stations]);
  stationsByIdRef.current = stationsById;

  const markHandled = useCallback(() => {
    handledPressRef.current = true;
    // Mapbox may still deliver MapView onPress after a marker tap.
    setTimeout(() => {
      handledPressRef.current = false;
    }, 120);
  }, []);

  const onShapePress = useCallback(
    (event: { features: GeoJSON.Feature[] }) => {
      if (handledPressRef.current) return;
      // Zoomed in, lone stations have RN hit-targets, so only groups are left to handle.
      const feature = hitTargetsEnabledRef.current
        ? event.features?.find((f) => f.properties?.expand_zoom != null)
        : event.features?.[0];
      const props = feature?.properties;
      if (!props) return;

      if (props.expand_zoom != null) {
        markHandled();
        cameraRef.current?.setCamera({
          centerCoordinate: [props.expand_lng, props.expand_lat],
          zoomLevel: props.expand_zoom,
          pitch: tilt,
          animationDuration: 400,
          animationMode: 'easeTo',
        });
        return;
      }

      const station = stationsByIdRef.current.get(String(props.id));
      if (station) {
        markHandled();
        onSelectStationRef.current(station);
      }
    },
    [markHandled],
  );

  const onStationPress = useCallback(
    (station: Station) => {
      markHandled();
      onSelectStationRef.current(station);
    },
    [markHandled],
  );

  const onMapPress = useCallback(() => {
    if (handledPressRef.current) return;
    onDeselect?.();
  }, [onDeselect]);

  const onCameraChanged = useCallback((state: MapState) => {
    liveCameraRef.current = {
      zoom: state.properties.zoom,
      heading: state.properties.heading,
    };
    boxesRef.current?.setZoom(state.properties.zoom);
    setLevel(groupLevel(state.properties.zoom));
    onCameraMoved(state.properties.zoom);
    const enabled = state.properties.zoom >= HIT_TARGET_MIN_ZOOM;
    if (enabled === hitTargetsEnabledRef.current) return;
    hitTargetsEnabledRef.current = enabled;
    setHitTargetsEnabled(enabled);
  }, [onCameraMoved]);

  const stationHitTargets = useMemo(() => {
    if (!hitTargetsEnabled) return null;
    // Grouped stations have none: a tap on the group reaches onShapePress and zooms in.
    const alone = new Set(
      geojson.features
        .filter(({ properties: p }) => p?.expand_zoom == null)
        .map(({ properties: p }) => String(p?.id)),
    );
    return stations.filter(({ id }) => alone.has(String(id))).map((station) => (
      <MarkerView
        key={station.id}
        coordinate={[station.longitude, station.latitude]}
        // The box stands on the station's point, so most of the target is above it.
        anchor={{ x: 0.5, y: 0.85 }}
        allowOverlap
        allowOverlapWithPuck
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={station.name}
          // onPress (not onPressIn): ignores drags that start on a pin.
          onPress={() => onStationPress(station)}
          hitSlop={4}
          style={styles.stationHit}
        />
      </MarkerView>
    ));
  }, [geojson, hitTargetsEnabled, onStationPress, stations]);

  if (!tokenStatus.ok) {
    return (
      <View style={[styles.fill, styles.fallback]}>
        <Text variant="title" center>
          Mapbox token required
        </Text>
        <Text muted center style={{ marginTop: 8, paddingHorizontal: 24 }}>
          {TOKEN_MESSAGES[tokenStatus.reason]}
        </Text>
        <View style={styles.pinPreview}>
          {stations.slice(0, 3).map((station) => (
            <StationMarker
              key={station.id}
              available={station.batteriesAvailable}
              selected={station.id === selectedStationId}
              onPress={() => onSelectStation(station)}
            />
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.fill, styles.lens]}>
    <MapView
      ref={mapRef}
      style={[styles.lensMap, { top: -overscan, height: screenH + 2 * overscan }]}
      styleURL={mapTokens.styleURL}
      logoEnabled
      logoPosition={{ bottom: overscan + 8, left: 8 }}
      attributionEnabled
      attributionPosition={{ bottom: overscan + 8, right: 8 }}
      compassEnabled={false}
      scaleBarEnabled={false}
      pitchEnabled={false}
      onPress={onMapPress}
      onCameraChanged={onCameraChanged}
    >
      <Camera
        ref={cameraRef}
        defaultSettings={{
          centerCoordinate: defaultCenter,
          // Start close on the puck; intro effect flies out to the closest stations.
          zoomLevel: userCoords
            ? mapTokens.stationZoom
            : mapTokens.defaultZoom,
          pitch: tilt,
          heading: ISO_HEADING,
        }}
      />

      {/* No street, place or POI names, like the website's map. */}
      {BASEMAP_LABEL_LAYERS.map((id) => (
        <SymbolLayer key={id} id={id} existing style={HIDDEN} />
      ))}

      <Images images={STATION_ICONS} />
      <Models models={STATION_MODELS} />

      {showUserLocation ? (
        <UserLocation
          visible={false}
          animated
          onUpdate={(location) => {
            setLivePuck([
              location.coords.longitude,
              location.coords.latitude,
            ]);
          }}
        />
      ) : null}

      {/*
        Stations first (stable anchor). Then puck below them. Then route
        below puck. Final stack: path → puck → stations.
        Nearest pin uses the same unclustered-point layer as every other pin.
      */}
      <ShapeSource
        id="stations"
        shape={geojson}
        onPress={onShapePress}
        hitbox={{ width: 44, height: 44 }}
      >
        <CircleLayer
          id="station-box-shadows"
          style={STATION_SHADOW_STYLE}
        />
        <StationBoxLayers
          ref={boxesRef}
          headings={headings}
          initialZoom={liveCameraRef.current.zoom}
        />
        {/* Flat icons: invisible, kept as the tap targets when zoomed out. */}
        <SymbolLayer
          id="unclustered-point"
          style={{
            iconImage: [
              'match',
              [
                'min',
                6,
                ['to-number', ['coalesce', ['get', 'filled_slots'], 6]],
              ],
              0,
              'station-icon-0',
              1,
              'station-icon-1',
              2,
              'station-icon-2',
              3,
              'station-icon-3',
              4,
              'station-icon-4',
              5,
              'station-icon-5',
              6,
              'station-icon-6',
              'station-icon-6',
            ],
            iconSize: ['case', ['==', ['get', 'selected'], 1], 1.2, 1],
            iconOpacity: 0,
            iconAllowOverlap: true,
            iconIgnorePlacement: true,
            iconAnchor: 'bottom',
          }}
        />
      </ShapeSource>

      {showUserLocation && (livePuck || userCoords) ? (
        <MapAlignedUserPuck
          coordinate={
            livePuck ?? [userCoords!.longitude, userCoords!.latitude]
          }
        />
      ) : null}

      {routeLine ? (
        <ShapeSource id="nearest-route" shape={routeLine} lineMetrics>
          <LineLayer
            id="nearest-route-line"
            belowLayerID={
              showUserLocation && (livePuck || userCoords)
                ? 'cuubPuckPulseA'
                : 'station-box-shadows'
            }
            style={{
              lineCap: 'round',
              lineJoin: 'round',
              lineWidth: 9,
              lineGradient: ROUTE_GRADIENT,
            }}
          />
        </ShapeSource>
      ) : null}

      {/* RN press targets — same touch path as the Nearest button (not Mapbox hit-test). */}
      {stationHitTargets}

      {route && walkMinutes != null ? (
        <MarkerView
          coordinate={[route.to.longitude, route.to.latitude]}
          anchor={{ x: 0.5, y: 1 }}
          allowOverlap
          allowOverlapWithPuck
        >
          <WalkingPill minutes={walkMinutes} />
        </MarkerView>
      ) : null}
    </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  lens: { overflow: 'hidden' },
  lensMap: { position: 'absolute', left: 0, right: 0 },
  fallback: {
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinPreview: {
    marginTop: 28,
    flexDirection: 'row',
    gap: 20,
  },
  stationHit: {
    width: 44,
    height: 56,
  },
  walkPillWrap: {
    paddingBottom: WALK_PILL_LIFT,
  },
  walkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#BBBBBB',
    borderWidth: 1,
    borderColor: '#DADADA',
    borderRadius: 999,
    paddingLeft: 8,
    paddingRight: 10,
    paddingVertical: 4,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  walkPillText: {
    color: '#000000',
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '700',
  },
  walkPillIcon: {
    width: 16,
    height: 16,
    tintColor: '#000000',
  },
});
