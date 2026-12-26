import { apiGet, apiPost } from '@/lib/apiClient';

/** One pill under "What interests you?". */
export type VenueInterest = { id: string; label: string };

/** The question for the venue of the power bank that is out now (asked on each rental there until a yes). */
export type VenueOptInPrompt = {
  locationId: string;
  venueName: string;
  rentalId: string;
  consentVersion: string;
  /** The exact words the server stores with a yes. */
  consentText: string;
  interests: VenueInterest[];
};

/** A venue this account gets texts from. */
export type VenueSubscription = {
  locationId: string;
  venueName: string;
  optedInAt: string;
  source: 'kiosk' | 'app';
};

export type VenueOptIns = { prompt: VenueOptInPrompt | null; venues: VenueSubscription[] };

export type VenueOptInAnswer =
  | { action: 'OPT_IN'; locationId: string; consentVersion: string; interests: string[]; rentalId?: string }
  | { action: 'DECLINED'; locationId: string; rentalId?: string }
  | { action: 'OPT_OUT'; locationId: string };

export async function fetchVenueOptIns(token: string): Promise<VenueOptIns> {
  const { data } = await apiGet<VenueOptIns>('/app/venue-opt-ins', { token });
  return data;
}

export async function answerVenueOptIn(token: string, answer: VenueOptInAnswer): Promise<VenueOptIns> {
  const { data } = await apiPost<VenueOptIns>('/app/venue-opt-ins', answer, { token });
  return data;
}
