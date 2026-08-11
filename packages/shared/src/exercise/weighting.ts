/**
 * Selection weighting. Weighted random over every eligible card — no due dates, nothing ever
 * locked out (ADR 0003). Tune the constants here and nowhere else.
 *
 * The tests assert ordering, not exact numbers, so these stay adjustable.
 */

/** A card never seen outranks a card answered perfectly, but not one failed repeatedly. */
export const UNSEEN_WEIGHT = 5;

/** How much a fully-failed history multiplies a card's weight. */
export const FAIL_MULTIPLIER = 2;

/** Partial recall counts, but less than an outright failure. */
export const PARTIAL_MULTIPLIER = 1;

/** Beyond this, more time since the last review stops mattering. */
export const RECENCY_CAP_DAYS = 30;

/** Days of neglect that double a card's weight. */
export const RECENCY_HALF_LIFE_DAYS = 10;

const MS_PER_DAY = 86_400_000;

export type ReviewTally = {
  successCount: number;
  partialCount: number;
  failCount: number;
  /** ISO-8601 UTC, or null for a card that has never been reviewed. */
  lastSeenAt: string | null;
};

const daysSince = (iso: string | null, now: Date): number => {
  if (iso === null) return RECENCY_CAP_DAYS;
  const elapsed = (now.getTime() - Date.parse(iso)) / MS_PER_DAY;
  return Number.isFinite(elapsed) ? Math.max(elapsed, 0) : RECENCY_CAP_DAYS;
};

/**
 * How likely a card is to be picked, relative to its peers. Rises with failure rate and with time
 * since it was last seen; both are bounded, so no card can starve the rest of the deck.
 */
export const cardWeight = (tally: ReviewTally | null, now: Date): number => {
  if (tally === null) return UNSEEN_WEIGHT;

  const reviews = tally.successCount + tally.partialCount + tally.failCount;
  if (reviews === 0) return UNSEEN_WEIGHT;

  const difficulty =
    1 +
    FAIL_MULTIPLIER * (tally.failCount / reviews) +
    PARTIAL_MULTIPLIER * (tally.partialCount / reviews);

  const neglect =
    1 + Math.min(daysSince(tally.lastSeenAt, now), RECENCY_CAP_DAYS) / RECENCY_HALF_LIFE_DAYS;

  return difficulty * neglect;
};

/**
 * Picks one item, weighted. `random` is injected so sessions are reproducible in tests; callers
 * pass `Math.random` in production.
 */
export const pickWeighted = <T>(
  items: readonly T[],
  weightOf: (item: T) => number,
  random: () => number,
): T | undefined => {
  const weights = items.map((item) => Math.max(weightOf(item), 0));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (items.length === 0) return undefined;

  // All-zero weights would make the roulette degenerate; fall back to a uniform pick.
  if (total <= 0) return items[Math.min(Math.floor(random() * items.length), items.length - 1)];

  let target = random() * total;
  for (const [index, weight] of weights.entries()) {
    target -= weight;
    if (target < 0) return items[index];
  }
  return items[items.length - 1];
};

/**
 * Builds a session: up to `count` distinct items, weighted, without repeats. A session never
 * dead-ends — if anything is eligible, something comes back.
 */
export const sampleWeighted = <T>(
  items: readonly T[],
  weightOf: (item: T) => number,
  count: number,
  random: () => number,
): T[] => {
  const remaining = [...items];
  const picked: T[] = [];

  while (picked.length < count && remaining.length > 0) {
    const choice = pickWeighted(remaining, weightOf, random);
    if (choice === undefined) break;
    picked.push(choice);
    remaining.splice(remaining.indexOf(choice), 1);
  }

  return picked;
};
