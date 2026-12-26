import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { billingKey } from '@/features/billing/hooks';
import { useAuthStore } from '@/store/authStore';
import { fetchPendingGift, markGiftSeen } from './api';

function giftKey(userId: string | undefined) {
  return ['pending-gift', userId ?? 'signed-out'] as const;
}

/**
 * The gifted Pass to celebrate: checked after sign-in and each time the app
 * comes back, so a host who already had the app sees it on their next open.
 */
export function usePendingGift() {
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  const key = giftKey(session?.user.userId);

  const query = useQuery({
    queryKey: key,
    queryFn: () => fetchPendingGift(session!.token),
    enabled: Boolean(session?.token),
    staleTime: 60_000,
  });

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void queryClient.invalidateQueries({ queryKey: ['pending-gift'] });
    });
    return () => sub.remove();
  }, [queryClient]);

  const gift = query.data ?? null;

  // The Pass is already on the account: show it as active everywhere at once.
  useEffect(() => {
    if (!gift || !session) return;
    void queryClient.invalidateQueries({ queryKey: billingKey(session.user.userId) });
  }, [gift, session, queryClient]);

  const dismiss = useCallback(() => {
    if (!session) return;
    queryClient.setQueryData(giftKey(session.user.userId), null);
    void markGiftSeen(session.token).catch((error) => {
      console.warn('[gift] could not mark the gift seen', error);
    });
  }, [queryClient, session]);

  return { gift, dismiss };
}
