import type { Station } from '@/types/station';

/**
 * Stations someone can be sent to for a charger: active, online and holding at least one
 * powerbank. If the live counts are down for every station, the counts are left out of it.
 */
export function rentableStations(stations: Station[]): Station[] {
  const open = stations.filter((s) => s.locationInactive !== true && s.online !== false);
  if (!open.some((s) => s.hasLiveData)) return open;
  return open.filter((s) => s.hasLiveData && s.batteriesAvailable > 0);
}
