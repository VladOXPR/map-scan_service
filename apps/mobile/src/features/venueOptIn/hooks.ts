import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { answerVenueOptIn, fetchVenueOptIns, type VenueOptInAnswer, type VenueOptIns } from './api';

export function venueOptInsKey(userId: string | undefined) {
  return ['venue-opt-ins', userId ?? 'signed-out'] as const;
}

/**
 * The venue question and the venues this account gets texts from. Refetched
 * when [rentalId] changes, so a power bank coming out brings its venue's
 * question with it.
 */
export function useVenueOptIns(rentalId: string | null) {
  const session = useAuthStore((s) => s.session);
  return useQuery<VenueOptIns, Error>({
    queryKey: [...venueOptInsKey(session?.user.userId), rentalId ?? 'none'],
    queryFn: () => fetchVenueOptIns(session!.token),
    enabled: Boolean(session?.token),
    staleTime: 60_000,
  });
}

export function useAnswerVenueOptIn() {
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  return useMutation<VenueOptIns, Error, VenueOptInAnswer>({
    mutationFn: (answer) => answerVenueOptIn(session!.token, answer),
    // The server keeps every answer (venue_opt_ins), so there is no separate analytics event.
    onSuccess: (data) => {
      queryClient.setQueriesData<VenueOptIns>({ queryKey: venueOptInsKey(session?.user.userId) }, data);
    },
  });
}
