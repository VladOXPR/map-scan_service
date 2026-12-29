import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { Dimensions, Image } from 'react-native';
import { ModelLayer, type MapView } from '@rnmapbox/maps';
import type { Station } from '@/types/station';
import { STATION_STREETS } from './stationStreets';

const STATION_BOX: number = require('../../../assets/map/station.glb');
const STATION_BOX_TINY: number = require('../../../assets/map/station-tiny.glb');

/**
 * Metro serves assets as /assets/?unstable_path=./assets/…, and @rnmapbox/maps drops the
 * query, so from Metro Mapbox gets the same file by its plain path. Builds and OTA updates
 * load it from disk and need no help.
 */
function modelSource(asset: number): string | number {
  const uri = Image.resolveAssetSource(asset)?.uri ?? '';
  const path = /[?&]unstable_path=([^&]+)/.exec(uri)?.[1];
  const origin = /^https?:\/\/[^/]+/.exec(uri)?.[0];
  if (!path || !origin) return asset;
  return `${origin}/assets/${decodeURIComponent(path).replace(/^\.\//, '')}`;
}

/**
 * 3D stations: a white box with a black screen on top, standing at every station and turned so the
 * screen faces its road. The model is built by scripts/build-station-box.mjs.
 */
const MODEL_ID = 'station-box';
/** The same box without the screen. */
const TINY_MODEL_ID = 'station-box-tiny';
export const STATION_MODELS = {
  [MODEL_ID]: modelSource(STATION_BOX),
  [TINY_MODEL_ID]: modelSource(STATION_BOX_TINY),
};

const SELECTED = ['==', ['get', 'selected'], 1];
const DIMMED = ['==', ['get', 'dimmed'], 1];

/**
 * The box is 1 m wide in the model. Halving its scale per zoom level in keeps it the
 * same size on screen; SCALE_AT_Z16 sets that size (about 27 pt across in Chicago, 1.5x
 * the web map's).
 */
const SCALE_AT_Z16 = 24;
const SELECTED_GROW = 1.2;
const NO_TRANSITION = { duration: 0, delay: 0 };

/**
 * Model scale at one exact zoom. This has to be a plain number, updated with the camera
 * (StationBoxLayers): the native map works out any size rule based on zoom only once per
 * whole zoom level, so the boxes would swell to double size and snap back while zooming.
 */
function boxScale(zoom: number, grow: number) {
  const s = SCALE_AT_Z16 * grow * 2 ** (16 - zoom);
  return [s, s, s];
}

const TINY = ['has', 'tiny'];
const tinyIs = (value: string) => ['==', ['get', 'tiny'], value];
/** Tiny boxes, plain white, for stations too close together to show in full, as a share of the usual size. */
const TINY_GROW = 0.4;

/**
 * Size of the tiny boxes that become full ones at the next whole zoom level: they grow over
 * the second half of the level. `parity` is 0 for groups made at an even level, 1 at an odd
 * one. Past the end of their level they hold full size, then shrink back halfway through
 * the next, so boxes don't jump while the map is still swapping in the new groups.
 */
function growing(zoom: number, parity: 0 | 1) {
  const phase = (((zoom - parity) % 2) + 2) % 2;
  const t = Math.max(0, Math.min(1, phase < 1 ? phase * 2 - 1 : 4 - phase * 2));
  return TINY_GROW + (1 - TINY_GROW) * t;
}

/**
 * One layer per size, as size can't vary within a layer. Every box is solid white, offline
 * and inactive stations included; those have a lighter shadow.
 */
const STATION_BOX_LAYERS: {
  id: string;
  filter: any;
  grow: (zoom: number) => number;
  model?: string;
}[] = [
  { id: 'station-boxes', filter: ['all', ['!', SELECTED], ['!', TINY]], grow: () => 1 },
  { id: 'station-boxes-tiny', filter: tinyIs('stays'), grow: () => TINY_GROW, model: TINY_MODEL_ID },
  { id: 'station-boxes-even', filter: tinyIs('grows-even'), grow: (zoom) => growing(zoom, 0), model: TINY_MODEL_ID },
  { id: 'station-boxes-odd', filter: tinyIs('grows-odd'), grow: (zoom) => growing(zoom, 1), model: TINY_MODEL_ID },
  { id: 'station-box-selected', filter: SELECTED, grow: () => SELECTED_GROW },
];

/** Station id → how far its box is turned, in degrees clockwise. */
export type RoadHeadings = Record<string, number>;

function modelRotation(headings: RoadHeadings) {
  const pairs = Object.entries(headings).flatMap(([id, deg]) => [id, ['literal', [0, 0, deg]]]);
  return pairs.length
    ? ['match', ['to-string', ['get', 'id']], ...pairs, ['literal', [0, 0, 0]]]
    : [0, 0, 0];
}

export type StationBoxLayersHandle = { setZoom: (zoom: number) => void };

/**
 * The box layers, a child of the stations ShapeSource. `setZoom` takes every camera change
 * and re-renders only this component, not the whole map.
 */
export const StationBoxLayers = forwardRef<
  StationBoxLayersHandle,
  { headings: RoadHeadings; initialZoom: number; sourceID?: string }
>(function StationBoxLayers({ headings, initialZoom, sourceID }, ref) {
  const [zoom, setZoom] = useState(initialZoom);
  useImperativeHandle(ref, () => ({ setZoom }), []);
  const rotation = useMemo(() => modelRotation(headings), [headings]);

  return STATION_BOX_LAYERS.map(({ id, filter, grow, model = MODEL_ID }) => (
    <ModelLayer
      key={id}
      id={id}
      sourceID={sourceID}
      filter={filter}
      style={
        {
          modelId: model,
          modelType: 'common-3d',
          modelScale: boxScale(zoom, grow(zoom)),
          modelScaleTransition: NO_TRANSITION,
          modelRotation: rotation,
          modelRotationTransition: NO_TRANSITION,
          // The model's colour is emissive: full strength keeps the map's light from greying it.
          modelEmissiveStrength: 1,
          modelCastShadows: false,
        } as any
      }
    />
  ));
});

/** Soft shadow lying on the ground, nudged north-east as if lit from the south-west. */
export const STATION_SHADOW_STYLE: any = {
  circleColor: '#000000',
  circleRadius: ['case', SELECTED, 29, TINY, 10, 24],
  circleBlur: 0.6,
  circleOpacity: ['case', DIMMED, 0.3, 0.6],
  circleTranslate: [4.5, -4.5],
  circleTranslateAnchor: 'map',
  circlePitchAlignment: 'map',
};

/** Roads a box may line up with: no footpaths, alleys or rails. */
const ROAD_FILTER: any = [
  'match',
  ['get', 'class'],
  [
    'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link',
    'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'street', 'street_limited',
  ],
  true,
  false,
];
/** How far from a station to look for the street in its address, in metres. */
const ADDRESS_ROAD_M = 200;
/** Without one, how far to look for any road, in screen points. */
const ROAD_SEARCH_PT = 40;
/** Then a busier road wins over a side street up to this many times closer. */
const ROAD_PULL: Record<string, number> = { primary: 2.5, secondary: 2.5, tertiary: 1.75 };
/** Below this zoom road shapes are too simplified to trust. */
const ALIGN_MIN_ZOOM = 14;
const METERS_PER_DEGREE = 111320;

const STREET =
  /^(?:.*?\b\d+\s+)?(?:(?:n|s|e|w|north|south|east|west)\.?\s+)?(\S.*?)(?:\s+(?:ave|avenue|st|street|rd|road|blvd|boulevard|dr|drive|ln|lane|pl|place|ct|court|pkwy|parkway|ter|terrace|way|market|hwy|highway)\b|,|$)/i;

/** "2250 N Sheffield Ave, Chicago" and "North Sheffield Avenue" both give "sheffield". */
function streetOf(text: unknown) {
  return typeof text === 'string' ? STREET.exec(text.trim())?.[1]?.toLowerCase() : undefined;
}

/**
 * Turns each box so its screen faces the road the station is on: the street in its address,
 * else the nearest road, favouring busier ones. Call `onCameraMoved` with every camera
 * change; it looks up roads once the map has settled, and again a little later for tiles
 * that were still loading. A station is measured again when the map is more than a level
 * closer than last time, as road shapes get finer, and until its own street has been seen.
 */
export function useRoadHeadings(
  mapRef: RefObject<MapView | null>,
  stations: Station[],
  /** Height of the hidden map above the screen; roads are only looked up on screen. */
  overscan: number,
) {
  const [headings, setHeadings] = useState<RoadHeadings>({});
  const measured = useRef(new Map<string, { deg: number; zoom: number; own: boolean }>());
  const stationsRef = useRef(stations);
  stationsRef.current = stations;
  const zoomRef = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const update = useCallback(async () => {
    const zoom = zoomRef.current;
    if (zoom < ALIGN_MIN_ZOOM) return;
    const pending = stationsRef.current.filter((s) => {
      const known = measured.current.get(String(s.id));
      return !known || !known.own || zoom > known.zoom + 1;
    });
    if (!pending.length) return;

    let roads: GeoJSON.FeatureCollection | undefined;
    try {
      const { width, height } = Dimensions.get('window');
      // In the order the native code reads it: top, right, bottom, left.
      roads = await mapRef.current?.queryRenderedFeaturesInRect(
        [overscan, width, overscan + height, 0],
        ROAD_FILTER,
      );
    } catch {
      return; // Map gone or style still loading; the boxes keep their direction.
    }
    if (!roads?.features?.length) return;
    const lines = roads.features.flatMap(({ geometry: g, properties: p }) => {
      const parts =
        g?.type === 'LineString' ? [g.coordinates] : g?.type === 'MultiLineString' ? g.coordinates : [];
      const street = streetOf(p?.name);
      const pull = ROAD_PULL[p?.class] ?? 1;
      return parts.map((line) => ({ line, street, pull }));
    });

    let changed = false;
    for (const station of pending) {
      const kx = METERS_PER_DEGREE * Math.cos((station.latitude * Math.PI) / 180);
      const metersPerPt = (78271.517 * kx) / METERS_PER_DEGREE / 2 ** zoom;
      const address = streetOf(STATION_STREETS[station.id] ?? station.address);
      const own = { best: ADDRESS_ROAD_M, deg: null as number | null };
      const other = { best: ROAD_SEARCH_PT * metersPerPt, deg: null as number | null };
      for (const { line, street, pull } of lines) {
        const isOwn = !!street && street === address;
        const found = isOwn ? own : other;
        for (let i = 1; i < line.length; i++) {
          const ax = (line[i - 1]![0]! - station.longitude) * kx;
          const ay = (line[i - 1]![1]! - station.latitude) * METERS_PER_DEGREE;
          const vx = (line[i]![0]! - station.longitude) * kx - ax;
          const vy = (line[i]![1]! - station.latitude) * METERS_PER_DEGREE - ay;
          const len2 = vx * vx + vy * vy;
          if (len2 === 0) continue;
          const t = Math.max(0, Math.min(1, -(ax * vx + ay * vy) / len2));
          const dist = Math.hypot(ax + t * vx, ay + t * vy) / (isOwn ? 1 : pull);
          if (dist >= found.best) continue;
          found.best = dist;
          // Square to the road, on the side it lies. The screen faces south at 0°.
          const side = ax * vy - ay * vx < 0 ? -1 : 1;
          const facing = (Math.atan2(vy * side, -vx * side) * 180) / Math.PI;
          found.deg = Math.round(facing - 180);
        }
      }
      const id = String(station.id);
      const known = measured.current.get(id);
      const deg = own.deg ?? other.deg;
      // Its own street, once seen, beats any other; so does a first guess over a later one.
      if (deg == null || (known && own.deg == null)) continue;
      if (known?.deg !== deg) changed = true;
      measured.current.set(id, { deg, zoom, own: own.deg != null });
    }
    if (changed) {
      setHeadings(Object.fromEntries([...measured.current].map(([id, m]) => [id, m.deg])));
    }
  }, [mapRef, overscan]);

  const schedule = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [300, 1800].map((ms) => setTimeout(() => void update(), ms));
  }, [update]);

  useEffect(() => {
    schedule();
    return () => timers.current.forEach(clearTimeout);
  }, [schedule, stations]);

  const onCameraMoved = useCallback(
    (zoom: number) => {
      zoomRef.current = zoom;
      schedule();
    },
    [schedule],
  );

  return { headings, onCameraMoved };
}
