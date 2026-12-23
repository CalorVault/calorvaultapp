import * as StoreReview from 'expo-store-review';
import { hasAskedStreakReview, markStreakReviewAsked } from '../storage/db';

/** Days in a row with food logged before asking for a rating. */
export const REVIEW_STREAK_DAYS = 7;

let asking = false;

// Asks once, through Apple's own rating pop-up, after a week of logging every
// day: by then people have really used the app. Everyone who gets there is
// asked the same way, and Apple decides whether the pop-up appears (at most
// three times a year).
export async function askForReviewAfterStreak(streak: number): Promise<void> {
  if (streak < REVIEW_STREAK_DAYS || asking) return;
  asking = true;
  try {
    if (await hasAskedStreakReview()) return;
    if (!(await StoreReview.isAvailableAsync())) return;
    await markStreakReviewAsked();
    await StoreReview.requestReview();
  } catch {
    // A rating request must never get in the way of the app.
  } finally {
    asking = false;
  }
}
