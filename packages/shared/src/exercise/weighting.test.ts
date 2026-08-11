import { describe, expect, it } from "vitest";
import {
  cardWeight,
  pickWeighted,
  RECENCY_CAP_DAYS,
  sampleWeighted,
  UNSEEN_WEIGHT,
  type ReviewTally,
} from "./weighting";

const NOW = new Date("2026-08-10T12:00:00.000Z");

const daysAgo = (days: number): string => new Date(NOW.getTime() - days * 86_400_000).toISOString();

const tally = (partial: Partial<ReviewTally>): ReviewTally => ({
  successCount: 0,
  partialCount: 0,
  failCount: 0,
  lastSeenAt: daysAgo(0),
  ...partial,
});

describe("cardWeight", () => {
  it("gives a never-reviewed card the unseen weight", () => {
    expect(cardWeight(null, NOW)).toBe(UNSEEN_WEIGHT);
    expect(cardWeight(tally({ lastSeenAt: null }), NOW)).toBe(UNSEEN_WEIGHT);
  });

  describe("monotonic in difficulty", () => {
    it("weighs failure above partial above success", () => {
      const failed = cardWeight(tally({ failCount: 10 }), NOW);
      const partial = cardWeight(tally({ partialCount: 10 }), NOW);
      const succeeded = cardWeight(tally({ successCount: 10 }), NOW);

      expect(failed).toBeGreaterThan(partial);
      expect(partial).toBeGreaterThan(succeeded);
    });

    it("gets heavier as the failure rate rises, holding recency fixed", () => {
      const weights = [0, 3, 6, 10].map((failCount) =>
        cardWeight(tally({ failCount, successCount: 10 - failCount }), NOW),
      );

      expect(weights).toEqual(weights.toSorted((a, b) => a - b));
      expect(new Set(weights).size).toBe(weights.length);
    });
  });

  describe("monotonic in neglect", () => {
    it("gets heavier the longer since the card was seen", () => {
      const weights = [0, 1, 7, 20].map((days) =>
        cardWeight(tally({ successCount: 5, lastSeenAt: daysAgo(days) }), NOW),
      );

      expect(weights).toEqual(weights.toSorted((a, b) => a - b));
      expect(new Set(weights).size).toBe(weights.length);
    });

    it("stops rewarding neglect past the cap, so one stale card cannot starve the deck", () => {
      const atCap = cardWeight(
        tally({ successCount: 5, lastSeenAt: daysAgo(RECENCY_CAP_DAYS) }),
        NOW,
      );
      const wayPast = cardWeight(tally({ successCount: 5, lastSeenAt: daysAgo(400) }), NOW);

      expect(wayPast).toBe(atCap);
    });

    it("treats a future timestamp as just-seen rather than going negative", () => {
      const future = cardWeight(tally({ successCount: 5, lastSeenAt: daysAgo(-3) }), NOW);
      const now = cardWeight(tally({ successCount: 5, lastSeenAt: daysAgo(0) }), NOW);

      expect(future).toBe(now);
    });

    it("falls back to the cap for an unparseable timestamp", () => {
      const weight = cardWeight(tally({ successCount: 5, lastSeenAt: "not a date" }), NOW);

      expect(weight).toBe(cardWeight(tally({ successCount: 5, lastSeenAt: daysAgo(400) }), NOW));
    });
  });

  describe("relative to an unseen card", () => {
    it("ranks an unseen card above one answered perfectly today", () => {
      expect(UNSEEN_WEIGHT).toBeGreaterThan(cardWeight(tally({ successCount: 10 }), NOW));
    });

    it("ranks a long-neglected failure above an unseen card", () => {
      const neglectedFailure = cardWeight(tally({ failCount: 5, lastSeenAt: daysAgo(30) }), NOW);

      expect(neglectedFailure).toBeGreaterThan(UNSEEN_WEIGHT);
    });
  });
});

describe("pickWeighted", () => {
  const items = ["a", "b", "c"] as const;
  const weights: Record<string, number> = { a: 1, b: 1, c: 8 };

  it("returns undefined for an empty set", () => {
    expect(
      pickWeighted(
        [],
        () => 1,
        () => 0,
      ),
    ).toBeUndefined();
  });

  it("selects proportionally to weight", () => {
    // Roulette over [a:1, b:1, c:8]: 0.05 lands in a, 0.15 in b, the rest in c.
    expect(
      pickWeighted(
        items,
        (item) => weights[item] ?? 0,
        () => 0.05,
      ),
    ).toBe("a");
    expect(
      pickWeighted(
        items,
        (item) => weights[item] ?? 0,
        () => 0.15,
      ),
    ).toBe("b");
    expect(
      pickWeighted(
        items,
        (item) => weights[item] ?? 0,
        () => 0.9,
      ),
    ).toBe("c");
  });

  it("still picks something when every weight is zero", () => {
    expect(
      pickWeighted(
        items,
        () => 0,
        () => 0.5,
      ),
    ).toBe("b");
  });

  it("never falls off the end when random returns its upper bound", () => {
    expect(
      pickWeighted(
        items,
        () => 1,
        () => 0.999_999_999,
      ),
    ).toBe("c");
  });

  it("favours the heavier card over many draws", () => {
    let sequence = 0;
    const pseudoRandom = () =>
      (sequence = (sequence * 1103515245 + 12345) % 2147483648) / 2147483648;

    const draws = Array.from({ length: 600 }, () =>
      pickWeighted(items, (item) => weights[item] ?? 0, pseudoRandom),
    );
    const countOf = (item: string) => draws.filter((draw) => draw === item).length;

    expect(countOf("c")).toBeGreaterThan(countOf("a") + countOf("b"));
  });
});

describe("sampleWeighted", () => {
  const items = ["a", "b", "c", "d"] as const;

  it("never repeats a card within a session", () => {
    const session = sampleWeighted(
      items,
      () => 1,
      4,
      () => 0.5,
    );

    expect(new Set(session).size).toBe(session.length);
    expect(session).toHaveLength(4);
  });

  it("stops at the number of available cards rather than padding", () => {
    expect(
      sampleWeighted(
        items,
        () => 1,
        10,
        () => 0.5,
      ),
    ).toHaveLength(4);
  });

  it("returns an empty session only when nothing is eligible", () => {
    expect(
      sampleWeighted(
        [],
        () => 1,
        5,
        () => 0.5,
      ),
    ).toEqual([]);
    expect(
      sampleWeighted(
        items,
        () => 1,
        1,
        () => 0.5,
      ),
    ).toHaveLength(1);
  });
});
