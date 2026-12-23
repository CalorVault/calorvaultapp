import { useEffect, useState } from 'react';
import Purchases, {
  INTRO_ELIGIBILITY_STATUS,
  PurchasesOffering,
  PurchasesPackage,
} from 'react-native-purchases';
import { useApp } from '../context/AppContext';
import { formatPrice } from './pricing';
import { getCurrentOffering } from './purchases';
import { SubscriptionPlan } from '../types';

/** Days of a free trial on this package, or 0 when it has none. */
function freeTrialDays(pkg: PurchasesPackage | null): number {
  const intro = pkg?.product.introPrice;
  if (!intro || intro.price !== 0) return 0;
  if (intro.periodUnit === 'DAY') return intro.periodNumberOfUnits;
  if (intro.periodUnit === 'WEEK') return intro.periodNumberOfUnits * 7;
  return 0;
}

// The App Store plans, their prices and any free trial this person can get.
export function usePremiumOffer() {
  const { purchasesSupported } = useApp();
  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  // Product ids Apple says this person can no longer get a trial on (they had one already).
  const [noTrial, setNoTrial] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!purchasesSupported) return;
    getCurrentOffering()
      .then(setOffering)
      .catch(() => setOffering(null));
  }, [purchasesSupported]);

  // Apple gives one free trial per person, so only offer it to those who
  // haven't used it. "Unknown" counts as eligible: Apple's own purchase sheet
  // always shows the real terms.
  useEffect(() => {
    if (!offering) return;
    const ids = [offering.monthly, offering.annual]
      .filter((p): p is PurchasesPackage => !!p && freeTrialDays(p) > 0)
      .map((p) => p.product.identifier);
    if (!purchasesSupported || ids.length === 0) {
      setChecked(true);
      return;
    }
    Purchases.checkTrialOrIntroductoryPriceEligibility(ids)
      .then((result) =>
        setNoTrial(
          ids.filter((id) => {
            const status = result[id]?.status;
            return (
              status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE ||
              status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_NO_INTRO_OFFER_EXISTS
            );
          })
        )
      )
      .catch(() => setNoTrial([]))
      .finally(() => setChecked(true));
  }, [offering, purchasesSupported]);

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
  return { ready: offering !== null && checked, packages, displayPrice, trialDays };
}
