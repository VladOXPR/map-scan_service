import { apiGet, apiPost } from '@/lib/apiClient';

/** A Pass CUUB gifted to this number, still to be celebrated in the app (once). */
export type PendingGift = { title: string; message: string };

export async function fetchPendingGift(token: string): Promise<PendingGift | null> {
  const { data } = await apiGet<{ gift?: PendingGift | null }>('/app/me', { token });
  return data?.gift ?? null;
}

export async function markGiftSeen(token: string): Promise<void> {
  await apiPost<unknown>('/app/me/gift/seen', {}, { token });
}
