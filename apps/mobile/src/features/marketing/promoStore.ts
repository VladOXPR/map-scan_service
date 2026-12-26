import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** A host's notification the person tapped: the map opens that venue's panel with it. */
export type VenuePromo = {
  locationId: string;
  venueName: string;
  message: string;
  /** When the notification arrived (ms). */
  sentAt: number;
};

/** The mini card stays this long after the notification arrived, across app restarts. */
export const PROMO_MAX_AGE_MS = 60 * 60 * 1000;

export function promoIsFresh(promo: VenuePromo | null, now = Date.now()): promo is VenuePromo {
  return Boolean(promo && now - promo.sentAt < PROMO_MAX_AGE_MS);
}

type PromoState = {
  promo: VenuePromo | null;
  /** True once the map has opened the venue's panel for it; after that it shows as the mini card. */
  shown: boolean;
  /** The rental whose venue promo the map already showed, so each rental shows it once. */
  rentalPromoFor: string | null;
  open: (promo: VenuePromo) => void;
  /** After a rental starts: the venue's promo goes straight to the mini card at the top of the map. */
  showForRental: (rentalId: string, promo: VenuePromo) => void;
  markShown: () => void;
  clear: () => void;
};

export const usePromoStore = create<PromoState>()(
  persist(
    (set) => ({
      promo: null,
      shown: false,
      rentalPromoFor: null,
      open: (promo) => set({ promo, shown: false }),
      showForRental: (rentalId, promo) => set({ promo, shown: true, rentalPromoFor: rentalId }),
      markShown: () => set({ shown: true }),
      clear: () => set({ promo: null, shown: false }),
    }),
    {
      name: 'cuub-venue-promo',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ promo, rentalPromoFor }) => ({ promo, rentalPromoFor }),
      // After a restart the promo comes back as the mini card (not its panel), while it is fresh.
      merge: (persisted, current) => {
        const saved = persisted as { promo?: VenuePromo | null; rentalPromoFor?: string | null } | undefined;
        const promo = saved?.promo ?? null;
        const withRental = { ...current, rentalPromoFor: current.rentalPromoFor ?? saved?.rentalPromoFor ?? null };
        // A notification tapped while the app was starting wins over the stored one.
        if (current.promo) return withRental;
        return promoIsFresh(promo) ? { ...withRental, promo, shown: true } : withRental;
      },
    },
  ),
);
