import type { Station } from '@/types/station';

/** Stations closer than this on screen (in points, at a whole zoom level) are grouped. */
const GROUP_RADIUS = 25;
const MAX_LEVEL = 22;
/** A tapped group zooms in just past the level where it splits. */
const EXPAND_EXTRA = 0.3;

type Group = { x: number; y: number; ids: string[] };
/** Groups at each whole zoom level, 0 to MAX_LEVEL + 1 (where every station is alone). */
export type GroupLevels = Group[][];

const toX = (lng: number) => lng / 360 + 0.5;
const toY = (lat: number) => {
  const sin = Math.sin((lat * Math.PI) / 180);
  return 0.5 - (0.25 * Math.log((1 + sin) / (1 - sin))) / Math.PI;
};
const toLngLat = ({ x, y }: Group): [number, number] => [
  (x - 0.5) * 360,
  (360 / Math.PI) * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - 90,
];

/**
 * The grouping Mapbox's own clusters do: from the closest zoom out, each group takes in
 * the neighbours within GROUP_RADIUS. Done here because Mapbox can't draw the stations
 * inside a cluster one by one.
 */
export function groupStations(stations: Station[]): GroupLevels {
  let groups: Group[] = stations.map((s) => ({
    x: toX(s.longitude),
    y: toY(s.latitude),
    ids: [String(s.id)],
  }));
  const levels: GroupLevels = [];
  levels[MAX_LEVEL + 1] = groups;
  for (let level = MAX_LEVEL; level >= 0; level--) {
    const radius = GROUP_RADIUS / (512 * 2 ** level);
    const taken = new Set<Group>();
    const next: Group[] = [];
    for (const group of groups) {
      if (taken.has(group)) continue;
      const near = groups.filter(
        (g) => !taken.has(g) && Math.hypot(g.x - group.x, g.y - group.y) <= radius,
      );
      near.forEach((g) => taken.add(g));
      const ids = near.flatMap((g) => g.ids);
      const mean = (axis: 'x' | 'y') =>
        near.reduce((sum, g) => sum + g[axis] * g.ids.length, 0) / ids.length;
      next.push(near.length === 1 ? group : { x: mean('x'), y: mean('y'), ids });
    }
    groups = next;
    levels[level] = groups;
  }
  return levels;
}

/** Zoom level the groups are taken from. */
export function groupLevel(zoom: number) {
  return Math.max(0, Math.min(MAX_LEVEL + 1, Math.floor(zoom)));
}

/**
 * The stations as drawn at one zoom level. Lone stations pass through unchanged. Grouped
 * ones get `tiny`: 'grows-even' or 'grows-odd' (whether this level is) when the next level
 * sets them free, else 'stays'; and where a tap should take the camera.
 */
export function groupedFeatures(
  features: GeoJSON.Feature<GeoJSON.Point>[],
  levels: GroupLevels,
  level: number,
  selectedId: string | null,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const byId = new Map(features.map((f) => [String(f.properties?.id), f]));
  const aloneNext = new Set(
    (levels[level + 1] ?? []).filter((g) => g.ids.length === 1).map((g) => g.ids[0]),
  );
  const out: GeoJSON.Feature<GeoJSON.Point>[] = [];
  for (const group of levels[level] ?? []) {
    const members = group.ids.flatMap((id) => byId.get(id) ?? []);
    if (group.ids.length === 1) {
      out.push(...members);
      continue;
    }
    const center = toLngLat(group);
    let splitsAt = level + 1;
    while (levels[splitsAt]!.some((g) => g.ids.length === group.ids.length && g.ids.includes(group.ids[0]!))) {
      splitsAt++;
    }
    const tap = { expand_zoom: splitsAt + EXPAND_EXTRA, expand_lng: center[0], expand_lat: center[1] };
    for (const member of members) {
      const id = String(member.properties?.id);
      // The open station keeps its full size.
      if (id === selectedId) out.push(member);
      else {
        const tiny = !aloneNext.has(id) ? 'stays' : level % 2 ? 'grows-odd' : 'grows-even';
        out.push({ ...member, properties: { ...member.properties, tiny, ...tap } });
      }
    }
  }
  return { type: 'FeatureCollection', features: out };
}
