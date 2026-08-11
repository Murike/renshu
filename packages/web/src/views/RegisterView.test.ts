import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import RegisterView from "./RegisterView.vue";

/**
 * Pins the contract between the register screen and the API: which fields are sent, and — more
 * importantly — which are *not*, because derived values must come from the server.
 */
/** Typed parameters so `mock.calls` describes what the component actually sent. */
const respondWith = (body: unknown, status = 201) =>
  vi.fn((..._call: [path: string, init: RequestInit]) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
    ),
  );

type FetchMock = ReturnType<typeof respondWith>;

const sentTo = (fetchMock: FetchMock): { path: string; body: unknown } => {
  const call = fetchMock.mock.calls[0];
  if (call === undefined) throw new Error("nothing was sent");

  return { path: call[0], body: JSON.parse(String(call[1].body)) };
};

const savedResponse = {
  entry: {
    id: "e1",
    kind: "custom",
    script: null,
    sourceText: "今日は",
    segments: [{ text: "今日", reading: "きょう" }, { text: "は" }],
    reading: "きょうは",
    romaji: "kyouha",
    focus: { start: 0, end: 1 },
    focusText: "今日",
    focusAnswer: "きょう",
    translation: "Today",
    focusTranslation: "today",
    tags: ["weather"],
    notes: null,
    createdAt: "2026-08-11T00:00:00.000Z",
    updatedAt: "2026-08-11T00:00:00.000Z",
  },
  cards: { created: ["romaji_to_kana", "focus_meaning", "writing"], revived: [], retired: [] },
  warnings: [],
};

const fillAndSave = async (fetchMock: FetchMock) => {
  vi.stubGlobal("fetch", fetchMock);
  const wrapper = mount(RegisterView);

  await wrapper.get("textarea").setValue("今日は");
  await wrapper.get("textarea").trigger("blur");

  // Merge 今 + 日 into one span, give the span its reading, then make it the focus. Merging first is
  // the natural order: a reading that spans characters belongs to the merged chip.
  await wrapper.get('[data-testid="chip-0"]').trigger("click");
  await wrapper.get('[data-testid="chip-1"]').trigger("click");
  await wrapper.get('[data-testid="merge"]').trigger("click");
  await wrapper.findAll("input.reading")[0]?.setValue("きょう");
  await wrapper.get('[data-testid="chip-0"]').trigger("click");
  await wrapper.get('[data-testid="set-focus"]').trigger("click");

  const inputs = wrapper.findAll(".field input");
  await inputs[0]?.setValue("きょう");
  await inputs[1]?.setValue("Today");
  await inputs[2]?.setValue("today");
  await inputs[3]?.setValue(" weather , , games ");

  await wrapper.get('[data-testid="save"]').trigger("click");
  await new Promise((resolve) => setTimeout(resolve, 0));

  return wrapper;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the preview", () => {
  it("derives the reading and romaji as the user types, with no request", async () => {
    const fetchMock = respondWith(savedResponse);
    vi.stubGlobal("fetch", fetchMock);

    const wrapper = mount(RegisterView);
    await wrapper.get("textarea").setValue("今日は");
    await wrapper.get("textarea").trigger("blur");

    // Per-character furigana, no merging: 今[きょ] 日[う] は.
    const readings = wrapper.findAll("input.reading");
    await readings[0]?.setValue("きょ");
    await readings[1]?.setValue("う");

    expect(wrapper.text()).toContain("きょうは");
    expect(wrapper.text()).toContain("kyouha");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("warns about a kanji with no reading, without blocking the save", async () => {
    vi.stubGlobal("fetch", respondWith(savedResponse));
    const wrapper = mount(RegisterView);

    await wrapper.get("textarea").setValue("今日");
    await wrapper.get("textarea").trigger("blur");

    expect(wrapper.get('[data-testid="unread-warning"]').text()).toContain("今 日");
    expect(wrapper.text()).toContain("You can save anyway");
  });
});

describe("saving", () => {
  it("refuses until the focus and both translations are given", async () => {
    vi.stubGlobal("fetch", respondWith(savedResponse));
    const wrapper = mount(RegisterView);

    await wrapper.get("textarea").setValue("今日は");
    await wrapper.get("textarea").trigger("blur");

    expect(wrapper.get('[data-testid="save"]').attributes("disabled")).toBeDefined();
    expect(wrapper.text()).toContain("choose a focus");
    expect(wrapper.text()).toContain("translate the focus");
  });

  it("posts the segments, the focus and the translations", async () => {
    const fetchMock = respondWith(savedResponse);
    await fillAndSave(fetchMock);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const { path, body } = sentTo(fetchMock);

    expect(path).toBe("/api/entries");
    expect(body).toEqual({
      segments: [{ text: "今日", reading: "きょう" }, { text: "は" }],
      focus: { start: 0, end: 1 },
      focusAnswer: "きょう",
      translation: "Today",
      focusTranslation: "today",
      tags: ["weather", "games"],
    });
  });

  // Derived values are the server's to compute; sending them would invite the two to disagree.
  it("never sends derived fields", async () => {
    const fetchMock = respondWith(savedResponse);
    await fillAndSave(fetchMock);

    for (const derived of ["sourceText", "reading", "romaji", "focusText"]) {
      expect(sentTo(fetchMock).body).not.toHaveProperty(derived);
    }
  });

  it("confirms what was saved and which cards it created", async () => {
    const wrapper = await fillAndSave(respondWith(savedResponse));

    const saved = wrapper.get('[data-testid="saved"]');
    expect(saved.text()).toContain("今日は");
    expect(saved.text()).toContain("romaji_to_kana, focus_meaning, writing");
  });

  it("clears the form after a save so the next entry starts clean", async () => {
    const wrapper = await fillAndSave(respondWith(savedResponse));

    expect((wrapper.get("textarea").element as HTMLTextAreaElement).value).toBe("");
    expect(wrapper.findAll(".chip")).toHaveLength(0);
  });

  it("surfaces the server's message when the save is rejected", async () => {
    const wrapper = await fillAndSave(
      respondWith(
        { error: { code: "validation_failed", message: "Request payload is invalid." } },
        400,
      ),
    );

    expect(wrapper.text()).toContain("Request payload is invalid.");
    expect(wrapper.find('[data-testid="saved"]').exists()).toBe(false);
  });
});
