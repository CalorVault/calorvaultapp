import { useEffect, useState } from 'react';
import Purchases, {
  INTRO_ELIGIBILITY_STATUS,
  PurchasesOffering,
  PurchasesPackage,
} from 'react-native-purchases';
import { useApp } from '../context/AppContext';
import { formatPrice } from './pricing';
import { getCurrentOffering, isPurchasesSupported } from './purchases';
import { SubscriptionPlan } from '../types';

/** Days of a free trial on this package, or 0 when it has none. */
function freeTrialDays(pkg: PurchasesPackage | null): number {
  const intro = pkg?.product.introPrice;
  if (!intro || intro.price !== 0) return 0;
  if (intro.periodUnit === 'DAY') return intro.periodNumberOfUnits;
  if (intro.periodUnit === 'WEEK') return intro.periodNumberOfUnits * 7;
  return 0;
}

type Offer = {
  offering: PurchasesOffering | null;
  // Product ids Apple says this person can no longer get a trial on (they had one already).
  noTrial: string[];
};

const NO_OFFER: Offer = { offering: null, noTrial: [] };
// An answer is reused for a few minutes; after that it's asked for again, so a
// trial used in the meantime isn't still offered.
const FRESH_MS = 5 * 60 * 1000;
let loading: { promise: Promise<Offer>; at: number } | null = null;

// Apple gives one free trial per person, so only offer it to those who haven't
// used it. "Unknown" counts as eligible: Apple's own purchase sheet always
// shows the real terms.
async function fetchOffer(): Promise<Offer> {
  const offering = await getCurrentOffering();
  if (!offering) return NO_OFFER;
  const ids = [offering.monthly, offering.annual]
    .filter((p): p is PurchasesPackage => !!p && freeTrialDays(p) > 0)
    .map((p) => p.product.identifier);
  if (ids.length === 0) return { offering, noTrial: [] };
  try {
    const result = await Purchases.checkTrialOrIntroductoryPriceEligibility(ids);
    const noTrial = ids.filter((id) => {
      const status = result[id]?.status;
      return (
        status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE ||
        status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_NO_INTRO_OFFER_EXISTS
      );
    });
    return { offering, noTrial };
  } catch {
    return { offering, noTrial: [] };
  }
}

/**
 * Starts asking the App Store for the plans and free-trial terms, or joins a
 * request already on its way. Setup calls this early, so the free-trial offer
 * at the end of setup can open straight away.
 */
export function loadPremiumOffer(): Promise<Offer> {
  if (!isPurchasesSupported()) return Promise.resolve(NO_OFFER);
  if (loading && Date.now() - loading.at < FRESH_MS) return loading.promise;
  const promise = fetchOffer().catch(() => NO_OFFER);
  const entry = { promise, at: Date.now() };
  loading = entry;
  // Don't keep a failed answer: the next call tries again.
  promise.then((offer) => {
    if (!offer.offering && loading === entry) loading = null;
  });
  return promise;
}

// The App Store plans, their prices and any free trial this person can get.
export function usePremiumOffer() {
  const { purchasesSupported } = useApp();
  const [offer, setOffer] = useState<Offer | null>(null);

  useEffect(() => {
    if (!purchasesSupported) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = (attempt: number) =>
      loadPremiumOffer().then((result) => {
        if (cancelled) return;
        setOffer(result);
        // A slow or dropped connection gets a second chance.
        if (!result.offering && attempt === 0) retry = setTimeout(() => load(1), 1500);
      });
    load(0);
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
    };
  }, [purchasesSupported]);

  const offering = offer?.offering ?? null;
  const noTrial = offer?.noTrial ?? [];
  const packages: Record<SubscriptionPlan, PurchasesPackage | null> = {
    monthly: offering?.monthly ?? null,
    yearly: offering?.annual ?? null,
  };

  function displayPrice(plan: SubscriptionPlan): string {
    return packages[plan]?.product.priceString ?? formatPrice(plan);
  }

  function trialDays(plan: SubscriptionPlan): number {
    const pkg = packages[plan];
    if (!pkg || noTrial.includes(pkg.product.identifier)) return 0;
    return freeTrialDays(pkg);
  }

  // `ready` once the plans and the trial check are both in.
  return { ready: offering !== null, packages, displayPrice, trialDays };
}
