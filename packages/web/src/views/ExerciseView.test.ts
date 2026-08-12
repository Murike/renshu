import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import ExerciseView from "./ExerciseView.vue";

/**
 * This view attaches a `keydown` listener to `window`, and Vue Test Utils does not unmount for you.
 * Without this, a component from an earlier test stays mounted and answers keystrokes meant for the
 * current one — which is exactly how a passing keyboard test can be meaningless.
 */
enableAutoUnmount(afterEach);

/**
 * The runner's invariants: a grade is impossible before revealing, the three grades are equals, the
 * keyboard drives everything, and a grade that fails to record does not silently vanish.
 */
const entry = (overrides: Record<string, unknown> = {}) => ({
  id: "e1",
  kind: "custom",
  script: null,
  sourceText: "暑い",
  segments: [{ text: "暑", reading: "あつ" }, { text: "い" }],
  reading: "あつい",
  romaji: "atsui",
  focus: { start: 0, end: 2 },
  focusText: "暑い",
  focusAnswer: "あつい",
  translation: "It's hot",
  focusTranslation: "hot",
  tags: [],
  notes: null,
  createdAt: "2026-08-11T00:00:00.000Z",
  updatedAt: "2026-08-11T00:00:00.000Z",
  ...overrides,
});

const card = (cardId: string, mode: string, script: string | null = null) => ({
  cardId,
  mode,
  prompt:
    mode === "romaji_to_kana"
      ? { mode, romaji: "atsui", script }
      : mode === "focus_meaning"
        ? { mode, segments: [{ text: "暑" }, { text: "い" }], focus: { start: 0, end: 2 } }
        : { mode, translation: "It's hot" },
  entry: entry(script === null ? {} : { kind: "kana", script }),
  tally: null,
});

const reviewResponse = {
  review: { id: "r1", reviewedAt: "2026-08-11T00:00:00.000Z" },
  tally: {
    seenCount: 1,
    successCount: 1,
    partialCount: 0,
    failCount: 0,
    lastSeenAt: "2026-08-11T00:00:00.000Z",
    lastGrade: "success",
  },
};

/** Routes by URL so a session fetch and a review post can behave differently. */
const stubApi = (options: { cards: unknown[]; reviewStatus?: number }) => {
  const fetchMock = vi.fn((path: string, _init?: RequestInit) => {
    const body = path.startsWith("/api/exercise/session")
      ? { session: { cards: options.cards, requested: options.cards.length } }
      : options.reviewStatus !== undefined && options.reviewStatus >= 400
        ? { error: { code: "not_found", message: "No such card." } }
        : reviewResponse;

    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status: path.startsWith("/api/reviews") ? (options.reviewStatus ?? 201) : 200,
        headers: { "content-type": "application/json" },
      }),
    );
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const startSession = async (cards: unknown[], reviewStatus?: number) => {
  const fetchMock = stubApi(reviewStatus === undefined ? { cards } : { cards, reviewStatus });
  const wrapper = mount(ExerciseView);

  await wrapper.get('[data-testid="start"]').trigger("click");
  await settle();
  await wrapper.vm.$nextTick();

  return { wrapper, fetchMock };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("setup", () => {
  it("requires at least one mode", async () => {
    stubApi({ cards: [] });
    const wrapper = mount(ExerciseView);

    // One at a time on purpose: each toggle mutates the chosen list, so these cannot be parallel.
    await wrapper.get('[data-testid="mode-romaji_to_kana"]').setValue(false);
    await wrapper.get('[data-testid="mode-focus_meaning"]').setValue(false);
    await wrapper.get('[data-testid="mode-writing"]').setValue(false);

    expect(wrapper.get('[data-testid="start"]').attributes("disabled")).toBeDefined();
    expect(wrapper.text()).toContain("Pick at least one mode");
  });

  it("asks for the chosen modes and size", async () => {
    const { fetchMock } = await startSession([card("c1", "writing")]);
    const path = fetchMock.mock.calls[0]?.[0] ?? "";
    const query = new URLSearchParams(path.split("?")[1] ?? "");

    expect(query.get("modes")).toBe("romaji_to_kana,focus_meaning,writing");
    expect(query.get("size")).toBe("12");
  });

  it("says so when nothing matches instead of showing an empty runner", async () => {
    const { wrapper } = await startSession([]);

    expect(wrapper.get('[data-testid="setup-failure"]').text()).toContain("Nothing to practise");
  });
});

describe("the reveal gate", () => {
  it("offers no grade buttons until the answer is revealed", async () => {
    const { wrapper } = await startSession([card("c1", "romaji_to_kana")]);

    // Not merely disabled — they do not exist.
    expect(wrapper.find('[data-testid="grade-success"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="answer"]').exists()).toBe(false);

    await wrapper.get('[data-testid="reveal"]').trigger("click");

    expect(wrapper.find('[data-testid="grade-success"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="answer"]').exists()).toBe(true);
  });

  it("ignores a grade keystroke before the reveal", async () => {
    const { wrapper, fetchMock } = await startSession([card("c1", "writing")]);

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "1" }));
    await settle();

    expect(fetchMock.mock.calls.filter(([path]) => path.startsWith("/api/reviews"))).toHaveLength(
      0,
    );
    expect(wrapper.find('[data-testid="answer"]').exists()).toBe(false);
  });
});

describe("prompts", () => {
  it("shows the romaji and no kana for the romaji drill", async () => {
    const { wrapper } = await startSession([card("c1", "romaji_to_kana")]);

    expect(wrapper.get(".romaji").text()).toBe("atsui");
    expect(wrapper.get(".prompt").text()).not.toContain("あつい");
  });

  /**
   * か and カ both prompt `ka`, so a romaji prompt without its script has two right answers. Seeded
   * kana say which; registered content does not, because its reading may mix scripts.
   */
  describe("which script to answer in", () => {
    it("names the script for a seeded kana", async () => {
      const { wrapper } = await startSession([card("c1", "romaji_to_kana", "katakana")]);

      expect(wrapper.get('[data-testid="script-chip"]').text()).toBe("カタカナ");
      expect(wrapper.get("header").text()).toContain("Write this in katakana");
    });

    it("distinguishes hiragana from katakana", async () => {
      const { wrapper } = await startSession([card("c1", "romaji_to_kana", "hiragana")]);

      expect(wrapper.get('[data-testid="script-chip"]').text()).toBe("ひらがな");
    });

    it("says nothing for registered content, whose reading may mix scripts", async () => {
      const { wrapper } = await startSession([card("c1", "romaji_to_kana")]);

      expect(wrapper.find('[data-testid="script-chip"]').exists()).toBe(false);
      expect(wrapper.get("header").text()).toContain("Write this in kana");
    });

    it("still keeps the kana itself out of the prompt", async () => {
      const { wrapper } = await startSession([card("c1", "romaji_to_kana", "katakana")]);

      expect(wrapper.get(".prompt").text()).not.toContain("あつい");
    });
  });

  it("shows the translation and no Japanese for the writing drill", async () => {
    const { wrapper } = await startSession([card("c1", "writing")]);

    expect(wrapper.get(".prompt").text()).toContain("It's hot");
    expect(wrapper.get(".prompt").text()).not.toContain("暑");
  });

  it("reveals the reading and romaji, which handwriting practice needs to self-judge", async () => {
    const { wrapper } = await startSession([card("c1", "writing")]);
    await wrapper.get('[data-testid="reveal"]').trigger("click");

    const answer = wrapper.get('[data-testid="answer"]').text();
    expect(answer).toContain("あつい");
    expect(answer).toContain("atsui");
    expect(answer).toContain("暑");
  });
});

describe("grading", () => {
  it("records the grade and moves to the next card", async () => {
    const { wrapper, fetchMock } = await startSession([
      card("c1", "writing"),
      card("c2", "romaji_to_kana"),
    ]);

    expect(wrapper.get('[data-testid="progress"]').text()).toContain("Card 1 of 2");

    await wrapper.get('[data-testid="reveal"]').trigger("click");
    await wrapper.get('[data-testid="grade-partial"]').trigger("click");
    await settle();

    const reviews = fetchMock.mock.calls.filter(([path]) => path.startsWith("/api/reviews"));
    expect(reviews).toHaveLength(1);
    expect(JSON.parse(String(reviews[0]?.[1]?.body))).toEqual({
      cardId: "c1",
      grade: "partial",
    });

    expect(wrapper.get('[data-testid="progress"]').text()).toContain("Card 2 of 2");
    // The next card starts hidden again.
    expect(wrapper.find('[data-testid="answer"]').exists()).toBe(false);
  });

  it("is driven by the keyboard: space reveals, 1/2/3 grade", async () => {
    const { wrapper, fetchMock } = await startSession([card("c1", "writing")]);

    window.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-testid="answer"]').exists()).toBe(true);

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "3" }));
    await settle();

    const review = fetchMock.mock.calls.find(([path]) => path.startsWith("/api/reviews"));
    expect(JSON.parse(String(review?.[1]?.body)).grade).toBe("fail");
  });

  // A silently dropped grade is worse than an interruption, because the telemetry is the point.
  it("holds the card and says so when the grade cannot be recorded", async () => {
    const { wrapper } = await startSession([card("c1", "writing"), card("c2", "writing")], 404);

    await wrapper.get('[data-testid="reveal"]').trigger("click");
    await wrapper.get('[data-testid="grade-success"]').trigger("click");
    await settle();

    expect(wrapper.get('[data-testid="grade-failure"]').text()).toContain("Could not record");
    expect(wrapper.get('[data-testid="progress"]').text()).toContain("Card 1 of 2");
  });
});

describe("the summary", () => {
  it("tallies the session and lists what was not fully recalled", async () => {
    const { wrapper } = await startSession([card("c1", "writing"), card("c2", "romaji_to_kana")]);

    await wrapper.get('[data-testid="reveal"]').trigger("click");
    await wrapper.get('[data-testid="grade-success"]').trigger("click");
    await settle();
    await wrapper.get('[data-testid="reveal"]').trigger("click");
    await wrapper.get('[data-testid="grade-fail"]').trigger("click");
    await settle();

    const summary = wrapper.get('[data-testid="summary"]');
    expect(summary.text()).toContain("2 cards practised");
    expect(summary.text()).toContain("Worth another look");
    expect(summary.text()).toContain("No idea");
    expect(summary.findAll(".struggled li")).toHaveLength(1);
  });

  it("omits the follow-up list when everything was recalled", async () => {
    const { wrapper } = await startSession([card("c1", "writing")]);

    await wrapper.get('[data-testid="reveal"]').trigger("click");
    await wrapper.get('[data-testid="grade-success"]').trigger("click");
    await settle();

    expect(wrapper.get('[data-testid="summary"]').text()).not.toContain("Worth another look");
  });

  it("returns to setup to practise again", async () => {
    const { wrapper } = await startSession([card("c1", "writing")]);

    await wrapper.get('[data-testid="reveal"]').trigger("click");
    await wrapper.get('[data-testid="grade-success"]').trigger("click");
    await settle();
    await wrapper.get('[data-testid="again"]').trigger("click");

    expect(wrapper.find('[data-testid="start"]').exists()).toBe(true);
  });
});
