import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { tracker } from '@/lib/analytics';

/**
 * A card has to stay in front this long to count, so ones swiped straight past don't. It also
 * gives the tracker time to decide whether coming back to the app is a new visit.
 */
const SEEN_AFTER_MS = 1000;

/** Venues already counted, for the visit they were counted in. */
let counted: { visit: string | null; venues: Set<string> } = { visit: null, venues: new Set() };

/**
 * Counts an impression for the venue on the front nearby card: once per venue per visit to the
 * app. It goes out as `venue_promo_shown`, which the server already adds to the host's
 * impressions; `source: 'nearby_card'` tells it from the promo card shown after a rental.
 * Pass null while the card is covered or off screen.
 */
export function useNearbyCardImpression(locationId: string | null, position: number): void {
  const [returns, setReturns] = useState(0);

  useEffect(() => {
    let away = AppState.currentState === 'background';
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = true;
      if (state !== 'active' || !away) return;
      away = false;
      setReturns((n) => n + 1);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!locationId) return;
    const timer = setTimeout(() => {
      if (AppState.currentState !== 'active') return;
      const visit = tracker.getSessionId();
      // No visit yet means the tracker is still starting: what was counted belongs to the first one.
      if (counted.visit !== visit) {
        counted = { visit, venues: counted.visit === null ? counted.venues : new Set() };
      }
      if (counted.venues.has(locationId)) return;
      counted.venues.add(locationId);
      tracker.track('venue_promo_shown', { source: 'nearby_card', position }, { locationId });
    }, SEEN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [locationId, position, returns]);
}
