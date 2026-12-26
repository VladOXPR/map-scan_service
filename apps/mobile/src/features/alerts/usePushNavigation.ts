import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter, type Href } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { APP_SCHEME } from '@cuub/core';
import { usePromoStore } from '@/features/marketing/promoStore';

const opened = new Set<string>();

/** In-app path for a push `data.url` (`cuub://rentals/<id>` → `/rentals/<id>`). */
function pathFor(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const prefix = `${APP_SCHEME}://`;
  if (url.startsWith(prefix)) return `/${url.slice(prefix.length)}`;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  return null;
}

/**
 * Opens the screen a tapped push points at (a host's notification opens its
 * venue on the map), and refreshes the rental a push is
 * about as soon as it arrives, so a return clears the map card and brings up
 * the feedback sheet without waiting for the next poll.
 */
export function usePushNavigation(): void {
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const refresh = (notification: Notifications.Notification) => {
      const data = (notification.request.content.data ?? {}) as Record<string, unknown>;
      if (typeof data.rentalId !== 'string') return;
      void queryClient.invalidateQueries({ queryKey: ['rental-active'] });
      if (data.kind === 'rental_returned') {
        void queryClient.invalidateQueries({ queryKey: ['rental-feedback-due'] });
      }
    };
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (opened.has(id)) return;
      opened.add(id);
      refresh(response.notification);
      const content = response.notification.request.content;
      const data = (content.data ?? {}) as Record<string, unknown>;
      // A host's notification: the map opens that venue's panel with the message.
      if (data.kind === 'venue_message' && typeof data.locationId === 'string') {
        usePromoStore.getState().open({
          locationId: data.locationId,
          venueName: content.title ?? '',
          message: content.body ?? '',
          // iOS gives the delivery time in seconds; the panel wants ms.
          sentAt: toMillis(response.notification.date),
        });
        router.navigate('/' as Href);
        return;
      }
      const path = pathFor(data.url);
      if (path) router.push(path as Href);
    };

    try {
      open(Notifications.getLastNotificationResponse());
    } catch {
      // Not available in this runtime (Expo Go without push support).
    }
    const tapped = Notifications.addNotificationResponseReceivedListener(open);
    const received = Notifications.addNotificationReceivedListener(refresh);
    return () => {
      tapped.remove();
      received.remove();
    };
  }, [queryClient, router]);
}

/** A notification's delivery time in ms: iOS reports seconds, Android ms; missing means now. */
function toMillis(date: number | null | undefined): number {
  if (!date) return Date.now();
  return date < 1e12 ? date * 1000 : date;
}
