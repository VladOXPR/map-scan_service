import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, defaultUUID } from '@cuub/core';
import { tracker } from '@/lib/analytics';
import { useAuthStore } from '@/store/authStore';
import { billingKey } from '@/features/billing/hooks';
import { useLostPowerBankCheckout, useMemberRentalPayment } from '@/features/billing/stripe';
import { recordLocationFix } from '@/features/location/fix';
import { feedbackDueKey } from './useRentalFeedback';
import {
  checkoutBuyout,
  closeMemberCheckout,
  fetchActiveRental,
  fetchRental,
  fetchRentals,
  fetchStationByCode,
  openMemberCheckout,
  requestUnlock,
  type AppRental,
  type MemberCheckout,
  type BuyoutCheckout,
  type StationByCode,
} from './api';

export function stationByCodeKey(code: string, userId: string | undefined) {
  return ['station-by-code', code, userId ?? 'signed-out'] as const;
}

export function activeRentalKey(userId: string | undefined) {
  return ['rental-active', userId ?? 'signed-out'] as const;
}

/** The station behind a scanned QR or `/s/<code>` link; `canUnlock` is null when signed out. */
export function useStationByCode(code: string | null) {
  const session = useAuthStore((s) => s.session);
  return useQuery<StationByCode, Error>({
    queryKey: stationByCodeKey(code ?? '', session?.user.userId),
    queryFn: () => fetchStationByCode(code as string, session?.token ?? null),
    enabled: Boolean(code),
    refetchInterval: 15_000,
    retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
  });
}

export function rentalHistoryKey(userId: string | undefined) {
  return ['rental-history', userId ?? 'signed-out'] as const;
}

export function useRentalHistory() {
  const session = useAuthStore((s) => s.session);
  return useQuery({
    queryKey: rentalHistoryKey(session?.user.userId),
    queryFn: () => fetchRentals(session!.token),
    enabled: Boolean(session?.token),
  });
}

function minutesBetween(from: string, to: string | null): number | undefined {
  if (!to) return undefined;
  const ms = new Date(to).getTime() - new Date(from).getTime();
  return Number.isFinite(ms) && ms >= 0 ? Math.round(ms / 60_000) : undefined;
}

/**
 * The signed-in person's open rental (map card). Polls quickly while the
 * cabinet is releasing and every few seconds while out, so the return shows
 * up even without the rental push (see `usePushNavigation`).
 */
export function useActiveRental() {
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: activeRentalKey(session?.user.userId),
    queryFn: () => fetchActiveRental(session!.token),
    enabled: Boolean(session?.token),
    refetchInterval: (q) => {
      const rental = q.state.data;
      if (!rental) return 120_000;
      return rental.status === 'PENDING_UNLOCK' ? 3_000 : 5_000;
    },
  });

  const { refetch } = query;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && session?.token) void refetch();
    });
    return () => sub.remove();
  }, [refetch, session?.token]);

  const previous = useRef<AppRental | null>(null);
  const current = query.data ?? null;
  useEffect(() => {
    const before = previous.current;
    previous.current = current;
    if (!session || !before || before.status !== 'ACTIVE') return;
    if (current && current.rentalId === before.rentalId) return;
    void queryClient.invalidateQueries({ queryKey: feedbackDueKey(session.user.userId) });
    void queryClient.invalidateQueries({ queryKey: billingKey(session.user.userId) });
    void (async () => {
      try {
        const final = await fetchRental(session.token, before.rentalId);
        if (final.status === 'RETURNED') {
          tracker.track('return_seen', {
            rentalId: final.rentalId,
            durationMinutes: minutesBetween(final.startedAt, final.endedAt),
          });
        }
      } catch {
        // The card already disappeared; the server has the return either way.
      }
    })();
  }, [current, queryClient, session]);

  return query;
}

const POLL_MS = 1_500;
const EJECT_TIMEOUT_MS = 60_000;

export type UnlockState =
  | { phase: 'idle' }
  | { phase: 'requesting' }
  | { phase: 'releasing'; rental: AppRental }
  | { phase: 'released'; rental: AppRental }
  | { phase: 'failed'; reason: string; message: string }
  | { phase: 'slow'; rental: AppRental }
  /** No Pass: pay the member price (Apple Pay) before the unlock. The station shows the same price. */
  | { phase: 'payment'; stationCode: string; checkout: MemberCheckout; paying: boolean; error: string | null };

const FAILURE_COPY: Record<string, string> = {
  UNLOCK_FAILED: "The station couldn't release a power bank. Try again or pick another station.",
  network: 'Check your connection and try again.',
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * One unlock attempt: POST /app/rentals (retry-safe on clientEventId), then
 * poll the rental until the cabinet reports the power bank out or fails.
 * `unlock(code)` targets another station than `defaultCode` (the scanner).
 */
export function useUnlock(defaultCode?: string) {
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  const [state, setState] = useState<UnlockState>({ phase: 'idle' });
  const attemptId = useRef<string | null>(null);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const refreshAfter = useCallback(
    (stationCode: string) => {
      if (!session) return;
      void queryClient.invalidateQueries({ queryKey: activeRentalKey(session.user.userId) });
      void queryClient.invalidateQueries({ queryKey: rentalHistoryKey(session.user.userId) });
      void queryClient.invalidateQueries({ queryKey: ['station-by-code', stationCode] });
    },
    [queryClient, session],
  );

  const payMember = useMemberRentalPayment();
  const checkoutRef = useRef<MemberCheckout | null>(null);

  const unlock = useCallback(async (code: string | undefined = defaultCode, paymentIntentId?: string) => {
    if (!session || !code) return;
    const stationCode = code;
    tracker.track('unlock_tapped', { stationCode });
    void recordLocationFix('unlock');
    const startedAt = Date.now();
    attemptId.current ??= defaultUUID();
    setState({ phase: 'requesting' });

    let rental: AppRental;
    try {
      rental = await requestUnlock(session.token, { stationCode, clientEventId: attemptId.current, paymentIntentId });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PAYMENT_REQUIRED' && !paymentIntentId) {
        // No Pass: open the member checkout (the station switches to it too) and ask for Apple Pay.
        try {
          const checkout = await openMemberCheckout(session.token, { stationCode, clientEventId: attemptId.current });
          checkoutRef.current = checkout;
          setState({ phase: 'payment', stationCode, checkout, paying: false, error: null });
          return;
        } catch (openError) {
          error = openError;
        }
      }
      const reason = error instanceof ApiError ? error.code ?? `http_${error.status}` : 'network';
      // A refusal is final for this attempt; a network error may retry the same id.
      if (error instanceof ApiError) attemptId.current = null;
      tracker.track('unlock_result', { stationCode, result: 'failure', reason });
      setState({
        phase: 'failed',
        reason,
        message: FAILURE_COPY[reason] ?? (error as Error).message ?? FAILURE_COPY.network,
      });
      refreshAfter(stationCode);
      return;
    }

    setState({ phase: 'releasing', rental });
    while (alive.current && rental.status === 'PENDING_UNLOCK' && Date.now() - startedAt < EJECT_TIMEOUT_MS) {
      await sleep(POLL_MS);
      try {
        rental = await fetchRental(session.token, rental.rentalId);
      } catch {
        // keep polling until the deadline
      }
    }
    if (!alive.current) return;
    attemptId.current = null;
    refreshAfter(stationCode);

    if (rental.status === 'ACTIVE') {
      tracker.track('unlock_result', {
        stationCode,
        result: 'success',
        timeToEjectMs: Date.now() - startedAt,
        ...(rental.slot != null ? { slot: rental.slot } : {}),
      });
      tracker.markConverted();
      setState({ phase: 'released', rental });
      return;
    }
    if (rental.status === 'PENDING_UNLOCK') {
      tracker.track('unlock_result', { stationCode, result: 'failure', reason: 'timeout' });
      setState({ phase: 'slow', rental });
      return;
    }
    tracker.track('unlock_result', { stationCode, result: 'failure', reason: rental.status });
    setState({
      phase: 'failed',
      reason: rental.status,
      message: FAILURE_COPY[rental.status] ?? FAILURE_COPY.UNLOCK_FAILED,
    });
  }, [defaultCode, refreshAfter, session]);

  /** Pay here: Apple Pay for the open checkout, then the unlock with that payment. */
  const pay = useCallback(
    async (stationTitle: string | null = null) => {
      const checkout = checkoutRef.current;
      if (!checkout || state.phase !== 'payment') return;
      const { stationCode } = state;
      setState({ ...state, paying: true, error: null });
      tracker.track('unlock_tapped', { stationCode });
      const outcome = await payMember(checkout, stationTitle);
      if (!alive.current) return;
      if (outcome.result !== 'completed') {
        setState({
          phase: 'payment',
          stationCode,
          checkout,
          paying: false,
          error: outcome.result === 'canceled' ? null : outcome.message ?? "The payment didn't go through. Try again.",
        });
        return;
      }
      checkoutRef.current = null;
      attemptId.current = null;
      await unlock(stationCode, checkout.paymentIntentId);
    },
    [payMember, state, unlock],
  );

  /** Leaving the payment screen: releases the unused hold and the station goes back to its home screen. */
  const cancelPayment = useCallback(() => {
    const checkout = checkoutRef.current;
    checkoutRef.current = null;
    attemptId.current = null;
    if (checkout && session) void closeMemberCheckout(session.token, checkout.paymentIntentId).catch(() => undefined);
  }, [session]);

  const reset = useCallback(() => setState({ phase: 'idle' }), []);
  return { state, unlock, pay, cancelPayment, reset };
}

const LOST_FEE_TIMEOUT_MS = 30_000;

export type LostFeeState =
  | { phase: 'idle' }
  | { phase: 'preparing' }
  | { phase: 'paying' }
  | { phase: 'confirming' }
  | { phase: 'paid' }
  | { phase: 'error'; message: string };

const LOST_FEE_COPY: Record<string, string> = {
  NOT_OUT: 'This power bank is already settled.',
  stripe_not_configured: 'Payments are not set up in this build.',
  unsupported_platform: 'Get the CUUB app to pay for a lost power bank.',
};

/**
 * Pays the lost power bank fee on an open membership rental: PaymentSheet for
 * the buyout, then asks the server again until it's settled and unlocking is open.
 */
export function usePayLostPowerBank() {
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  const checkout = useLostPowerBankCheckout();
  const [state, setState] = useState<LostFeeState>({ phase: 'idle' });

  const pay = useCallback(
    async (rentalId: string): Promise<boolean> => {
      if (!session) return false;
      const fail = (code: string | undefined, fallback?: string) => {
        setState({
          phase: 'error',
          message: (code && LOST_FEE_COPY[code]) || fallback || 'Payment did not go through. Try again.',
        });
        return false;
      };
      setState({ phase: 'preparing' });

      let current: BuyoutCheckout;
      try {
        current = await checkoutBuyout(session.token, rentalId);
      } catch (error) {
        return fail(error instanceof ApiError ? error.code : undefined, (error as Error)?.message);
      }

      if (current.status === 'requires_payment') {
        setState({ phase: 'paying' });
        const outcome = await checkout(current, { name: session.user.name, phone: session.user.phone });
        if (outcome.result === 'canceled') {
          setState({ phase: 'idle' });
          return false;
        }
        if (outcome.result === 'failed') return fail(outcome.errorCode, outcome.message);
      }

      setState({ phase: 'confirming' });
      const deadline = Date.now() + LOST_FEE_TIMEOUT_MS;
      while (current.status !== 'paid' && Date.now() < deadline) {
        try {
          current = await checkoutBuyout(session.token, rentalId);
        } catch {
          // keep asking until the deadline
        }
        if (current.status !== 'paid') await sleep(POLL_MS);
      }

      void queryClient.invalidateQueries({ queryKey: activeRentalKey(session.user.userId) });
      void queryClient.invalidateQueries({ queryKey: ['station-by-code'] });
      if (current.status !== 'paid') {
        return fail(undefined, 'Payment received. It can take a minute before you can unlock again.');
      }
      setState({ phase: 'paid' });
      return true;
    },
    [checkout, queryClient, session],
  );

  const reset = useCallback(() => setState({ phase: 'idle' }), []);
  return { state, pay, reset };
}
