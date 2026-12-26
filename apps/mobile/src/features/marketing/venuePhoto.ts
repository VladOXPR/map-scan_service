import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/apiClient';

/** The venue's photo from its Google Maps listing, with the photographer's name Google asks us to show. */
export type VenuePhoto = { url: string; attribution: { name: string; uri: string | null } | null };

export function useVenuePhoto(locationId: string | null | undefined) {
  return useQuery({
    queryKey: ['venue-photo', locationId],
    enabled: Boolean(locationId),
    // The server caches for hours and Google's links expire; one fetch per panel open is plenty.
    staleTime: 30 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      const { data } = await apiGet<VenuePhoto | null>(`/map/${encodeURIComponent(locationId ?? '')}/photo`);
      return data ?? null;
    },
  });
}
