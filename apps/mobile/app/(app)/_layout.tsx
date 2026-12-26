import { useEffect } from 'react';
import { Redirect, Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { registerLowBatteryBackgroundTask } from '@/features/alerts/backgroundLowBatteryTask';
import { syncExpoPushToken } from '@/features/alerts/registerExpoPushToken';
import { useLowBatteryAlerts } from '@/features/alerts/useLowBatteryAlerts';
import { usePushNavigation } from '@/features/alerts/usePushNavigation';
import { useBilling } from '@/features/billing/hooks';
import { useRentalHistory } from '@/features/rentals/hooks';
import { parseTileParam } from '@/components/overlays/MapChrome';
import { phoneHref } from '@/features/auth/routes';
import { useAuthStore } from '@/store/authStore';
import { LoadingState } from '@/components/ui';
import { colors } from '@/theme';

export default function AppLayout() {
  const hydrated = useAuthStore((s) => s.hydrated);
  const session = useAuthStore((s) => s.session);
  const pathname = usePathname();
  const params = useGlobalSearchParams();

  useLowBatteryAlerts(Boolean(hydrated && session));
  // Keeps the analytics membership context current on every screen.
  useBilling();
  // Loaded ahead so the scanner knows at once whether to play its instructions.
  useRentalHistory();
  usePushNavigation();

  useEffect(() => {
    if (!hydrated || !session?.token) return;
    void registerLowBatteryBackgroundTask();
    void syncExpoPushToken(session.token).catch((error) => {
      console.warn('[push] token sync failed', error);
    });
  }, [hydrated, session?.token]);

  if (!hydrated) {
    return <LoadingState />;
  }

  // The app needs an account (2026-12-21): no session, no map. A station link
  // (/s/<code>) or any other path is kept and opened after sign-in.
  if (!session) {
    return <Redirect href={phoneHref({ entry: 'required', next: nextPath(pathname, params) })} />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: 'fade',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="s/[code]" options={{ animation: 'slide_from_bottom' }} />
      {/* Opened from the unlock button, the scanner draws its own entrance over the map: the page grows out of its QR tile. */}
      <Stack.Screen
        name="scan"
        options={({ route }) => ({
          presentation: 'transparentModal',
          contentStyle: { backgroundColor: 'transparent' },
          animation: parseTileParam((route.params as { tile?: string } | undefined)?.tile) ? 'none' : 'fade',
        })}
      />
      <Stack.Screen name="history" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen
        name="membership"
        options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
      />
    </Stack>
  );
}

/** The path to come back to after sign-in, with its query; the plain map needs none. */
function nextPath(pathname: string, params: Record<string, string | string[] | undefined>): string | null {
  if (!pathname || pathname === '/') return null;
  const query = Object.entries(params)
    .filter(([key, value]) => value !== undefined && !pathname.includes(`/${String(value)}`) && key !== 'code')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(Array.isArray(value) ? value[0] : String(value))}`)
    .join('&');
  return query ? `${pathname}?${query}` : pathname;
}
